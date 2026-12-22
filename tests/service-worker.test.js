"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");
const vm = require("node:vm");

const extensionDir = path.join(__dirname, "..", "extension");

// A chrome.events.Event that records its listeners.
const fakeEvent = () => {
    const listeners = [];
    return {
        listeners,
        addListener: (listener) => listeners.push(listener),
        fire: (...args) => listeners.forEach((listener) => listener(...args)),
    };
};

// Compared as JSON data: values written from the vm context have that context's prototypes.
const sameValue = (a, b) => a !== undefined && isDeepStrictEqual(JSON.parse(JSON.stringify(a)), b);

// chrome.storage.local backed by `items`. A write that changes a value fires storage.onChanged.
const fakeArea = (onChanged) => {
    const items = {};
    return {
        items,
        get: async (key) => (key in items ? { [key]: items[key] } : {}),
        set: async (values) => {
            const changes = Object.fromEntries(
                Object.entries(values)
                    .filter(([key, newValue]) => !sameValue(items[key], JSON.parse(JSON.stringify(newValue))))
                    .map(([key, newValue]) => [key, { oldValue: items[key], newValue }]),
            );
            Object.assign(items, values);
            if (Object.keys(changes).length > 0) {
                queueMicrotask(() => onChanged.fire(changes, "local"));
            }
        },
    };
};

const fakeDnr = () => {
    const dnr = {
        calls: [],
        // A JSON copy: the arguments come from the vm context, with that context's prototypes.
        updateEnabledRulesets: async (options) => {
            dnr.calls.push(JSON.parse(JSON.stringify(options)));
        },
    };
    return dnr;
};

const fakeChrome = () => {
    const onChanged = fakeEvent();
    const reloads = [];
    return {
        reloads,
        runtime: { onMessage: fakeEvent(), onConnect: fakeEvent(), onInstalled: fakeEvent(), onStartup: fakeEvent() },
        storage: { local: fakeArea(onChanged), session: { get: async () => ({}), set: async () => {} }, onChanged },
        tabs: { onRemoved: fakeEvent(), create: () => {}, reload: (...args) => reloads.push(args) },
        declarativeNetRequest: fakeDnr(),
        management: {
            getAll: async () => [],
            onEnabled: fakeEvent(),
            onDisabled: fakeEvent(),
            onInstalled: fakeEvent(),
            onUninstalled: fakeEvent(),
        },
    };
};

const BETTERDUET = [{ name: "BetterDuet", enabled: true }];
const DUET_SETTINGS = "deffica:duet:settings";

// getAll that answers only when the test says so.
const holdDetection = (fake) => {
    let answer;
    const list = new Promise((resolve) => {
        answer = resolve;
    });
    fake.management.getAll = () => list;
    return answer;
};

// The three moments of SET-007. `settings` is what the settings change writes.
const TRIGGERS = {
    onInstalled: (fake) => fake.runtime.onInstalled.fire({ reason: "install" }),
    onStartup: (fake) => fake.runtime.onStartup.fire(),
    "settings change": (fake, settings) => fake.storage.local.set({ [DUET_SETTINGS]: settings }),
};

// Every call made so far decides duet_guard this way, and there is at least one.
const assertGuard = (calls, expected, label) => {
    assert.ok(calls.length > 0, label);
    for (const call of calls) {
        assert.equal(call.enableRulesetIds.includes("duet_guard"), expected, label);
        assert.equal(call.disableRulesetIds.includes("duet_guard"), !expected, label);
    }
};

const assertEclassStaysEnabled = (calls, label) => {
    for (const call of calls) {
        assert.ok(call.enableRulesetIds.includes("eclass_headers"), label);
        assert.ok(!call.disableRulesetIds.includes("eclass_headers"), label);
    }
};

// Lets every pending promise of the loaded worker settle.
const settle = () => new Promise((resolve) => setImmediate(resolve));

// Values made inside the vm context have that context's prototypes.
const stored = (fake, key) => JSON.parse(JSON.stringify(fake.storage.local.items[key] ?? null));

