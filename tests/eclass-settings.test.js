const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const SETTINGS_PATH = path.join(__dirname, "..", "extension", "eclass", "utils", "settings.js");
const EXTENSION_ROOT = path.join(__dirname, "..", "extension");
const KEY = "deffica:eclass:settings";

// Same order as DEFAULT_SETTINGS in the file ported from BetterE-class v1.8.4
const DEFAULTS = {
    enableNewTab: true,
    enableAttachmentTab: true,
    enableDirectDownload: true,
    enableVideoAutoAdvance: false,
    enableVideoMute: false,
    enableVideoMergeDownload: false,
    preventMessagePopup: true,
    enableDeadlineHighlight: true,
    enableTocSidebar: true,
    hideSaturday: false,
    hide67thPeriod: false,
    enableDarkMode: false,
    debugMode: false,
};

// Values built inside the vm context have another Object.prototype; copy them into this realm before comparing.
function plain(value) {
    return structuredClone(value);
}

function createHarness({ local = {}, sync = {} } = {}) {
    const data = { ...local };
    const syncData = { ...sync };
    const state = { getMode: null, setMode: null, gate: null };
    const events = [];
    const getCalls = [];
    const setCalls = [];
    const syncGetCalls = [];
    const listeners = [];
    const addCalls = [];
    const removeCalls = [];

    function pick(source, keys) {
        const result = {};
        const requested = typeof keys === "string" ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
        requested.forEach((key) => {
            if (Object.prototype.hasOwnProperty.call(source, key)) result[key] = source[key];
        });
        return result;
    }

    const localArea = {
        get(keys) {
            getCalls.push(keys);
            events.push("get");
            if (state.getMode === "throw") throw new Error("get threw");
            if (state.getMode === "reject") return Promise.reject(new Error("get rejected"));
            const result = pick(data, keys);
            if (state.gate) return state.gate.then(() => result);
            return Promise.resolve(result);
        },
        async set(values) {
            setCalls.push(values);
            events.push("set");
            if (state.setMode === "reject") throw new Error("set rejected");
            Object.assign(data, values);
        },
    };
    const syncArea = {
        async get(keys) {
            syncGetCalls.push(keys);
            return pick(syncData, keys);
        },
        async set(values) {
            Object.assign(syncData, values);
        },
    };
    const onChanged = {
        addListener(listener) {
            addCalls.push(listener);
            listeners.push(listener);
        },
        removeListener(listener) {
            removeCalls.push(listener);
            const index = listeners.indexOf(listener);
            if (index >= 0) listeners.splice(index, 1);
        },
    };

    // No window: the Service Worker loads this file in the same way.
    const context = { chrome: { storage: { local: localArea, sync: syncArea, onChanged } }, console };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(SETTINGS_PATH, "utf8"), context);

    return {
        api: context.DefficaEclass.settings,
        data,
        syncData,
        state,
        events,
        getCalls,
        setCalls,
        syncGetCalls,
        listeners,
        addCalls,
        removeCalls,
        emit(changes, area = "local") {
            [...listeners].forEach((listener) => listener(changes, area));
        },
        hold() {
            let release;
            state.gate = new Promise((resolve) => {
                release = resolve;
            });
            return () => {
                state.gate = null;
                release();
            };
        },
    };
}

// Run a body with console.error silenced, returning the logged calls.
async function withSilencedErrors(body) {
    const original = console.error;
    const logged = [];
    console.error = (...args) => logged.push(args);
    try {
        await body();
    } finally {
        console.error = original;
    }
    return logged;
}

function tick() {
    return new Promise((resolve) => setImmediate(resolve));
}

test("ECORE-001: an empty storage gives the thirteen defaults", async () => {
    const harness = createHarness();

    assert.equal(harness.api.SETTINGS_KEY, KEY);
    assert.deepEqual(Object.keys(plain(harness.api.DEFAULT_SETTINGS)), Object.keys(DEFAULTS));
    assert.deepEqual(plain(harness.api.DEFAULT_SETTINGS), DEFAULTS);
    assert.deepEqual(plain(await harness.api.getSettings()), DEFAULTS);
    assert.equal(Object.keys(await harness.api.getSettings()).length, 13);
    assert.deepEqual(plain(await harness.api.getSettings(["hideSaturday", "enableNewTab"])), {
        hideSaturday: false,
        enableNewTab: true,
    });
    assert.equal(await harness.api.getSetting("enableNewTab"), true);
});

