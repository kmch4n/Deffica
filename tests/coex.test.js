"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// coex.js takes COEX_KEY from the reader's global, so the reader loads first.
const { COEX_KEY } = require("../extension/base/coex-reader.js");
const { classify, createDetector } = require("../extension/base/coex.js");

const extensionDir = path.join(__dirname, "..", "extension");

const tick = () => new Promise((resolve) => setImmediate(resolve));

const betterDuet = (extra = {}) => ({ id: "one", name: "BetterDuet", enabled: true, ...extra });
const betterEclass = (extra = {}) => ({ id: "two", name: "BetterE-class", enabled: true, ...extra });

const fakeEvent = () => {
    const listeners = [];
    return { listeners, addListener: (listener) => listeners.push(listener) };
};

// `getAll` answers with `list()`, so a test can change the list or make the call fail.
const fakeManagement = (list) => {
    const management = {
        calls: 0,
        getAll: () => {
            management.calls += 1;
            return list();
        },
        onEnabled: fakeEvent(),
        onDisabled: fakeEvent(),
        onInstalled: fakeEvent(),
        onUninstalled: fakeEvent(),
    };
    return management;
};

const fakeArea = (items = {}) => {
    const area = {
        items,
        writes: [],
        get: async (key) => (key in items ? { [key]: items[key] } : {}),
        set: async (values) => {
            area.writes.push(values);
            Object.assign(items, values);
        },
    };
    return area;
};

const detectorFor = (extensions, area = fakeArea()) => {
    const state = { extensions };
    const management = fakeManagement(async () => state.extensions);
    return { state, management, area, detector: createDetector({ management, area }) };
};

const detectOnce = async (extensions) => {
    const { area, detector } = detectorFor(extensions);
    await detector.detect();
    return area.items[COEX_KEY];
};

test("COEX-001: an enabled BetterDuet is detected by name", async () => {
    assert.deepEqual(await detectOnce([betterDuet()]), { betterDuet: "enabled", betterEclass: "absent" });
});

test("COEX-001: BetterE-class is detected the same way", async () => {
    assert.deepEqual(await detectOnce([betterEclass()]), { betterDuet: "absent", betterEclass: "enabled" });
});

test("COEX-001: disabled, re-cased or suffixed names are absent", () => {
    const state = classify([
        betterDuet({ enabled: false }),
        betterDuet({ name: "betterduet" }),
        betterDuet({ name: "BetterDuet (fork)" }),
    ]);

    assert.equal(state.betterDuet, "absent");
});

test("COEX-001: one enabled entry among duplicates wins", () => {
    assert.equal(classify([betterDuet({ enabled: false }), betterDuet()]).betterDuet, "enabled");
    assert.equal(classify([betterDuet(), betterDuet({ enabled: false })]).betterDuet, "enabled");
});

test("COEX-001: the id does not matter", () => {
    const lists = ["first", "second"].map((id) => [betterDuet({ id }), betterEclass({ id, enabled: false })]);

    assert.deepEqual(classify(lists[0]), classify(lists[1]));
});

test("COEX-001: a failing getAll stores unknown for both", async () => {
    const failures = {
        rejects: () => Promise.reject(new Error("denied")),
        throws: () => {
            throw new Error("denied");
        },
    };

    for (const [how, getAll] of Object.entries(failures)) {
        const area = fakeArea();
        await createDetector({ management: fakeManagement(getAll), area }).detect();

        assert.deepEqual(area.items[COEX_KEY], { betterDuet: "unknown", betterEclass: "unknown" }, how);
    }
});

test("COEX-001: every management event re-reads the list", async () => {
    const { state, management, area, detector } = detectorFor([]);
    const events = ["onEnabled", "onDisabled", "onInstalled", "onUninstalled"];

    const started = detector.start();
    // Registered synchronously, so no event of this Service Worker start is missed.
    for (const name of events) {
        assert.equal(management[name].listeners.length, 1, name);
    }
    await started;
    assert.equal(management.calls, 1);

    for (const [index, name] of events.entries()) {
        const enabled = index % 2 === 0;
        state.extensions = [betterDuet({ enabled })];
        // onUninstalled delivers only the id.
        management[name].listeners[0](name === "onUninstalled" ? "one" : state.extensions[0]);
        await tick();

        assert.equal(management.calls, index + 2, name);
        assert.equal(area.items[COEX_KEY].betterDuet, enabled ? "enabled" : "absent", name);
    }
});