// One context for all scripts, as in a real Service Worker: a top-level name declared twice throws.
const createServiceWorkerContext = (fake) => {
    // URL is a Web API that a new vm context lacks; the ECORE-008 check refuses every URL without it.
    const context = vm.createContext({ chrome: fake, URL });
    const run = (file) => {
        const filename = path.join(extensionDir, file);
        vm.runInContext(fs.readFileSync(filename, "utf8"), context, { filename });
    };
    context.importScripts = (...files) => files.forEach(run);
    return context;
};

const loadServiceWorker = (fake) => {
    const context = createServiceWorkerContext(fake);
    context.importScripts("background.js");
    return context;
};

test("BASE-001: background.js loads its parts and registers one message listener", () => {
    const fake = fakeChrome();
    const worker = loadServiceWorker(fake);

    assert.equal(fake.runtime.onMessage.listeners.length, 1);

    // The listener is the default router: a handler registered on it receives the message.
    const received = [];
    worker.DefficaRouter.register("base", ["base:ping"], (message) => {
        received.push(message.type);
        return true;
    });
    assert.equal(
        fake.runtime.onMessage.listeners[0]({ type: "base:ping" }, {}, () => {}),
        true,
    );
    assert.deepEqual(received, ["base:ping"]);
});

test("BASE-001, ECORE-004: eclass:previewFile reaches the save worker", () => {
    const fake = fakeChrome();
    const tabs = [];
    fake.tabs.create = (options, callback) => {
        tabs.push(JSON.parse(JSON.stringify(options)));
        callback({ id: 7 });
    };
    loadServiceWorker(fake);
    const responses = [];
    const send = (url) =>
        fake.runtime.onMessage.listeners[0]({ type: "eclass:previewFile", url }, { tab: { index: 3 } }, (response) =>
            responses.push(JSON.parse(JSON.stringify(response))),
        );
    const file = "https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf";

    assert.equal(send(file), true);
    // ECORE-008: the real check of the worker, not only the one the unit tests load.
    assert.equal(send("https://duet.doshisha.ac.jp/gakusei/sample.pdf"), true);

    assert.deepEqual(tabs, [{ url: `${file}?_preview=1`, active: true, index: 4 }]);
    assert.deepEqual(responses, [
        { success: true, tabId: 7 },
        { error: "DUET の URL のため、保存もプレビューもしませんでした。" },
    ]);
});

test("BASE-001: the loader rejects a duplicate top-level name and a wrong path", () => {
    const context = createServiceWorkerContext(fakeChrome());

    assert.throws(() => context.importScripts("base/router.js", "base/router.js"), /already been declared/);
    assert.throws(() => context.importScripts("base/missing.js"), /ENOENT/);
});

test("COEX-001: every start detects and stores the result", async () => {
    const fake = fakeChrome();
    let list = [{ name: "BetterDuet", enabled: true }];
    fake.management.getAll = async () => list;

    // No event fires: loading the worker is what detects.
    loadServiceWorker(fake);
    await settle();
    assert.deepEqual(stored(fake, "deffica:base:coex"), { betterDuet: "enabled", betterEclass: "absent" });

    list = [{ name: "BetterE-class", enabled: true }];
    loadServiceWorker(fake);
    await settle();
    assert.deepEqual(stored(fake, "deffica:base:coex"), { betterDuet: "absent", betterEclass: "enabled" });
});

// Loads a worker over this list, with nothing stored yet, and returns what it stores as the result.
const detectedBy = async (list) => {
    const fake = fakeChrome();
    fake.management.getAll = async () => list;
    loadServiceWorker(fake);
    await settle();
    return stored(fake, "deffica:base:coex");
};

const ABSENT = { betterDuet: "absent", betterEclass: "absent" };
const DUET_ENABLED = { betterDuet: "enabled", betterEclass: "absent" };

test("COEX-001: a disabled, re-cased or suffixed name is stored as absent", async () => {
    const others = [
        { name: "BetterDuet", enabled: false },
        { name: "betterduet", enabled: true },
        { name: "BetterDuet (fork)", enabled: true },
    ];

    for (const list of [...others.map((extension) => [extension]), others]) {
        assert.deepEqual(await detectedBy(list), ABSENT, JSON.stringify(list));
    }
});

test("COEX-001: one enabled item among duplicates is stored as enabled", async () => {
    const off = { name: "BetterDuet", enabled: false };
    const on = { name: "BetterDuet", enabled: true };

    for (const list of [
        [off, on],
        [on, off],
    ]) {
        assert.deepEqual(await detectedBy(list), DUET_ENABLED, JSON.stringify(list));
    }
});

