"use strict";

// Runs extension/duet/background.js in node:vm with a fake chrome.* and a fake clock.
// Covers CORE-003 (one job at a time), CORE-004 / TAB-001 / TAB-002 (send, rewrite, block),
// CORE-005 (download settle), CORE-006 / TAB-005 (logout), GUARD-003 (revive and its loop guard),
// BASE-001 (messages arrive through the router), COEX-002 / COEX-004 (stop and restore).
// The rulesets are covered by rulesets.test.js.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const Core = require("../extension/duet/core.js");

const EXT_DIR = path.join(__dirname, "..", "extension");
// The files background.js loads for the sender, in its order.
const SOURCES = ["base/router.js", "base/coex-reader.js", "duet/core.js", "duet/background.js"].map((file) => ({
    filename: path.join(EXT_DIR, ...file.split("/")),
    source: fs.readFileSync(path.join(EXT_DIR, ...file.split("/")), "utf8"),
}));
const STATE_KEY = "deffica:duet:state";
const COEX_KEY = "deffica:base:coex";

const HOME_PATH = "fb/fb020/FB02001G.html";
const NOTICES_PATH = "fb/fb017/FB01701G.html";

/** Form templates as page.js would collect them on the screen at `screenPath`. */
function formsAt(screenPath) {
    const action = "/gakusei/html/" + screenPath;
    const template = (formId, extra) => ({
        formId,
        action,
        fields: [[formId + ":__link_clicked__", ""], [formId + "/html/" + screenPath, formId], ...extra],
    });
    return {
        unloadform: template("unloadform", []),
        member: template("member", []),
        menuform: template("menuform", []),
        form1: template("form1", [["form1:token", ""]]),
    };
}

/** Lets every pending promise chain (storage writes, queue pumps) run to completion. */
async function settle() {
    for (let i = 0; i < 30; i++) {
        await new Promise((resolve) => setImmediate(resolve));
    }
}

async function makeEnv(stored, settings, betterDuet = "absent") {
    const env = { now: 1_000_000, timers: [], nextTimer: 1, store: {}, local: {}, nextJob: 1, replies: [] };
    env.local[COEX_KEY] = { betterDuet, betterEclass: "absent" };
    if (stored) {
        env.store[STATE_KEY] = JSON.parse(JSON.stringify(stored));
    }
    if (settings !== undefined) {
        env.local[Core.SETTINGS_KEY] = settings;
    }
    const listeners = { message: null, connect: null, removed: null, changed: [] };

    const sandbox = {
        console,
        JSON,
        Date: { now: () => env.now },
        crypto: { randomUUID: () => "job-" + env.nextJob++ },
        setTimeout: (fn, ms) => {
            const id = env.nextTimer++;
            env.timers.push({ id, fn, due: env.now + Math.max(0, ms) });
            return id;
        },
        clearTimeout: (id) => {
            env.timers = env.timers.filter((timer) => timer.id !== id);
        },
        chrome: {
            runtime: {
                onMessage: { addListener: (fn) => (listeners.message = fn) },
                onConnect: { addListener: (fn) => (listeners.connect = fn) },
            },
            storage: {
                onChanged: { addListener: (fn) => listeners.changed.push(fn) },
                local: {
                    get: async (key) => (key in env.local ? { [key]: env.local[key] } : {}),
                },
                session: {
                    get: async (key) => (key in env.store ? { [key]: JSON.parse(JSON.stringify(env.store[key])) } : {}),
                    set: async (items) => {
                        await env.hold;
                        if (env.failWrites) {
                            throw new Error("write failed");
                        }
                        for (const [key, value] of Object.entries(items)) {
                            env.store[key] = JSON.parse(JSON.stringify(value));
                        }
                    },
                },
            },
            tabs: { onRemoved: { addListener: (fn) => (listeners.removed = fn) } },
        },
    };
    const context = vm.createContext(sandbox);
    for (const { filename, source } of SOURCES) {
        vm.runInContext(source, context, { filename });
    }
    sandbox.DefficaRouter.install(sandbox.chrome.runtime);
    sandbox.DefficaDuetSender.start({ coexReady: Promise.resolve() });
    env.dispatch = (msg, sender, sendResponse) => listeners.message(msg, sender, sendResponse);

    /** Sends one runtime message as tab `tabId`; the promise resolves with the service worker's reply. */
    env.send = (msg, tabId, documentId) => {
        let settled = false;
        let value;
        const promise = new Promise((resolve) => {
            const sender = { tab: { id: tabId }, documentId: documentId || "doc-" + tabId };
            listeners.message(msg, sender, (reply) => {
                settled = true;
                value = reply;
                env.replies.push({ ...reply });
                resolve(reply);
            });
        });
        promise.peek = () => (settled ? value : undefined);
        return promise;
    };
    /** Moves the clock forward and fires every timer that came due. */
    env.advance = async (ms) => {
        env.now += ms;
        const due = env.timers.filter((timer) => timer.due <= env.now);
        env.timers = env.timers.filter((timer) => timer.due > env.now);
        due.forEach((timer) => timer.fn());
        await settle();
    };
    env.removeTab = async (tabId) => {
        listeners.removed(tabId);
        await settle();
    };
    env.state = () => env.store[STATE_KEY];
    /** Writes a detection result the way base/coex.js does. */
    env.setCoex = async (value) => {
        env.local[COEX_KEY] = { betterDuet: value, betterEclass: "absent" };
        const change = { [COEX_KEY]: { newValue: env.local[COEX_KEY] } };
        listeners.changed.forEach((fn) => fn(change, "local"));
        await settle();
    };
    /** Makes storage.session writes wait; returns the function that lets them finish. */
    env.holdWrites = () => {
        let release;
        env.hold = new Promise((resolve) => (release = resolve));
        return async () => {
            env.hold = null;
            release();
            await settle();
        };
    };
    /** Replies that make a page send something to DUET. */
    env.duetBound = () => env.replies.filter((r) => ["send", "rewrite", "plan", "revive"].includes(r.type));
    env.load = async (tabId, screenPath) => {
        const reply = await env.send(
            { type: "duet:page:loaded", screenId: Core.screenIdFromAction(screenPath), forms: formsAt(screenPath) },
            tabId,
        );
        assert.equal(reply.type, "loaded");
        return reply.gen;
    };

    await settle();
    return env;
}

