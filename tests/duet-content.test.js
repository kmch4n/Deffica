"use strict";

// Runs the DUET content scripts (page.js, nav.js, notice.js, landing.js) in node:vm with a small fake page.
// Covers COEX-002 (stopped pages), COEX-004 (the hold after a restore), NOTICE-001 and SET-002.
// Where a test needs the sender's own replies, the real sender runs in a second context behind `send`.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const Core = require("../extension/duet/core.js");

const EXT_DIR = path.join(__dirname, "..", "extension");
const load = (file) => ({
    filename: path.join(EXT_DIR, ...file.split("/")),
    source: fs.readFileSync(path.join(EXT_DIR, ...file.split("/")), "utf8"),
});
const run = (context, files) => {
    for (const { filename, source } of files.map(load)) {
        vm.runInContext(source, context, { filename });
    }
};
const COEX_KEY = "deffica:base:coex";
const STATE_KEY = "deffica:duet:state";
const PAGE = ["base/coex-reader.js", "duet/core.js", "duet/content/notice.js", "duet/content/nav.js"];

const copy = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

async function settle() {
    for (let i = 0; i < 60; i++) {
        await new Promise((resolve) => setImmediate(resolve));
    }
}

class FakeElement {
    constructor(tagName) {
        this.tagName = tagName.toUpperCase();
        this.children = [];
        this.attributes = {};
        this.listeners = {};
        this.style = {};
        this.parentNode = null;
        this.hidden = false;
        this.disabled = false;
        this.ownText = "";
    }
    get id() {
        return this.attributes.id || "";
    }
    set id(value) {
        this.attributes.id = value;
    }
    get firstChild() {
        return this.children[0] || null;
    }
    get textContent() {
        return this.ownText + this.children.map((child) => child.textContent).join("");
    }
    set textContent(value) {
        this.children = [];
        this.ownText = String(value);
    }
    appendChild(child) {
        return this.insertBefore(child, null);
    }
    insertBefore(child, ref) {
        child.parentNode = this;
        const at = ref ? this.children.indexOf(ref) : this.children.length;
        this.children.splice(at, 0, child);
        return child;
    }
    removeChild(child) {
        this.children.splice(this.children.indexOf(child), 1);
        child.parentNode = null;
        return child;
    }
    setAttribute(name, value) {
        this.attributes[name] = String(value);
    }
    getAttribute(name) {
        return name in this.attributes ? this.attributes[name] : null;
    }
    removeAttribute(name) {
        delete this.attributes[name];
    }
    addEventListener(type, fn) {
        (this.listeners[type] = this.listeners[type] || []).push(fn);
    }
    querySelectorAll() {
        return []; // the fake forms have no hidden inputs
    }
    click() {
        (this.listeners.click || []).forEach((fn) => fn({}));
    }
    find(test) {
        for (const child of this.children) {
            const found = test(child) ? child : child.find?.(test);
            if (found) {
                return found;
            }
        }
        return null;
    }
}

/** The real sender in its own context, sharing storage.local with the page. */
async function makeSender(local, stored) {
    const store = stored ? { [STATE_KEY]: copy(stored) } : {};
    let message = null;
    const changed = [];
    const context = vm.createContext({
        console,
        crypto: { randomUUID: () => "job" },
        setTimeout: () => 0,
        clearTimeout: () => {},
        chrome: {
            runtime: { onMessage: { addListener: (fn) => (message = fn) }, onConnect: { addListener() {} } },
            storage: {
                onChanged: { addListener: (fn) => changed.push(fn) },
                local: { get: async (key) => (key in local ? { [key]: copy(local[key]) } : {}) },
                session: {
                    get: async (key) => (key in store ? { [key]: copy(store[key]) } : {}),
                    set: async (items) => Object.assign(store, copy(items)),
                },
            },
            tabs: { onRemoved: { addListener() {} } },
        },
    });
    run(context, ["base/router.js", "base/coex-reader.js", "duet/core.js", "duet/background.js"]);
    context.DefficaRouter.install(context.chrome.runtime);
    context.DefficaDuetSender.start({ coexReady: Promise.resolve() });
    await settle();
    return {
        state: () => store[STATE_KEY],
        send: (msg) =>
            new Promise((resolve) =>
                message(copy(msg), { tab: { id: 1 }, documentId: "doc" }, (reply) => resolve(copy(reply))),
            ),
        setCoex: async (betterDuet) => {
            local[COEX_KEY] = { betterDuet, betterEclass: "absent" };
            changed.forEach((fn) => fn({ [COEX_KEY]: { newValue: local[COEX_KEY] } }, "local"));
            await settle();
        },
    };
}