test("COEX-001: the stored result does not depend on the extension ID", async () => {
    for (const id of ["a".repeat(32), "b".repeat(32)]) {
        assert.deepEqual(await detectedBy([{ id, name: "BetterDuet", enabled: true }]), DUET_ENABLED, id);
    }
});

test("SET-007: a first run with BetterDuet enabled never enables duet_guard", async () => {
    const fake = fakeChrome();
    const answer = holdDetection(fake);

    loadServiceWorker(fake);
    fake.runtime.onInstalled.fire({ reason: "install" });
    await settle();
    answer(BETTERDUET);
    await settle();

    const { calls } = fake.declarativeNetRequest;
    assertGuard(calls, false);
    assertEclassStaysEnabled(calls);
});

test("SET-007: a stale 'absent' is not used before detection", async () => {
    const fake = fakeChrome();
    fake.storage.local.items["deffica:base:coex"] = { betterDuet: "absent", betterEclass: "absent" };
    const answer = holdDetection(fake);

    loadServiceWorker(fake);
    fake.runtime.onStartup.fire();
    await fake.storage.local.set({ [DUET_SETTINGS]: { protection: true } });
    await settle();
    // Nothing is decided from the old value while this start's detection runs.
    assert.deepEqual(fake.declarativeNetRequest.calls, []);

    answer(BETTERDUET);
    await settle();

    assertGuard(fake.declarativeNetRequest.calls, false);
});

test("COEX-001: a failing getAll disables duet_guard only", async () => {
    const fake = fakeChrome();
    fake.storage.local.items["deffica:base:coex"] = { betterDuet: "absent", betterEclass: "absent" };
    fake.management.getAll = () => Promise.reject(new Error("denied"));

    loadServiceWorker(fake);
    fake.runtime.onStartup.fire();
    await settle();

    const { calls } = fake.declarativeNetRequest;
    assertGuard(calls, false);
    assertEclassStaysEnabled(calls);
});

test("SET-007: every start syncs once detection is done", async () => {
    const cases = [
        { list: [], betterDuet: "absent", protection: true, guard: true },
        { list: [], betterDuet: "absent", protection: false, guard: false },
        { list: BETTERDUET, betterDuet: "enabled", protection: true, guard: false },
    ];

    for (const { list, betterDuet, protection, guard } of cases) {
        const label = `${betterDuet}, protection ${protection}`;
        const fake = fakeChrome();
        // The stored result is already what the detection finds, so it writes nothing and no event fires.
        fake.storage.local.items["deffica:base:coex"] = { betterDuet, betterEclass: "absent" };
        fake.storage.local.items[DUET_SETTINGS] = { protection };
        fake.management.getAll = async () => list;

        loadServiceWorker(fake);
        // Registered synchronously: Chrome starts the worker at browser launch only for an onStartup listener.
        assert.equal(fake.runtime.onInstalled.listeners.length, 1, label);
        assert.equal(fake.runtime.onStartup.listeners.length, 1, label);
        // The ruleset sync and the DUET sender each follow the stored values.
        assert.equal(fake.storage.onChanged.listeners.length, 2, label);
        await settle();

        assert.equal(fake.declarativeNetRequest.calls.length, 1, label);
        assertGuard(fake.declarativeNetRequest.calls, guard, label);
        assertEclassStaysEnabled(fake.declarativeNetRequest.calls, label);
    }
});

test("SET-007: with BetterDuet absent, startup and a settings change follow protection", async () => {
    for (const protection of [true, false]) {
        for (const [name, trigger] of Object.entries(TRIGGERS)) {
            const label = `${name}, protection ${protection}`;
            const fake = fakeChrome();
            const startsAs = name === "settings change" ? !protection : protection;
            fake.storage.local.items[DUET_SETTINGS] = { protection: startsAs };
            loadServiceWorker(fake);
            await settle();
            const before = fake.declarativeNetRequest.calls.length;

            trigger(fake, { protection });
            await settle();

            assertGuard(fake.declarativeNetRequest.calls.slice(before), protection, label);
        }
    }
});