test("ECORE-001: one stored item is used and the other twelve are defaults", async () => {
    const harness = createHarness({ local: { [KEY]: { enableDarkMode: true } } });

    assert.deepEqual(plain(await harness.api.getSettings()), { ...DEFAULTS, enableDarkMode: true });
    assert.equal(harness.getCalls.length, 1);
    assert.deepEqual(plain(harness.getCalls[0]), [KEY]);
});

test("ECORE-001: a failing read returns the defaults and does not throw", async () => {
    for (const mode of ["reject", "throw"]) {
        const harness = createHarness({ local: { [KEY]: { enableDarkMode: true } } });
        harness.state.getMode = mode;

        const logged = await withSilencedErrors(async () => {
            assert.deepEqual(plain(await harness.api.getSettings()), DEFAULTS);
            assert.equal(await harness.api.getSetting("debugMode"), false);
        });
        assert.equal(logged.length, 2);
        assert.equal(logged[0][0], "[Deffica] Failed to get settings:");
    }
});

test("ECORE-001, BASE-002: the originals' keys and chrome.storage.sync are not read", async () => {
    const harness = createHarness({
        local: { betterEclass_enableDarkMode: true, enableDarkMode: true },
        sync: { enableDarkMode: true },
    });

    assert.equal(await harness.api.getSetting("enableDarkMode"), false);
    assert.equal(harness.syncGetCalls.length, 0);
    assert.equal(harness.setCalls.length, 0);
});

test("ECORE-001: a stored value of the wrong shape reads as the defaults", async () => {
    for (const wrong of ["x", [], null]) {
        const harness = createHarness({ local: { [KEY]: wrong } });
        assert.deepEqual(plain(await harness.api.getSettings()), DEFAULTS);
    }

    const harness = createHarness({ local: { [KEY]: { enableDarkMode: "yes" } } });
    assert.equal(await harness.api.getSetting("enableDarkMode"), "yes");
});

test("ECORE-001: setSettings changes only the given item", async () => {
    const harness = createHarness({ local: { [KEY]: { enableDarkMode: true, extra: 1 } } });

    assert.equal(await harness.api.setSettings({ hideSaturday: true }), true);
    assert.equal(harness.setCalls.length, 1);
    assert.deepEqual(Object.keys(harness.setCalls[0]), [KEY]);
    assert.deepEqual(plain(harness.setCalls[0][KEY]), { enableDarkMode: true, extra: 1, hideSaturday: true });

    assert.equal(await harness.api.setSetting("debugMode", true), true);
    assert.deepEqual(plain(harness.data[KEY]), { enableDarkMode: true, extra: 1, hideSaturday: true, debugMode: true });
});

test("ECORE-001: setSettings starts from an empty object when the stored value has the wrong shape", async () => {
    const harness = createHarness({ local: { [KEY]: [1, 2] } });

    assert.equal(await harness.api.setSettings({ hideSaturday: true }), true);
    assert.deepEqual(plain(harness.data[KEY]), { hideSaturday: true });
});

test("ECORE-001: two overlapping writes keep both items", async () => {
    const harness = createHarness();
    const release = harness.hold();

    const first = harness.api.setSettings({ hideSaturday: true });
    const second = harness.api.setSettings({ enableDarkMode: true });
    await tick();
    assert.equal(harness.getCalls.length, 1);

    release();
    assert.deepEqual(await Promise.all([first, second]), [true, true]);

    assert.deepEqual(plain(harness.data[KEY]), { hideSaturday: true, enableDarkMode: true });
    assert.deepEqual(harness.events, ["get", "set", "get", "set"]);
});

test("ECORE-001: a failed read or write is reported and a failed read writes nothing", async () => {
    const harness = createHarness();

    harness.state.getMode = "reject";
    const logged = await withSilencedErrors(async () => {
        assert.equal(await harness.api.setSettings({ hideSaturday: true }), false);
    });
    assert.equal(harness.setCalls.length, 0);
    assert.equal(logged[0][0], "[Deffica] Failed to set settings:");

    harness.state.getMode = null;
    harness.state.setMode = "reject";
    const loggedWrite = await withSilencedErrors(async () => {
        assert.equal(await harness.api.setSettings({ hideSaturday: true }), false);
    });
    assert.equal(harness.setCalls.length, 1);
    assert.equal(loggedWrite.length, 1);
    assert.equal(loggedWrite[0][0], "[Deffica] Failed to set settings:");
    assert.ok(loggedWrite[0][1] instanceof Error);
    assert.equal(loggedWrite[0][1].message, "set rejected");

    harness.state.setMode = null;
    assert.equal(await harness.api.setSettings({ enableDarkMode: true }), true);
    assert.deepEqual(plain(harness.data[KEY]), { enableDarkMode: true });
});