test("CORE-001: page:loaded records the latest screen and counts generations", async () => {
    const env = await makeEnv();
    assert.equal(await env.load(1, HOME_PATH), 1);
    assert.equal(await env.load(2, NOTICES_PATH), 2);
    const state = env.state();
    assert.equal(state.gen, 2);
    assert.equal(state.latest.tabId, 2);
    assert.equal(state.latest.screenId, "FB01701G");
});

test("CORE-004: a submit from the latest screen is sent as is", async () => {
    const env = await makeEnv();
    const gen = await env.load(1, HOME_PATH);
    const reply = await env.send(
        { type: "duet:submit:request", pageGen: gen, formId: "form1", actionName: "doSomething" },
        1,
    );
    assert.equal(reply.type, "send");
    assert.equal(typeof reply.jobId, "string");
});

test("TAB-001: a common-form submit from a stale screen is rewritten to the latest screen", async () => {
    const env = await makeEnv();
    const oldGen = await env.load(1, HOME_PATH);
    await env.load(2, NOTICES_PATH);
    const reply = await env.send(
        { type: "duet:submit:request", pageGen: oldGen, formId: "menuform", actionName: "goFb01601g" },
        1,
    );
    assert.equal(reply.type, "rewrite");
    assert.equal(reply.action, "/gakusei/html/" + NOTICES_PATH);
    assert.equal(reply.viewKeyedName, "menuform/html/" + NOTICES_PATH);
});

test("TAB-002: a form1 submit from a stale screen is blocked with NOTICE-TAB-1", async () => {
    const env = await makeEnv();
    const oldGen = await env.load(1, HOME_PATH);
    await env.load(2, NOTICES_PATH);
    const reply = await env.send(
        { type: "duet:submit:request", pageGen: oldGen, formId: "form1", actionName: "doSomething" },
        1,
    );
    assert.deepEqual({ ...reply }, { type: "notice", id: "TAB-1" });
    assert.equal(env.state().job, null);
});

