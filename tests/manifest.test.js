"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../extension/duet/core.js");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const extensionDir = path.join(__dirname, "..", "extension");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(extensionDir, file), "utf8"));
const manifest = readJson("manifest.json");
const contentScripts = manifest.content_scripts ?? [];
const rulesets = manifest.declarative_net_request.rule_resources;

const sorted = (list) => [...list].sort();
const ruleIds = (rulesetId) => {
    const resource = rulesets.find((r) => r.id === rulesetId);
    return sorted(readJson(resource.path).map((rule) => rule.id));
};

test("CORE-008: manifest_version is 3", () => {
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.name, "Deffica");
    assert.equal(manifest.version, "0.1.0");
});

test("BASE-005: permissions are exactly the five", () => {
    assert.deepEqual(
        sorted(manifest.permissions),
        sorted(["storage", "declarativeNetRequest", "downloads", "clipboardWrite", "management"]),
    );
});

test("BASE-005: host permissions are exactly the two services", () => {
    assert.deepEqual(
        sorted(manifest.host_permissions),
        sorted(["*://eclass.doshisha.ac.jp/*", "*://duet.doshisha.ac.jp/*"]),
    );
});

test("BASE-005, CORE-009: minimum Chrome is 111", () => {
    assert.equal(manifest.minimum_chrome_version, "111");
});