test("ECORE-001: a change passes only the items that changed", () => {
    const harness = createHarness();
    const calls = [];
    harness.api.onSettingsChanged((...args) => calls.push(args));

    harness.emit({
        [KEY]: {
            oldValue: { hideSaturday: false, enableDarkMode: false },
            newValue: { hideSaturday: true, enableDarkMode: false },
        },
    });

    assert.equal(calls.length, 1);
    assert.deepEqual(plain(calls[0]), [{ hideSaturday: { oldValue: false, newValue: true } }, "local"]);
});

test("ECORE-001: other keys, other areas and unchanged items do not call back", () => {
    const harness = createHarness();
    const calls = [];
    harness.api.onSettingsChanged((...args) => calls.push(args));

    harness.emit({ "deffica:duet:settings": { oldValue: { a: 1 }, newValue: { a: 2 } } });
    harness.emit({ "deffica:eclass:ui:pinnedCourses": { oldValue: [], newValue: ["x"] } });
    harness.emit({ [KEY]: { oldValue: { hideSaturday: false }, newValue: { hideSaturday: true } } }, "session");
    harness.emit({ [KEY]: { oldValue: { hideSaturday: true }, newValue: { hideSaturday: true } } });
    harness.emit({ [KEY]: { oldValue: { unknown: 1 }, newValue: { unknown: 2 } } });

    assert.equal(calls.length, 0);
});

test("ECORE-001: a missing old value is passed as undefined", () => {
    const harness = createHarness();
    const calls = [];
    harness.api.onSettingsChanged((...args) => calls.push(args));

    harness.emit({ [KEY]: { newValue: { hideSaturday: true } } });

    assert.equal(calls.length, 1);
    assert.deepEqual(plain(calls[0]), [{ hideSaturday: { oldValue: undefined, newValue: true } }, "local"]);
});

test("ECORE-001: the unsubscribe function removes the listener", () => {
    const harness = createHarness();
    const calls = [];
    const unsubscribe = harness.api.onSettingsChanged((...args) => calls.push(args));

    assert.equal(harness.addCalls.length, 1);
    assert.equal(typeof unsubscribe, "function");

    unsubscribe();
    assert.equal(harness.removeCalls.length, 1);
    assert.equal(harness.removeCalls[0], harness.addCalls[0]);

    harness.emit({ [KEY]: { oldValue: {}, newValue: { hideSaturday: true } } });
    assert.equal(calls.length, 0);
});

test("ECORE-001: settings.js runs without window", () => {
    const context = {
        chrome: { storage: { local: {}, onChanged: { addListener() {}, removeListener() {} } } },
    };
    vm.createContext(context);

    assert.doesNotThrow(() => vm.runInContext(fs.readFileSync(SETTINGS_PATH, "utf8"), context));
    assert.equal(typeof context.DefficaEclass.settings.getSettings, "function");
});

function listFiles(directory, isTopLevel = true) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        if (isTopLevel && entry.name.startsWith("_")) return [];
        if (entry.name === "vendor" || entry.name === "icons") return [];
        const fullPath = path.join(directory, entry.name);
        return entry.isDirectory() ? listFiles(fullPath, false) : [fullPath];
    });
}

test("ECORE-001: extension/ has no storage.sync call and no betterEclass_ string", () => {
    const files = listFiles(EXTENSION_ROOT);
    assert.ok(files.length > 0);
    files.forEach((file) => {
        const text = fs.readFileSync(file, "utf8");
        const relative = path.relative(EXTENSION_ROOT, file);
        assert.doesNotMatch(text, /chrome\.storage\.sync/, `${relative} calls chrome.storage.sync`);
        assert.doesNotMatch(text, /betterEclass_/, `${relative} contains betterEclass_`);
    });
});
