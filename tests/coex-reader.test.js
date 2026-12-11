"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { COEX_KEY, WAIT_MS, normalizeCoex, readCoex } = require("../extension/base/coex-reader.js");

const UNKNOWN = { betterDuet: "unknown", betterEclass: "unknown" };
const FOUND = { betterDuet: "enabled", betterEclass: "absent" };

const tick = () => new Promise((resolve) => setImmediate(resolve));

const fakeTimers = () => {
    const pending = new Map();
    let now = 0;
    let nextId = 1;
    return {
        pending,
        setTimeout: (callback, ms) => {
            pending.set(nextId, { callback, at: now + ms });
            return nextId++;
        },
        clearTimeout: (id) => pending.delete(id),
        advance: (ms) => {
            now += ms;
            for (const [id, timer] of pending) {
                if (timer.at <= now) {
                    pending.delete(id);
                    timer.callback();
                }
            }
        },
    };
};

// chrome.storage: `write` stores a value and notifies the onChanged listeners.
const fakeStorage = (items = {}) => {
    const listeners = new Set();
    return {
        listeners,
        onChanged: {
            addListener: (listener) => listeners.add(listener),
            removeListener: (listener) => listeners.delete(listener),
        },
        area: { get: async (key) => (key in items ? { [key]: items[key] } : {}) },
        write: (value, areaName = "local", key = COEX_KEY) => {
            items[key] = value;
            listeners.forEach((listener) => listener({ [key]: { newValue: value } }, areaName));
        },
    };
};

// Starts a read and records its result, so a test can see that it is still pending.
const startRead = (storage, timers = fakeTimers()) => {
    const read = { storage, timers, result: undefined };
    read.promise = readCoex({
        area: storage.area,
        onChanged: storage.onChanged,
        setTimeout: timers.setTimeout,
        clearTimeout: timers.clearTimeout,
    });
    read.promise.then((value) => {
        read.result = value;
    });
    return read;
};

const assertCleanedUp = (read) => {
    assert.equal(read.storage.listeners.size, 0, "listener");
    assert.equal(read.timers.pending.size, 0, "timer");
};

test("COEX-001: the key and the wait are the specified ones", () => {
    assert.equal(COEX_KEY, "deffica:base:coex");
    assert.equal(WAIT_MS, 5000);
});

test("COEX-001: a stored value is returned at once", async () => {
    const read = startRead(fakeStorage({ [COEX_KEY]: FOUND }));
    await tick();

    assert.deepEqual(read.result, FOUND);
});

test("COEX-001: a value written 3 s later decides", async () => {
    const read = startRead(fakeStorage());
    await tick();
    read.timers.advance(3000);
    await tick();
    assert.equal(read.result, undefined);

    read.storage.write(FOUND);

    assert.deepEqual(await read.promise, FOUND);
});

test("COEX-001: a value written between subscribing and reading is not lost", async () => {
    const storage = fakeStorage();
    // The write lands after the read has taken its (empty) snapshot and before it resolves.
    storage.area.get = () => {
        storage.write(FOUND);
        return Promise.resolve({});
    };
    const read = startRead(storage);
    await tick();

    assert.deepEqual(read.result, FOUND);
    assertCleanedUp(read);
});

test("COEX-001: nothing within 5 s means unknown for both", async () => {
    const read = startRead(fakeStorage());
    await tick();
    read.timers.advance(4999);
    await tick();
    assert.equal(read.result, undefined);

    read.timers.advance(1);

    assert.deepEqual(await read.promise, UNKNOWN);
});

test("COEX-001: other keys, other areas and removals do not decide", async () => {
    const read = startRead(fakeStorage());
    await tick();
    read.storage.write(FOUND, "sync");
    read.storage.write(FOUND, "local", "deffica:duet:settings");
    read.storage.write(undefined);
    await tick();

    assert.equal(read.result, undefined);
});

test("COEX-001: a failing read means unknown", async () => {
    const rejecting = fakeStorage();
    rejecting.area.get = () => Promise.reject(new Error("storage"));
    const throwing = fakeStorage();
    throwing.area.get = () => {
        throw new Error("context invalidated");
    };

    for (const storage of [rejecting, throwing]) {
        const read = startRead(storage);
        await tick();

        assert.deepEqual(read.result, UNKNOWN);
        assertCleanedUp(read);
    }
    // No chrome object at all, as the defaults see it here.
    assert.deepEqual(await readCoex(), UNKNOWN);
});

test("COEX-001: invalid values read as unknown", async () => {
    for (const value of ["x", null, undefined, 1, []]) {
        assert.deepEqual(normalizeCoex(value), UNKNOWN, String(value));
    }
    assert.deepEqual(normalizeCoex({ betterDuet: true }), UNKNOWN);
    assert.deepEqual(normalizeCoex({ betterDuet: "on", betterEclass: "enabled" }), {
        betterDuet: "unknown",
        betterEclass: "enabled",
    });
    assert.deepEqual(normalizeCoex({ betterDuet: "absent", extra: 1 }), {
        betterDuet: "absent",
        betterEclass: "unknown",
    });

    // A stored but invalid value is not waited on.
    const read = startRead(fakeStorage({ [COEX_KEY]: null }));
    await tick();
    assert.deepEqual(read.result, UNKNOWN);
});

test("COEX-001: the reader removes its listener and timer", async () => {
    const stored = startRead(fakeStorage({ [COEX_KEY]: FOUND }));
    await stored.promise;
    assertCleanedUp(stored);

    const written = startRead(fakeStorage());
    assert.equal(written.storage.listeners.size, 1);
    assert.equal(written.timers.pending.size, 1);
    written.storage.write(FOUND);
    await written.promise;
    assertCleanedUp(written);

    const timedOut = startRead(fakeStorage());
    await tick();
    timedOut.timers.advance(WAIT_MS);
    await timedOut.promise;
    assertCleanedUp(timedOut);
});

test("COEX-001: the reader uses chrome.storage and the global timers by default", async (context) => {
    const storage = fakeStorage();
    globalThis.chrome = { storage: { local: storage.area, onChanged: storage.onChanged } };
    context.after(() => delete globalThis.chrome);
    context.mock.timers.enable({ apis: ["setTimeout"] });

    const promise = readCoex();
    assert.equal(storage.listeners.size, 1);
    await tick();
    context.mock.timers.tick(WAIT_MS);

    assert.deepEqual(await promise, UNKNOWN);
    assert.equal(storage.listeners.size, 0);
});
