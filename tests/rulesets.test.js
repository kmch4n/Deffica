"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");

// rulesets.js takes its names from the globals of these two, so they load first.
const core = require("../extension/duet/core.js");
const { COEX_KEY } = require("../extension/base/coex-reader.js");
const { ECLASS_RULESET_ID, planRulesets, createRulesetSync, listen } = require("../extension/base/rulesets.js");

const extensionDir = path.join(__dirname, "..", "extension");

const GUARD = "duet_guard";
const ECLASS = "eclass_headers";
const SETTINGS_KEY = "deffica:duet:settings";

const settle = () => new Promise((resolve) => setImmediate(resolve));

const deferred = () => {
    let resolve;
    const promise = new Promise((done) => {
        resolve = done;
    });
    return { promise, resolve };
};

const fakeEvent = () => {
    const listeners = [];
    return {
        listeners,
        addListener: (listener) => listeners.push(listener),
        fire: (...args) => listeners.forEach((listener) => listener(...args)),
    };
};

const coex = (betterDuet, betterEclass = "absent") => ({ betterDuet, betterEclass });

// A wired sync over fake chrome parts. `set` fires onChanged for the values it changes, as chrome.storage does.
const setUp = ({ settings, coexValue = coex("absent"), ready = Promise.resolve() } = {}) => {
    const items = { [COEX_KEY]: coexValue };
    if (settings !== undefined) {
        items[SETTINGS_KEY] = settings;
    }
    const onChanged = fakeEvent();
    const area = {
        items,
        get: async (key) => (key in items ? { [key]: items[key] } : {}),
        set: async (values) => {
            const changed = Object.entries(values).filter(
                ([key, newValue]) => !isDeepStrictEqual(items[key], newValue),
            );
            Object.assign(items, values);
            if (changed.length > 0) {
                const changes = Object.fromEntries(changed.map(([key, newValue]) => [key, { newValue }]));
                onChanged.fire(changes, "local");
            }
        },
    };
    const dnr = {
        calls: [],
        updateEnabledRulesets: async (options) => {
            dnr.calls.push(options);
        },
    };
    const runtime = { onInstalled: fakeEvent(), onStartup: fakeEvent() };
    const { sync } = createRulesetSync({ dnr, area, ready, readSettings: core.readSettings });
    listen({ runtime, onChanged }, sync);
    return { area, dnr, runtime, onChanged, sync };
};

// Whether a call enables the ruleset. Every call decides both rulesets, each in exactly one list.
const enables = (call, id) => {
    const on = call.enableRulesetIds.includes(id);
    assert.notEqual(on, call.disableRulesetIds.includes(id), id);
    return on;
};

// The three moments of SET-007. `settings` is what the settings change writes.
const TRIGGERS = {
    onInstalled: ({ runtime }) => runtime.onInstalled.fire({ reason: "update" }),
    onStartup: ({ runtime }) => runtime.onStartup.fire(),
    "settings change": ({ area }, settings) => area.set({ [SETTINGS_KEY]: settings }),
};

test("BASE-006: the plan decides both rulesets from protection and the detection result", () => {
    assert.equal(ECLASS_RULESET_ID, ECLASS);
    for (const protection of [true, false]) {
        for (const betterDuet of ["enabled", "absent", "unknown"]) {
            for (const betterEclass of ["enabled", "absent", "unknown"]) {
                const plan = planRulesets({ protection }, { betterDuet, betterEclass });
                const label = `${protection} ${betterDuet} ${betterEclass}`;

                assert.equal(enables(plan, GUARD), protection && betterDuet === "absent", label);
                assert.equal(enables(plan, ECLASS), betterEclass !== "enabled", label);
                assert.equal(plan.enableRulesetIds.length + plan.disableRulesetIds.length, 2, label);
            }
        }
    }
});

test("SET-007: protection decides duet_guard at startup and on change", async () => {
    for (const protection of [true, false]) {
        for (const [name, trigger] of Object.entries(TRIGGERS)) {
            const label = `${name}, protection ${protection}`;
            const startsAs = name === "settings change" ? !protection : protection;
            const wired = setUp({ settings: { protection: startsAs } });

            trigger(wired, { protection });
            await settle();

            assert.equal(wired.dnr.calls.length, 1, label);
            assert.equal(enables(wired.dnr.calls[0], GUARD), protection, label);
            assert.equal(enables(wired.dnr.calls[0], ECLASS), true, label);
        }
    }
});

test("SET-007: BetterDuet enabled or unknown never enables duet_guard", async () => {
    for (const betterDuet of ["enabled", "unknown"]) {
        for (const [name, trigger] of Object.entries(TRIGGERS)) {
            const label = `${name}, ${betterDuet}`;
            const settings = { protection: true, back: false, links: true };
            // A settings change has to change the value: an unchanged one need not fire onChanged.
            const startsAs = name === "settings change" ? { ...settings, protection: false } : settings;
            const wired = setUp({ settings: { ...startsAs }, coexValue: coex(betterDuet) });

            trigger(wired, { ...settings });
            await settle();

            assert.equal(wired.dnr.calls.length, 1, label);
            assert.equal(enables(wired.dnr.calls[0], GUARD), false, label);
            assert.deepEqual(wired.area.items[SETTINGS_KEY], settings, label);
        }
    }
});