test("COEX-001: only a changed result is written", async () => {
    const { state, area, detector } = detectorFor([betterDuet()]);

    await detector.detect();
    await detector.detect();
    assert.equal(area.writes.length, 1);

    state.extensions = [betterEclass()];
    await detector.detect();
    assert.equal(area.writes.length, 2);
    assert.deepEqual(area.writes[1], { [COEX_KEY]: { betterDuet: "absent", betterEclass: "enabled" } });
});

test("COEX-001: the newest list wins when reads overlap", async () => {
    let resolveOldList;
    const oldList = new Promise((resolve) => {
        resolveOldList = resolve;
    });
    const lists = [oldList, Promise.resolve([betterDuet()])];
    const management = fakeManagement(() => lists.shift());
    const area = fakeArea();
    const detector = createDetector({ management, area });

    const first = detector.detect();
    const second = detector.detect();
    await tick();
    resolveOldList([]);
    await Promise.all([first, second]);

    assert.equal(area.items[COEX_KEY].betterDuet, "enabled");
});

test("COEX-001: a stored value of another shape is replaced", async () => {
    const area = fakeArea({ [COEX_KEY]: "unknown" });
    await createDetector({ management: fakeManagement(() => Promise.reject(new Error("denied"))), area }).detect();

    assert.deepEqual(area.items[COEX_KEY], { betterDuet: "unknown", betterEclass: "unknown" });
});

test("COEX-001: a failing read of the stored value does not stop the write", async () => {
    const area = fakeArea();
    area.get = () => Promise.reject(new Error("storage"));
    const { detector } = detectorFor([betterDuet()], area);

    await detector.detect();

    assert.equal(area.items[COEX_KEY].betterDuet, "enabled");
});

test("COEX-001: a failing write does not reject, and the next detection writes again", async () => {
    const area = fakeArea();
    const write = area.set;
    area.set = () => Promise.reject(new Error("quota"));
    const { detector } = detectorFor([betterDuet()], area);

    await detector.detect();
    assert.equal(area.items[COEX_KEY], undefined);

    area.set = write;
    await detector.detect();
    assert.equal(area.items[COEX_KEY].betterDuet, "enabled");
});

test("COEX-001: chrome.management stays in the Service Worker, and no extension ID is written", () => {
    const read = (file) => fs.readFileSync(path.join(extensionDir, file), "utf8");
    const files = fs
        .readdirSync(extensionDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.relative(extensionDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
        .filter((file) => !file.startsWith("vendor/"));

    const imported = [...read("background.js").matchAll(/importScripts\(([^)]*)\)/g)].flatMap((call) =>
        [...call[1].matchAll(/"([^"]+)"/g)].map((target) => target[1]),
    );
    const serviceWorkerFiles = ["background.js", ...imported];
    const callers = files.filter((file) => file.endsWith(".js") && /chrome\.management/.test(read(file)));
    // Not vacuous: the Service Worker does call it.
    assert.ok(callers.includes("background.js"));
    for (const file of callers) {
        assert.ok(serviceWorkerFiles.includes(file), file);
    }

    for (const file of files.filter((name) => !name.startsWith("icons/"))) {
        assert.doesNotMatch(read(file), /\b[a-p]{32}\b/, file);
    }

    const manifest = JSON.parse(read("manifest.json"));
    const contentScripts = (manifest.content_scripts ?? []).flatMap((entry) => entry.js ?? []);
    for (const file of ["base/coex-reader.js", ...contentScripts]) {
        assert.doesNotMatch(read(file), /chrome\.management/, file);
    }
});