test("BASE-005: every content script match is on the two hosts", () => {
    for (const match of contentScripts.flatMap((cs) => cs.matches)) {
        assert.match(match, /^(\*|https?):\/\/(eclass|duet)\.doshisha\.ac\.jp\//);
    }
});

test("BASE-004: one enabled ruleset per service", () => {
    assert.deepEqual(sorted(rulesets.map((r) => r.id)), ["duet_guard", "eclass_headers"]);
    for (const resource of rulesets) {
        assert.equal(resource.enabled, true, resource.id);
    }
});

test("BASE-004: rule IDs are kept", () => {
    assert.deepEqual(ruleIds("duet_guard"), [1, 2, 3]);
    assert.deepEqual(ruleIds("eclass_headers"), [1, 2]);
});

test("BASE-005: every referenced file exists", () => {
    const { default_icon: actionIcon, default_popup: popup } = manifest.action;
    const referenced = [
        manifest.background.service_worker,
        ...Object.values(manifest.icons),
        ...Object.values(actionIcon),
        ...rulesets.map((r) => r.path),
        ...contentScripts.flatMap((cs) => [...(cs.js ?? []), ...(cs.css ?? [])]),
        ...(popup ? [popup] : []),
    ];
    for (const file of referenced) {
        assert.ok(fs.existsSync(path.join(extensionDir, file)), file);
    }
});

test("SET-007: the toggled ruleset is in the manifest", () => {
    assert.ok(rulesets.some((r) => r.id === core.GUARD_RULESET_ID));
});

const popupPath = manifest.action.default_popup;
const popupHtml = popupPath ? fs.readFileSync(path.join(extensionDir, popupPath), "utf8") : "";

test("UI-001, SET-001: the toolbar icon opens popup/popup.html, and every file it loads exists", () => {
    assert.equal(popupPath, "popup/popup.html");

    const popupDir = path.dirname(path.join(extensionDir, popupPath));
    for (const [, reference] of popupHtml.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
        const resolved = path.resolve(popupDir, reference);
        assert.ok(resolved.startsWith(extensionDir + path.sep), `${reference} stays inside extension/`);
        assert.ok(fs.existsSync(resolved), reference);
    }
    const scripts = [...popupHtml.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(scripts, ["../base/coex-reader.js", "../eclass/utils/settings.js", "../duet/core.js", "popup.js"]);
});

test("SET-001: the popup has one role=switch checkbox per DUET setting, each inside its label", () => {
    for (const key of Object.keys(core.DEFAULT_SETTINGS)) {
        const label = popupHtml.match(new RegExp(`<label class="setting-row" for="${key}">([\\s\\S]*?)</label>`));
        assert.ok(label, `label for ${key}`);
        const input = label[1].match(new RegExp(`<input\\b[^>]*\\bid="${key}"[^>]*>`));
        assert.ok(input, `input ${key} is inside its label`);
        assert.match(input[0], /type="checkbox"/, key);
        assert.match(input[0], /role="switch"/, key);
    }
});

const eclassRows = contentScripts.filter((cs) => cs.matches.some((match) => match.includes("eclass.doshisha.ac.jp")));

test("ECORE-001: the e-class settings row comes first and runs in every frame at document_start", () => {
    const first = contentScripts[0];
    assert.ok(first, "a first content script row");
    assert.deepEqual(first.matches, ["*://eclass.doshisha.ac.jp/*"]);
    assert.deepEqual(first.js, ["base/coex-reader.js", "eclass/utils/settings.js"]);
    assert.equal(first.run_at, "document_start");
    assert.equal(first.all_frames, true);
    assert.equal("css" in first, false);
    assert.equal("world" in first, false);
    assert.equal(eclassRows[0], first);
});

test("BASE-005: no content script runs on DUET yet", () => {
    for (const match of contentScripts.flatMap((cs) => cs.matches)) {
        assert.doesNotMatch(match, /duet\.doshisha\.ac\.jp/);
    }
});

test("COEX-001: the E1 scripts load in one content-script context and the reader waits for a later write", async () => {
    const tick = () => new Promise((resolve) => setImmediate(resolve));
    const FOUND = { betterDuet: "enabled", betterEclass: "absent" };
    const UNKNOWN = { betterDuet: "unknown", betterEclass: "unknown" };

    // A fresh context per run: the scripts, in manifest order, with a fake chrome and fake timers.
    const load = (items = {}) => {
        const pending = new Map();
        let now = 0;
        let nextId = 1;
        const listeners = new Set();
        const sandbox = {
            chrome: {
                storage: {
                    local: {
                        get: async (key) => (key in items ? { [key]: items[key] } : {}),
                        set: async () => {},
                    },
                    onChanged: {
                        addListener: (listener) => listeners.add(listener),
                        removeListener: (listener) => listeners.delete(listener),
                    },
                },
            },
            setTimeout: (callback, ms) => {
                pending.set(nextId, { callback, at: now + ms });
                return nextId++;
            },
            clearTimeout: (id) => pending.delete(id),
        };
        sandbox.window = sandbox;
        const context = vm.createContext(sandbox);
        for (const file of contentScripts[0].js) {
            vm.runInContext(fs.readFileSync(path.join(extensionDir, file), "utf8"), context, { filename: file });
        }
        return {
            context,
            advance: (ms) => {
                now += ms;
                for (const [id, timer] of pending) {
                    if (timer.at <= now) {
                        pending.delete(id);
                        timer.callback();
                    }
                }
            },
            write: (value) => {
                items["deffica:base:coex"] = value;
                listeners.forEach((listener) => listener({ "deffica:base:coex": { newValue: value } }, "local"));
            },
        };
    };
    const startRead = (loaded) => {
        const read = { result: undefined };
        read.promise = loaded.context.DefficaCoexReader.readCoex();
        read.promise.then((value) => {
            read.result = value;
        });
        return read;
    };

    const written = load();
    assert.equal(typeof written.context.DefficaCoexReader.readCoex, "function");
    assert.equal(typeof written.context.DefficaEclass.settings, "object");
    const late = startRead(written);
    await tick();
    written.advance(3000);
    await tick();
    assert.equal(late.result, undefined);
    written.write(FOUND);
    // Objects from the vm context have another Object prototype, so compare them as plain data.
    assert.deepEqual({ ...(await late.promise) }, FOUND);

    const silent = load();
    const none = startRead(silent);
    await tick();
    silent.advance(4999);
    await tick();
    assert.equal(none.result, undefined);
    silent.advance(1);
    assert.deepEqual({ ...(await none.promise) }, UNKNOWN);
});