test("CORE-003: a second tab's request waits until the running navigation finishes", async () => {
    const env = await makeEnv();
    const genA = await env.load(1, HOME_PATH);
    const first = await env.send(
        { type: "duet:submit:request", pageGen: genA, formId: "menuform", actionName: "goFb01701g" },
        1,
    );
    assert.equal(first.type, "send");

    // Tab 2 still shows the screen of generation genA as well (a duplicated tab, for example).
    const second = env.send(
        { type: "duet:submit:request", pageGen: genA, formId: "menuform", actionName: "goFb01601g" },
        2,
    );
    await settle();
    assert.equal(second.peek(), undefined, "the second request must wait for the first job");

    // Tab 1's navigation lands; the queue moves on and tab 2 is now stale, so its menu is rewritten.
    await env.load(1, NOTICES_PATH);
    const reply = await second;
    assert.equal(reply.type, "rewrite");
    assert.equal(reply.action, "/gakusei/html/" + NOTICES_PATH);
});

test("CORE-003: a navigation that never lands is released after the timeout and keeps the latest screen", async () => {
    const env = await makeEnv();
    const gen = await env.load(1, HOME_PATH);
    await env.send({ type: "duet:submit:request", pageGen: gen, formId: "menuform", actionName: "goFb01701g" }, 1);
    const waiting = env.send(
        { type: "duet:submit:request", pageGen: gen, formId: "menuform", actionName: "goFb01601g" },
        2,
    );
    await env.advance(Core.NAV_TIMEOUT_MS - 1);
    assert.equal(waiting.peek(), undefined);
    await env.advance(1);
    assert.equal((await waiting).type, "send");
    assert.equal(env.state().latest.screenId, "FB02001G");
});

test("CORE-005: a download job ends after the settle time and keeps the latest screen", async () => {
    const env = await makeEnv();
    const gen = await env.load(1, "fb/fb170/FB17001G.html");
    const download = await env.send(
        { type: "duet:submit:request", pageGen: gen, formId: "form1", actionName: "doDownload" },
        1,
    );
    assert.equal(download.type, "send");
    assert.equal(env.state().job.kind, "download");

    const menu = env.send(
        { type: "duet:submit:request", pageGen: gen, formId: "menuform", actionName: "goFb01701g" },
        1,
    );
    await env.advance(Core.DOWNLOAD_SETTLE_MS - 1);
    assert.equal(menu.peek(), undefined, "the menu waits while the download settles");
    await env.advance(1);
    // The server view did not move (E-022), so the same page generation is still the latest.
    assert.equal((await menu).type, "send");
    assert.equal(env.state().latest.screenId, "FB17001G");
});

test("TAB-005: after a logout XHR, submits and opens get NOTICE-TAB-2", async () => {
    const env = await makeEnv();
    const gen = await env.load(1, HOME_PATH);
    assert.equal((await env.send({ type: "duet:xhr:logout" }, 1)).type, "ok");
    assert.equal(env.state().loggedOut, true);
    assert.equal(env.state().latest, null);

    const submit = await env.send(
        { type: "duet:submit:request", pageGen: gen, formId: "menuform", actionName: "goFb01701g" },
        2,
    );
    assert.deepEqual({ ...submit }, { type: "notice", id: "TAB-2" });
    const open = await env.send({ type: "duet:open:request", screenId: "FB02001G", reason: "landing" }, 2);
    assert.deepEqual({ ...open }, { type: "notice", id: "TAB-2" });
});

test("TAB-005: an entry open clears the logged-out state and revives", async () => {
    const env = await makeEnv();
    await env.send({ type: "duet:xhr:logout" }, 1);
    const reply = await env.send({ type: "duet:open:request", screenId: "FB02001G", reason: "entry" }, 1);
    assert.equal(reply.type, "revive");
    assert.equal(reply.targetScreenId, Core.NOTICES_SCREEN);
    assert.equal(env.state().loggedOut, false);
});

