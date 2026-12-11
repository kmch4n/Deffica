"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const extensionDir = path.join(__dirname, "..", "extension");

// A chrome.events.Event that records its listeners.
const fakeEvent = () => {
    const listeners = [];
    return { listeners, addListener: (listener) => listeners.push(listener) };
};

const fakeChrome = () => ({
    runtime: { onMessage: fakeEvent() },
});

// One context for all scripts, as in a real Service Worker: a top-level name declared twice throws.
const createServiceWorkerContext = (fake) => {
    const context = vm.createContext({ chrome: fake });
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

test("BASE-001: the loader rejects a duplicate top-level name and a wrong path", () => {
    const context = createServiceWorkerContext(fakeChrome());

    assert.throws(() => context.importScripts("base/router.js", "base/router.js"), /already been declared/);
    assert.throws(() => context.importScripts("base/missing.js"), /ENOENT/);
});