test("SET-007: an e-class settings change does nothing", async () => {
    const { area, dnr, onChanged } = setUp();

    await area.set({ "deffica:eclass:settings": { darkMode: true } });
    await area.set({ "deffica:duet:other": 1 });
    // Only chrome.storage.local holds the keys that matter.
    onChanged.fire({ [SETTINGS_KEY]: { newValue: { protection: false } } }, "session");
    onChanged.fire({ [COEX_KEY]: { newValue: coex("absent") } }, "sync");
    await settle();
    assert.equal(dnr.calls.length, 0);

    // The listener is wired: a DUET change does reach it.
    await area.set({ [SETTINGS_KEY]: { protection: false } });
    await settle();
    assert.equal(dnr.calls.length, 1);
});

test("BASE-006: duet_guard follows protection once BetterDuet is absent again", async () => {
    for (const protection of [true, false]) {
        const { area, dnr, sync } = setUp({ settings: { protection }, coexValue: coex("enabled") });

        await sync();
        assert.equal(enables(dnr.calls[0], GUARD), false);

        await area.set({ [COEX_KEY]: coex("absent") });
        await settle();
        assert.equal(dnr.calls.length, 2);
        assert.equal(enables(dnr.calls[1], GUARD), protection, `protection ${protection}`);
    }
});

test("BASE-006: BetterE-class decides eclass_headers", async () => {
    const { area, dnr } = setUp();
    const steps = [
        ["enabled", false],
        ["absent", true],
        ["enabled", false],
        ["unknown", true],
    ];

    for (const [betterEclass, expected] of steps) {
        await area.set({ [COEX_KEY]: coex("absent", betterEclass) });
        await settle();

        assert.equal(enables(dnr.calls.at(-1), ECLASS), expected, betterEclass);
        assert.equal(enables(dnr.calls.at(-1), GUARD), true, betterEclass);
    }
    assert.equal(dnr.calls.length, steps.length);
});

test("SET-007: sync waits for this start's detection", async () => {
    const detection = deferred();
    const { area, dnr, sync } = setUp({ ready: detection.promise });

    const done = sync();
    await settle();
    assert.equal(dnr.calls.length, 0);

    // What the detection stores while the sync waits is what the sync has to use.
    area.items[COEX_KEY] = coex("enabled");
    detection.resolve();
    await done;

    assert.equal(dnr.calls.length, 1);
    assert.equal(enables(dnr.calls[0], GUARD), false);
});

test("SET-007: each run reads the latest values", async () => {
    const { area, dnr, sync } = setUp({ settings: { protection: true } });
    // The first run's read of the detection result answers late, with the values of the time it was asked.
    const slow = deferred();
    const read = area.get;
    let held = false;
    area.get = async (key) => {
        const result = await read(key);
        if (key === COEX_KEY && !held) {
            held = true;
            await slow.promise;
        }
        return result;
    };

    const first = sync();
    await settle();
    await area.set({ [SETTINGS_KEY]: { protection: false } });
    await area.set({ [COEX_KEY]: coex("absent", "enabled") });
    await settle();
    // One run at a time.
    assert.equal(dnr.calls.length, 0);

    slow.resolve();
    await first;
    await settle();

    assert.equal(dnr.calls.length, 3);
    assert.equal(enables(dnr.calls.at(-1), GUARD), false);
    assert.equal(enables(dnr.calls.at(-1), ECLASS), false);
});

test("SET-007: a rejected update does not stop later syncs", async () => {
    const failures = {
        rejects: () => Promise.reject(new Error("dnr")),
        throws: () => {
            throw new Error("dnr");
        },
    };

    for (const [how, fail] of Object.entries(failures)) {
        const { area, dnr, sync } = setUp({ settings: { protection: true } });
        const update = dnr.updateEnabledRulesets;
        dnr.updateEnabledRulesets = fail;

        await assert.doesNotReject(sync(), how);

        dnr.updateEnabledRulesets = update;
        await area.set({ [SETTINGS_KEY]: { protection: false } });
        await settle();

        assert.equal(dnr.calls.length, 1, how);
        assert.equal(enables(dnr.calls[0], GUARD), false, how);
    }
});

test("COEX-001: a failed or missing read of the detection result counts as unknown", async () => {
    const failures = {
        rejects: () => Promise.reject(new Error("storage")),
        throws: () => {
            throw new Error("storage");
        },
        "has no value": async () => ({}),
    };

    for (const [how, fail] of Object.entries(failures)) {
        const { area, dnr, sync } = setUp({ settings: { protection: true } });
        const read = area.get;
        area.get = (key) => (key === COEX_KEY ? fail() : read(key));

        await assert.doesNotReject(sync(), how);

        assert.equal(dnr.calls.length, 1, how);
        assert.equal(enables(dnr.calls[0], GUARD), false, how);
        assert.equal(enables(dnr.calls[0], ECLASS), true, how);
    }
});

test("BASE-004: no per-rule, dynamic or session rule calls", () => {
    const files = fs
        .readdirSync(extensionDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
        .map((entry) => path.relative(extensionDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
        .filter((file) => !file.startsWith("vendor/"));
    const read = (file) => fs.readFileSync(path.join(extensionDir, file), "utf8");

    for (const file of files) {
        assert.doesNotMatch(read(file), /update(Static|Dynamic|Session)Rules/, file);
    }
    // Rulesets are switched in one place only, which the Service Worker owns.
    assert.deepEqual(
        files.filter((file) => read(file).includes("updateEnabledRulesets")),
        ["base/rulesets.js"],
    );
});