test("GUARD-002: an open request with a latest screen gets a plan from the latest forms", async () => {
    const env = await makeEnv();
    await env.load(1, NOTICES_PATH);
    const reply = await env.send({ type: "duet:open:request", screenId: "FB01601G", reason: "landing" }, 2);
    assert.equal(reply.type, "plan");
    assert.equal(reply.plan.action, "/gakusei/html/" + NOTICES_PATH);
    assert.ok(
        reply.plan.fields.some(
            ([name, value]) => name === "menuform:__link_clicked__" && value === "menuform:goFb01601g",
        ),
    );
});

test("GUARD-003: a successful revive turns into a navigation with a plan for the target", async () => {
    const env = await makeEnv();
    const revive = await env.send({ type: "duet:open:request", screenId: "FB01601G", reason: "landing" }, 1);
    assert.equal(revive.type, "revive");
    assert.equal(env.state().job.kind, "revive");

    const reply = await env.send(
        { type: "duet:revive:done", jobId: revive.jobId, result: "ok", forms: formsAt(HOME_PATH) },
        1,
    );
    assert.equal(reply.type, "plan");
    assert.equal(reply.jobId, revive.jobId);
    assert.ok(reply.plan.fields.some(([, value]) => value === "menuform:goFb01601g"));
    assert.equal(env.state().job.kind, "nav");
    assert.equal(env.state().latest.screenId, "FB02001G");
});

test("GUARD-003: a revive that times out clears the latest screen and later reports are stale", async () => {
    const env = await makeEnv();
    const revive = await env.send({ type: "duet:open:request", screenId: "FB02001G", reason: "landing" }, 1);
    await env.advance(Core.REVIVE_TIMEOUT_MS);
    assert.equal(env.state().job, null);
    assert.equal(env.state().latest, null);
    const late = await env.send(
        { type: "duet:revive:done", jobId: revive.jobId, result: "ok", forms: formsAt(HOME_PATH) },
        1,
    );
    assert.equal(late.type, "stale");
});

test("GUARD-004: a revive that finds the SSO login gone answers NOTICE-GUARD-4", async () => {
    const env = await makeEnv();
    const revive = await env.send({ type: "duet:open:request", screenId: "FB02001G", reason: "landing" }, 1);
    const reply = await env.send({ type: "duet:revive:done", jobId: revive.jobId, result: "ssoExpired" }, 1);
    assert.deepEqual({ ...reply }, { type: "notice", id: "GUARD-4" });
    // The reply goes out before the job is cleared.
    await settle();
    assert.equal(env.state().job, null);
    assert.equal(env.state().latest, null);
});

test("GUARD-003: an error page right after a revival does not revive again", async () => {
    const env = await makeEnv();
    const reply = await env.send(
        { type: "duet:page:error", errorKind: "transition", targetScreenId: "FB02001G", revived: true },
        1,
    );
    assert.deepEqual({ ...reply }, { type: "notice", id: "GUARD-3" });
    await settle();
    // No revive job was started (nothing has been written at all).
    assert.equal(env.state(), undefined);
});

test("GUARD-003: an error page revives toward the menu action the tab just sent", async () => {
    const env = await makeEnv();
    const gen = await env.load(1, HOME_PATH);
    await env.send({ type: "duet:submit:request", pageGen: gen, formId: "menuform", actionName: "goFb01601g" }, 1);
    // The POST lands on DUET's error page instead of the FAQ.
    const reply = await env.send({ type: "duet:page:error", errorKind: "transition", targetScreenId: "FB02001G" }, 1);
    assert.equal(reply.type, "revive");
    assert.equal(reply.targetScreenId, "FB01601G");
});

test("CORE-003: an expired job left in storage is dropped on start-up together with the latest screen", async () => {
    const stored = {
        gen: 4,
        latest: { gen: 4, tabId: 1, screenId: "FB02001G", forms: formsAt(HOME_PATH) },
        loggedOut: false,
        job: { jobId: "old", tabId: 1, docId: "doc-1", target: null, kind: "nav", deadline: 1_000_000 - 1 },
    };
    const env = await makeEnv(stored);
    assert.equal(env.state().job, null);
    assert.equal(env.state().latest, null);
    const reply = await env.send({ type: "duet:state:get" }, 1);
    assert.equal(reply.hasLatest, false);
});