/**
 * A fake DUET page. `options.reply` answers runtime messages; `options.contents` adds DUET's #contents;
 * `options.heldRead` makes storage.local wait until env.releaseRead().
 */
function makePage(options = {}) {
    const env = { sent: [], posted: [], fetches: [], opened: [], replaced: [], writes: [], nonce: null };
    env.local = options.local || { [COEX_KEY]: { betterDuet: options.betterDuet || "absent" } };

    const documentElement = new FakeElement("html");
    const body = new FakeElement("body");
    documentElement.appendChild(body);
    const byId = (id) => documentElement.find((element) => element.id === id);
    const add = (tag, id, attributes = {}) => {
        const element = new FakeElement(tag);
        element.id = id;
        Object.assign(element.attributes, attributes);
        body.appendChild(element);
        return element;
    };
    if (options.contents !== false) {
        add("div", "contents");
    }
    if (options.screen !== false) {
        add("div", "menu");
        add("form", "menuform", { action: "/gakusei/html/fb/fb020/FB02001G.html" });
    }

    const documentListeners = {};
    const document = {
        documentElement,
        body,
        title: "",
        readyState: "complete",
        getElementById: byId,
        createElement: (tag) => new FakeElement(tag),
        createTextNode: (text) => ({ textContent: String(text), parentNode: null }),
        querySelectorAll: () => [],
        addEventListener: (type, fn) => (documentListeners[type] = documentListeners[type] || []).push(fn),
        dispatchEvent(event) {
            if (event.type === "deffica:duet:init") {
                env.nonce = event.detail;
            }
        },
    };

    let release = null;
    const held = options.heldRead ? new Promise((resolve) => (release = resolve)) : null;
    env.releaseRead = async () => {
        release();
        await settle();
    };

    const messageListeners = [];
    const stored = new Map(Object.entries(options.session || {}));
    const sandbox = {
        console,
        document,
        location: {
            origin: "https://duet.doshisha.ac.jp",
            search: options.search || "",
            replace: (url) => env.replaced.push(url),
        },
        sessionStorage: {
            getItem: (key) => (stored.has(key) ? stored.get(key) : null),
            setItem: (key, value) => {
                env.writes.push(key);
                stored.set(key, value);
            },
            removeItem: (key) => stored.delete(key),
        },
        crypto: { randomUUID: () => "nonce" },
        CustomEvent: class {
            constructor(type, init) {
                this.type = type;
                this.detail = init && init.detail;
            }
        },
        URL,
        URLSearchParams,
        setTimeout: () => 0,
        clearTimeout: () => {},
        setInterval: () => 0,
        clearInterval: () => {},
        fetch: async (url, init) => {
            env.fetches.push({ url, method: (init && init.method) || "GET" });
            return options.fetch ? options.fetch(env) : null;
        },
        HTMLFormElement: function HTMLFormElement() {},
        open: (url) => env.opened.push(url),
        postMessage: (message) => env.posted.push(message),
        addEventListener: (type, fn) => type === "message" && messageListeners.push(fn),
        chrome: {
            runtime: {
                id: "deffica",
                connect: () => ({ postMessage() {}, disconnect() {} }),
                sendMessage: async (message) => {
                    env.sent.push(copy(message));
                    return options.reply(copy(message), env);
                },
            },
            storage: {
                onChanged: { addListener() {}, removeListener() {} },
                local: {
                    get: async (key) => {
                        await held;
                        return key in env.local ? { [key]: copy(env.local[key]) } : {};
                    },
                },
            },
        },
    };
    sandbox.window = sandbox;
    sandbox.HTMLFormElement.prototype.submit = function () {};
    const context = vm.createContext(sandbox);
    env.context = context;

    env.load = async (script) => {
        run(context, [...PAGE, "duet/content/" + script]);
        await settle();
    };
    /** Delivers a message from the MAIN-world hook. */
    env.hook = async (type, payload) => {
        const source = vm.runInContext("window", context);
        const data = { __deffica_duet: type, nonce: env.nonce, ...payload };
        messageListeners.forEach((fn) => fn({ source, data }));
        await settle();
    };
    env.postedTypes = () => env.posted.map((m) => m.__deffica_duet);
    env.sentTypes = () => env.sent.map((m) => m.type);
    env.notice = () => documentElement.find((element) => element.id === "dfd-notice");
    env.noticeId = () => env.notice()?.getAttribute("data-dfd-notice-id") ?? null;
    env.button = () => env.notice().find((element) => element.className === "dfd-button");
    env.landingStatus = () => documentElement.find((element) => element.className === "dfd-landing__status");
    return env;
}