test("SET-007: with BetterDuet enabled or unknown, nothing enables duet_guard", async () => {
    const detections = {
        enabled: async () => BETTERDUET,
        unknown: () => Promise.reject(new Error("denied")),
    };

    for (const [betterDuet, getAll] of Object.entries(detections)) {
        for (const [name, trigger] of Object.entries(TRIGGERS)) {
            const label = `${name}, ${betterDuet}`;
            const settings = { protection: true, back: false, links: true };
            // A settings change has to change the value: an unchanged one need not fire onChanged.
            const startsAs = name === "settings change" ? { ...settings, protection: false } : settings;
            const fake = fakeChrome();
            fake.management.getAll = getAll;
            fake.storage.local.items[DUET_SETTINGS] = { ...startsAs };
            loadServiceWorker(fake);
            await settle();
            const before = fake.declarativeNetRequest.calls.length;

            trigger(fake, { ...settings });
            await settle();

            assert.ok(fake.declarativeNetRequest.calls.length > before, label);
            assertGuard(fake.declarativeNetRequest.calls, false, label);
            assert.deepEqual(fake.storage.local.items[DUET_SETTINGS], settings, label);
        }
    }
});

test("SET-007: an e-class settings change makes no call", async () => {
    const fake = fakeChrome();
    loadServiceWorker(fake);
    await settle();
    const before = fake.declarativeNetRequest.calls.length;
    assert.ok(before > 0);

    await fake.storage.local.set({ "deffica:eclass:settings": { darkMode: true } });
    await settle();

    assert.equal(fake.declarativeNetRequest.calls.length, before);
});

test("BASE-006: a later detection result reaches the rulesets through storage", async () => {
    const fake = fakeChrome();
    let list = BETTERDUET;
    fake.management.getAll = async () => list;
    loadServiceWorker(fake);
    await settle();
    assertGuard(fake.declarativeNetRequest.calls, false);
    const before = fake.declarativeNetRequest.calls.length;

    list = [];
    fake.management.onDisabled.fire(BETTERDUET[0]);
    await settle();

    assertGuard(fake.declarativeNetRequest.calls.slice(before), true);
});

test("COEX-004: disabling BetterDuet restores duet_guard as protection says, and reloads no tab", async () => {
    for (const protection of [true, false]) {
        const fake = fakeChrome();
        const settings = { protection, back: true, links: true };
        fake.storage.local.items[DUET_SETTINGS] = settings;
        let list = BETTERDUET;
        fake.management.getAll = async () => list;
        loadServiceWorker(fake);
        await settle();
        assert.equal(stored(fake, "deffica:base:coex").betterDuet, "enabled");
        assertGuard(fake.declarativeNetRequest.calls, false);
        const before = fake.declarativeNetRequest.calls.length;

        list = [{ name: "BetterDuet", enabled: false }];
        fake.management.onDisabled.fire(list[0]);
        await settle();

        assert.equal(stored(fake, "deffica:base:coex").betterDuet, "absent");
        assertGuard(fake.declarativeNetRequest.calls.slice(before), protection, `protection ${protection}`);
        assert.deepEqual(fake.reloads, []);
        assert.deepEqual(stored(fake, DUET_SETTINGS), settings);
    }
});

test("COEX-004: uninstalling BetterE-class restores eclass_headers, and reloads no tab", async () => {
    const fake = fakeChrome();
    const settings = { enableDarkMode: true };
    fake.storage.local.items["deffica:eclass:settings"] = settings;
    let list = [{ name: "BetterE-class", enabled: true }];
    fake.management.getAll = async () => list;
    loadServiceWorker(fake);
    await settle();
    assert.equal(stored(fake, "deffica:base:coex").betterEclass, "enabled");
    const { calls } = fake.declarativeNetRequest;
    assert.ok(calls.length > 0);
    assert.ok(calls.every((call) => call.disableRulesetIds.includes("eclass_headers")));
    const before = calls.length;

    list = [];
    // Only the ID arrives with this event.
    fake.management.onUninstalled.fire("sampleid");
    await settle();

    assert.equal(stored(fake, "deffica:base:coex").betterEclass, "absent");
    assert.ok(calls.length > before);
    assertEclassStaysEnabled(calls.slice(before));
    assert.deepEqual(fake.reloads, []);
    assert.deepEqual(stored(fake, "deffica:eclass:settings"), settings);
});