test("CORE-003: a job still running in storage is resumed on start-up and blocks the queue", async () => {
    const stored = {
        gen: 4,
        latest: { gen: 4, tabId: 1, screenId: "FB02001G", forms: formsAt(HOME_PATH) },
        loggedOut: false,
        job: { jobId: "running", tabId: 1, docId: "doc-1", target: null, kind: "nav", deadline: 1_000_000 + 5000 },
    };
    const env = await makeEnv(stored);
    const waiting = env.send(
        { type: "duet:submit:request", pageGen: 4, formId: "menuform", actionName: "goFb01701g" },
        2,
    );
    await settle();
    assert.equal(waiting.peek(), undefined);
    await env.advance(5000);
    assert.equal((await waiting).type, "send");
});

test("CORE-003: requests queued by a tab's old document are dropped when a new document speaks", async () => {
    const env = await makeEnv();
    const gen = await env.load(1, HOME_PATH);
    await env.send(
        { type: "duet:submit:request", pageGen: gen, formId: "menuform", actionName: "goFb01701g" },
        1,
        "doc-a",
    );
    const queued = env.send(
        { type: "duet:submit:request", pageGen: gen, formId: "menuform", actionName: "goFb01601g" },
        2,
        "doc-old",
    );
    await settle();
    // Tab 2 reloads; its new document starts up before the queue reaches the old request.
    await env.send({ type: "duet:state:get" }, 2, "doc-new");
    assert.equal((await queued).type, "stale");
});

test("CORE-003: closing the tab of the running job releases the queue", async () => {
    const env = await makeEnv();
    const gen = await env.load(1, HOME_PATH);
    await env.send({ type: "duet:submit:request", pageGen: gen, formId: "menuform", actionName: "goFb01701g" }, 1);
    const waiting = env.send(
        { type: "duet:submit:request", pageGen: gen, formId: "menuform", actionName: "goFb01601g" },
        2,
    );
    await settle();
    assert.equal(waiting.peek(), undefined);
    await env.removeTab(1);
    assert.equal((await waiting).type, "send");
});

test("CORE-008: a message from outside a tab is rejected", async () => {
    const env = await makeEnv();
    const noTab = await env.send({ type: "duet:state:get" }, undefined);
    assert.equal(noTab.type, "error");
});

test("BASE-001: an unknown duet type gets no reply", async () => {
    const env = await makeEnv();
    let replied = false;
    const kept = env.dispatch({ type: "duet:nope" }, { tab: { id: 1 } }, () => (replied = true));
    await settle();
    assert.equal(kept, false);
    assert.equal(replied, false);
});

// ---------------------------------------------------------------------------
// COEX-002 / COEX-004: the sender stops while BetterDuet may be running
// ---------------------------------------------------------------------------

const COEX_4 = { type: "notice", id: "COEX-4" };

/** Tab B's screen is number 4 and tab A's (tab 1) is number 5, the latest. */
async function twoTabs() {
    const env = await makeEnv({ gen: 3 });
    assert.equal(await env.load(2, HOME_PATH), 4);
    assert.equal(await env.load(1, HOME_PATH), 5);
    return env;
}

/** The Service Worker started again: only storage survives. */
const restart = (env, betterDuet) => makeEnv(env.state(), undefined, betterDuet);

const submit = (env, tabId, pageGen, formId = "form1", actionName = "doSomething") =>
    env.send({ type: "duet:submit:request", pageGen, formId, actionName }, tabId);

const open = (env, tabId, reason, screenId = "FB01601G") =>
    env.send({ type: "duet:open:request", screenId, reason }, tabId);

const assertNotice = async (promise, id) => assert.deepEqual({ ...(await promise) }, { type: "notice", id });

test("COEX-002: only the screen that was latest sends, once", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await assertNotice(submit(env, 2, 4), "COEX-4");
    assert.deepEqual({ ...(await submit(env, 1, 5)) }, { type: "send" });
    assert.deepEqual({ ...(await submit(env, 1, 5)) }, COEX_4);
    assert.equal(env.duetBound().length, 1);
    assert.equal(env.state().latest, null);
});