/** Replies of a sender that is running normally. */
const running = (msg) => {
    if (msg.type === "duet:state:get") {
        return { type: "state", tabId: 1, loggedOut: false };
    }
    return msg.type === "duet:page:loaded" ? { type: "loaded", gen: 1 } : { type: "ok" };
};

test("COEX-002: with unknown, the page disables the hook, sends nothing and shows COEX-3", async () => {
    const env = makePage({ betterDuet: "unknown", reply: running });
    await env.load("page.js");
    assert.ok(env.postedTypes().includes("hook:disable"));
    assert.deepEqual(env.sent, []);
    assert.deepEqual(env.writes, []);
    assert.equal(env.noticeId(), "COEX-3");
});

test("COEX-002: two submits before the value is read hand over only the first", async () => {
    const env = makePage({ betterDuet: "enabled", heldRead: true, reply: running });
    await env.load("page.js");
    await env.hook("submit:intercepted", { reqId: "1", formId: "menuform", actionName: "goFb01701g" });
    await env.hook("submit:intercepted", { reqId: "2", formId: "menuform", actionName: "goFb01601g" });
    assert.deepEqual(env.postedTypes(), ["submit:ack", "submit:ack"]);
    await env.releaseRead();
    const outcomes = env.posted.filter((m) => /submit:(execute|restore)/.test(m.__deffica_duet));
    assert.deepEqual(
        outcomes.map((m) => [m.__deffica_duet, m.reqId]),
        [
            ["submit:execute", "1"],
            ["submit:restore", "2"],
        ],
    );
    assert.deepEqual(env.sent, []);
});

test("COEX-002: a stopped page acknowledges a logout without reporting it and ignores Back", async () => {
    const env = makePage({ betterDuet: "enabled", reply: running });
    await env.load("page.js");
    await env.hook("xhr:logout", { reqId: "3" });
    await env.hook("back:requested", {});
    assert.ok(env.postedTypes().includes("logout:ack"));
    assert.deepEqual(env.sent, []);
    assert.deepEqual(env.writes, []);
});

test("COEX-002: no notice without #contents", async () => {
    const env = makePage({ betterDuet: "enabled", contents: false, reply: running });
    await env.load("page.js");
    assert.equal(env.notice(), null);
    assert.deepEqual(env.sent, []);
});

test("COEX-002: the landing page shows the text and opens nothing", async () => {
    const env = makePage({ betterDuet: "enabled", screen: false, contents: false, reply: running });
    await env.load("landing.js");
    assert.equal(env.noticeId(), "COEX-1");
    assert.deepEqual(env.sent, []);
    assert.deepEqual(env.fetches, []);
});

test("COEX-002: a revival stops before its next request", async () => {
    const env = makePage({
        reply: running,
        // BetterDuet shows up while the first entry page is on its way.
        fetch: (page) => {
            page.local[COEX_KEY] = { betterDuet: "enabled" };
            return { ok: true, type: "basic", text: async () => "認証エラー" };
        },
    });
    run(env.context, PAGE);
    const reply = await env.context.DefficaDuetNav.revive("job");
    assert.equal(reply.type, "stopped");
    assert.equal(env.fetches.length, 1);
    assert.deepEqual(env.sent, []);
});