test("COEX-002: a stop during a running send cancels every screen", async () => {
    const env = await twoTabs();
    await submit(env, 1, 5);
    await env.setCoex("enabled");
    await assertNotice(submit(env, 1, 5), "COEX-4");
    await assertNotice(submit(env, 2, 4), "COEX-4");
    assert.equal(env.duetBound().length, 1);
    assert.equal(env.state().job, null);
});

test("COEX-002: the used handoff survives a worker restart", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await submit(env, 1, 5);
    const next = await restart(env, "enabled");
    await assertNotice(submit(next, 1, 5), "COEX-4");
    assert.equal(next.state().stopGen, 5);
    assert.equal(next.state().handoffUsed, true);
    assert.deepEqual(next.duetBound(), []);
});

test("COEX-002: a restart before the handoff still allows it once", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    const next = await restart(env, "enabled");
    assert.equal((await submit(next, 1, 5)).type, "send");
    await assertNotice(submit(next, 2, 4), "COEX-4");
    assert.equal(next.duetBound().length, 1);
});

test("COEX-002: with no latest screen nothing is handed over", async () => {
    const env = await makeEnv();
    await env.setCoex("enabled");
    await assertNotice(submit(env, 1, 1), "COEX-4");
    await assertNotice(submit(env, 2, 1), "COEX-4");
    assert.deepEqual(env.duetBound(), []);
});

test("COEX-002: two submits at once hand over one, stored before the reply", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    const release = env.holdWrites();
    const first = submit(env, 1, 5);
    const second = submit(env, 1, 5);
    await settle();
    assert.deepEqual(env.duetBound(), [], "nothing is handed over before the write");
    await release();
    assert.equal((await first).type, "send");
    assert.deepEqual({ ...(await second) }, COEX_4);
    assert.equal(env.state().handoffUsed, true);
    assert.equal(env.duetBound().length, 1);
});

test("COEX-002: a logged out stop with a latest screen shows NOTICE-TAB-2", async () => {
    const latest = { gen: 5, tabId: 1, screenId: "FB02001G", forms: formsAt(HOME_PATH) };
    const env = await makeEnv({ gen: 5, loggedOut: true, latest }, undefined, "enabled");
    await assertNotice(submit(env, 1, 5), "TAB-2");
    await assertNotice(submit(env, 2, 4), "TAB-2");
    assert.deepEqual(env.duetBound(), []);
});

test("COEX-002: a logged out stop with no latest screen shows NOTICE-TAB-2", async () => {
    const env = await twoTabs();
    await env.send({ type: "duet:xhr:logout" }, 1);
    await env.setCoex("enabled");
    await assertNotice(submit(env, 1, 5), "TAB-2");
    await assertNotice(submit(env, 2, 4), "TAB-2");
    assert.deepEqual(env.duetBound(), []);
});

test("COEX-002: the handoff ends at once and the next submit does not wait", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await submit(env, 1, 5);
    assert.equal(env.state().job, null);
    const next = submit(env, 2, 4);
    await settle();
    assert.deepEqual({ ...next.peek() }, COEX_4);
});

test("COEX-002: back and reopen from a pre-stop screen send nothing", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await assertNotice(open(env, 1, "back"), "COEX-4");
    await assertNotice(open(env, 1, "reopen"), "COEX-4");
    assert.deepEqual(env.duetBound(), []);
});

test("COEX-002: a logout while stopped is recorded and the next submit shows NOTICE-TAB-2", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await env.send({ type: "duet:xhr:logout" }, 1);
    assert.equal(env.state().loggedOut, true);
    await assertNotice(submit(env, 1, 5), "TAB-2");
    await assertNotice(open(env, 1, "back"), "TAB-2");
    assert.deepEqual(env.duetBound(), []);
});

test("COEX-002: a queued request is answered at once when a stop begins", async () => {
    const env = await twoTabs();
    await submit(env, 1, 5, "menuform", "goFb01701g");
    const waiting = submit(env, 2, 4, "menuform", "goFb01601g");
    await settle();
    assert.equal(waiting.peek(), undefined);
    await env.setCoex("enabled");
    assert.deepEqual({ ...waiting.peek() }, COEX_4);
    assert.equal(env.duetBound().length, 1);
});

test("COEX-002: a late page:loaded is not recorded and its submit is cancelled", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    const reply = await env.send({ type: "duet:page:loaded", screenId: "FB02001G", forms: formsAt(HOME_PATH) }, 3);
    assert.deepEqual({ ...reply }, { type: "loaded", gen: 0 });
    assert.equal(env.state().gen, 5);
    assert.equal(env.state().latest, null);
    await assertNotice(submit(env, 3, 0), "COEX-4");
});

test("COEX-002: the other messages send and record nothing while stopped", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    const ask = async (msg) => ({ ...(await env.send(msg, 1)) });
    const forms = formsAt(HOME_PATH);
    assert.deepEqual(await ask({ type: "duet:page:entry", forms }), { type: "loaded", gen: 0 });
    assert.deepEqual(await ask({ type: "duet:page:other" }), { type: "ok" });
    assert.deepEqual(await ask({ type: "duet:page:error", targetScreenId: "FB02001G" }), { type: "ok" });
    assert.deepEqual(await ask({ type: "duet:revive:done", jobId: "job-1", result: "ok", forms }), { type: "stopped" });
    assert.equal((await ask({ type: "duet:state:get" })).type, "state");
    await assertNotice(open(env, 1, "landing"), "COEX-1");
    await assertNotice(open(env, 1, "entry"), "COEX-1");
    assert.equal(env.state().gen, 5);
    assert.equal(env.state().latest, null);
    assert.deepEqual(env.duetBound(), []);
});

test("COEX-002: a failed handoff write cancels the submit", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    env.failWrites = true;
    await assertNotice(submit(env, 1, 5), "COEX-4");
    env.failWrites = false;
    await assertNotice(submit(env, 1, 5), "COEX-4");
    assert.deepEqual(env.duetBound(), []);
});

test("COEX-002: enabled then unknown keeps the stop number and the used handoff", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await submit(env, 1, 5);
    await env.setCoex("unknown");
    assert.equal(env.state().stopGen, 5);
    assert.equal(env.state().handoffUsed, true);
    await assertNotice(submit(env, 1, 5), "COEX-4");
    await assertNotice(open(env, 1, "landing"), "COEX-3");
    assert.equal(env.duetBound().length, 1);
});

test("COEX-002: a stop during a job start cancels a pending send", async () => {
    const env = await twoTabs();
    const release = env.holdWrites();
    const reply = submit(env, 1, 5);
    await settle();
    await env.setCoex("enabled");
    await release();
    assert.deepEqual({ ...(await reply) }, COEX_4);
    assert.deepEqual(env.duetBound(), []);
    assert.equal(env.state().job, null);
});

test("COEX-002: a stop during a job start cancels a pending plan", async () => {
    const env = await twoTabs();
    const release = env.holdWrites();
    const reply = open(env, 1, "landing");
    await settle();
    await env.setCoex("enabled");
    await release();
    await assertNotice(reply, "COEX-1");
    assert.deepEqual(env.duetBound(), []);
});

test("COEX-002: a stop during a job start cancels a pending revival", async () => {
    const env = await makeEnv();
    const release = env.holdWrites();
    const reply = open(env, 1, "landing");
    await settle();
    await env.setCoex("enabled");
    await release();
    await assertNotice(reply, "COEX-1");
    assert.deepEqual(env.duetBound(), []);
});

/** Starts `request` with storage writes held, then stops and restores before they finish. */
async function overtaken(env, request) {
    const release = env.holdWrites();
    const reply = request();
    await settle();
    await env.setCoex("enabled");
    await env.setCoex("absent");
    await release();
    return reply;
}

test("COEX-004: a stop and a restore during a job start still cancel a pending send", async () => {
    const env = await twoTabs();
    await assertNotice(
        overtaken(env, () => submit(env, 1, 5)),
        "TAB-1",
    );
    assert.deepEqual(env.duetBound(), []);
    assert.equal(env.state().job, null);
    assert.equal(env.state().stopped, false);
});

test("COEX-004: a stop and a restore during a job start still cancel a pending plan", async () => {
    const env = await twoTabs();
    await assertNotice(
        overtaken(env, () => open(env, 1, "landing")),
        "GUARD-3",
    );
    assert.deepEqual(env.duetBound(), []);
    assert.equal(env.state().job, null);
});