test("COEX-002: a plan that arrives during a stop is not submitted", async () => {
    const env = makePage({ betterDuet: "enabled", reply: running });
    run(env.context, PAGE);
    let stopped = 0;
    const plan = { action: "/x", fields: [] };
    const result = await env.context.DefficaDuetNav.handleReply(
        { type: "plan", plan },
        { onStopped: () => (stopped += 1) },
    );
    assert.equal(result, "stopped");
    assert.equal(stopped, 1);
    assert.equal(env.context.document.documentElement.children.length, 1, "no form was added");
});

for (const [betterDuet, expectedReplace, expectedNotice] of [
    ["absent", [Core.SSO_RETRY_URL], null],
    ["enabled", [], "COEX-1"],
]) {
    test(`COEX-002: no SSO retry while stopped (${betterDuet} when the answer comes)`, async () => {
        const env = makePage({
            screen: false,
            contents: false,
            reply: (msg, page) => {
                if (msg.type === "duet:state:get") {
                    return { type: "state", tabId: 1, loggedOut: false };
                }
                page.local[COEX_KEY] = { betterDuet };
                return { type: "notice", id: "GUARD-4" };
            },
        });
        await env.load("landing.js");
        assert.deepEqual(env.replaced, expectedReplace);
        assert.equal(env.noticeId(), expectedNotice);
    });
}

test("NOTICE-001: the COEX-4 button opens the portal and sends nothing", async () => {
    const env = makePage({
        reply: (msg) => (msg.type === "duet:submit:request" ? { type: "notice", id: "COEX-4" } : running(msg)),
    });
    await env.load("page.js");
    await env.hook("submit:intercepted", { reqId: "1", formId: "form1", actionName: "x" });
    assert.equal(env.noticeId(), "COEX-4");
    const sent = env.sent.length;
    env.button().click();
    await settle();
    assert.deepEqual(env.opened, [Core.SSO_PORTAL_URL]);
    assert.equal(env.sent.length, sent);
    // COEX-005: nothing goes to DUET, and the tab keeps its screen and its notice.
    assert.deepEqual(env.fetches, []);
    assert.deepEqual(env.replaced, []);
    assert.equal(env.noticeId(), "COEX-4");
});

/** A landing page or screen whose messages reach the real sender, after a stop and a restore. */
async function withSender(options, betweenLoadAndRestore) {
    const local = { [COEX_KEY]: { betterDuet: "absent" } };
    const sender = await makeSender(local, options.stored);
    const env = makePage({ ...options, local, reply: (msg) => sender.send(msg) });
    env.sender = sender;
    if (betweenLoadAndRestore) {
        await betweenLoadAndRestore(env);
    }
    await sender.setCoex("enabled");
    await sender.setCoex("absent");
    return env;
}

const landing = { screen: false, contents: false, stored: { gen: 5 } };

test("COEX-004: a held revival shows GUARD-3 on the landing page and fetches nothing", async () => {
    const env = await withSender({ ...landing, search: "?from=fb/fb017/FB01701G.html" });
    await env.load("landing.js");
    assert.equal(env.noticeId(), "GUARD-3");
    assert.deepEqual(env.fetches, []);
});

test("COEX-004: reopen on a TAB-1 bar under the hold fetches nothing", async () => {
    const env = await withSender({ stored: { gen: 3 } }, (page) => page.load("page.js"));
    await env.hook("submit:intercepted", { reqId: "1", formId: "form1", actionName: "x" });
    assert.equal(env.noticeId(), "TAB-1");
    env.button().click();
    await settle();
    assert.equal(env.noticeId(), "GUARD-3");
    assert.deepEqual(env.fetches, []);
});

test("COEX-004: portal entry under the hold revives", async () => {
    const env = await withSender({ ...landing, search: "?from=fb/fb010/FB01001G.html" });
    await env.load("landing.js");
    assert.equal(env.fetches.length, 1);
    assert.equal(env.fetches[0].url, Core.ENTRY_PATH);
});

test("SET-002: the content scripts read the switches through DefficaDuetCore.readSettings", () => {
    for (const file of ["page.js", "links.js"]) {
        const { source } = load("duet/content/" + file);
        assert.match(source, /C\.readSettings\(/, file);
        assert.doesNotMatch(source, /deffica:duet:settings/, file);
    }
});