test("COEX-004: a stop and a restore during a job start still cancel a pending revival", async () => {
    const env = await makeEnv();
    await assertNotice(
        overtaken(env, () => open(env, 1, "landing")),
        "GUARD-3",
    );
    assert.deepEqual(env.duetBound(), []);
    assert.equal(env.state().job, null);
});

test("COEX-004: a stop and a restore while a revival finishes still cancel the plan", async () => {
    const env = await makeEnv();
    const revive = await open(env, 1, "landing");
    const done = { type: "duet:revive:done", jobId: revive.jobId, result: "ok", forms: formsAt(HOME_PATH) };
    await assertNotice(
        overtaken(env, () => env.send(done, 1)),
        "GUARD-3",
    );
    assert.deepEqual(
        env.duetBound().map((r) => r.type),
        ["revive"],
    );
    assert.equal(env.state().job, null);
});

test("COEX-002: a stop while a revival finishes cancels the plan", async () => {
    const env = await makeEnv();
    const revive = await open(env, 1, "landing");
    const release = env.holdWrites();
    const reply = env.send(
        { type: "duet:revive:done", jobId: revive.jobId, result: "ok", forms: formsAt(HOME_PATH) },
        1,
    );
    await settle();
    await env.setCoex("enabled");
    await release();
    assert.deepEqual({ ...(await reply) }, { type: "stopped" });
    assert.deepEqual(
        env.duetBound().map((r) => r.type),
        ["revive"],
    );
    assert.equal(env.state().job, null);
});

test("COEX-004: after the restore, screens from before the stop are blocked, common forms too", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await env.setCoex("absent");
    // Screen 5 was the latest one when the stop began: its own submit and a common one.
    await assertNotice(submit(env, 1, 5), "TAB-1");
    await assertNotice(submit(env, 1, 5, "menuform", "goFb01701g"), "TAB-1");
    await assertNotice(submit(env, 2, 4), "TAB-1");
    await assertNotice(submit(env, 2, 4, "menuform", "goFb01701g"), "TAB-1");
    assert.deepEqual(env.duetBound(), []);
    assert.equal(await env.load(3, HOME_PATH), 6);
    assert.equal((await submit(env, 3, 6)).type, "send");
});

test("COEX-004: a restart while stopped still blocks the old screens after the restore", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    const next = await restart(env, "enabled");
    await next.setCoex("absent");
    await assertNotice(submit(next, 1, 5, "menuform", "goFb01701g"), "TAB-1");
    await assertNotice(submit(next, 2, 4, "menuform", "goFb01701g"), "TAB-1");
    assert.deepEqual(next.duetBound(), []);
});

test("COEX-004: the restore holds revivals until a new screen is recorded", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await env.setCoex("absent");
    assert.equal(env.state().holdRevive, true);
    await assertNotice(open(env, 1, "landing"), "GUARD-3");
    await assertNotice(open(env, 2, "reopen"), "GUARD-3");
    await assertNotice(env.send({ type: "duet:page:error", targetScreenId: "FB02001G" }, 1), "GUARD-3");
    assert.deepEqual(env.duetBound(), []);
    assert.equal(env.state().job, null);
});

test("COEX-004: a portal entry revives despite the hold", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await env.setCoex("absent");
    const reply = await open(env, 1, "entry", "FB02001G");
    assert.equal(reply.type, "revive");
    assert.equal(reply.targetScreenId, "FB01701G");
});

test("COEX-004: a new screen ends the hold", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await env.setCoex("absent");
    await env.load(3, HOME_PATH);
    assert.equal(env.state().holdRevive, false);
    const reply = await env.send({ type: "duet:page:error", targetScreenId: "FB02001G" }, 3);
    assert.equal(reply.type, "revive");
});

test("COEX-004: the hold survives a worker restart", async () => {
    const env = await twoTabs();
    await env.setCoex("enabled");
    await env.setCoex("absent");
    const next = await restart(env, "absent");
    await assertNotice(open(next, 1, "landing"), "GUARD-3");
    assert.deepEqual(next.duetBound(), []);
});
