"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const extensionDir = path.join(__dirname, "..", "extension");
const readSource = (file) => fs.readFileSync(path.join(extensionDir, file), "utf8");
// Required lazily so that every test reports its own failure when the module is broken.
const loadRouter = () => require("../extension/base/router.js");

// A router with one DUET and one e-class handler; every call and response is recorded.
const setup = () => {
    const router = loadRouter().createRouter();
    const calls = { duet: [], eclass: [] };
    const responses = [];
    router.register("duet", ["duet:ping"], (message, sender, sendResponse) => {
        calls.duet.push({ message, sender });
        sendResponse("from duet");
    });
    router.register("eclass", ["eclass:downloadDirect"], (message, sender, sendResponse) => {
        calls.eclass.push({ message, sender });
        sendResponse("from eclass");
    });
    const dispatch = (message, sender = {}) => router.dispatch(message, sender, (response) => responses.push(response));
    return { router, calls, responses, dispatch };
};

test("BASE-001: an eclass: message reaches only the e-class handler", () => {
    const { calls, responses, dispatch } = setup();
    const message = { type: "eclass:downloadDirect" };
    const sender = { tab: { id: 1 } };

    dispatch(message, sender);

    assert.deepEqual(calls.eclass, [{ message, sender }]);
    assert.deepEqual(calls.duet, []);
    assert.deepEqual(responses, ["from eclass"]);
});

test("BASE-001: a registered duet: type reaches only the DUET handler", () => {
    const { calls, responses, dispatch } = setup();

    dispatch({ type: "duet:ping" });

    assert.equal(calls.duet.length, 1);
    assert.deepEqual(calls.eclass, []);
    assert.deepEqual(responses, ["from duet"]);
});

test("BASE-001: unknown messages get no reply", () => {
    const { calls, responses, dispatch } = setup();
    const unknown = [
        undefined,
        null,
        {},
        { type: 1 },
        { type: "downloadDirect" },
        { type: "other:ping" },
        { type: "eclass:unknown" },
        { type: "base:ping" },
        { type: "constructor" },
    ];

    for (const message of unknown) {
        assert.equal(dispatch(message), false, JSON.stringify(message));
    }
    assert.deepEqual(calls, { duet: [], eclass: [] });
    assert.deepEqual(responses, []);
});

test("BASE-001: only a handler returning true keeps the response channel open", () => {
    const router = loadRouter().createRouter();
    let result;
    router.register("base", ["base:ping"], () => result);

    for (const [returned, expected] of [
        [true, true],
        [false, false],
        [undefined, false],
        [Promise.resolve(true), false],
    ]) {
        result = returned;
        assert.equal(
            router.dispatch({ type: "base:ping" }, {}, () => {}),
            expected,
            String(returned),
        );
    }
});

test("BASE-001: register rejects a foreign prefix and a second registration", () => {
    const router = loadRouter().createRouter();
    const handler = () => {};

    assert.throws(() => router.register("testable", ["testable:ping"], handler), /unknown service/i);
    assert.throws(() => router.register("duet", ["eclass:ping"], handler), /duet:/);
    assert.throws(() => router.register("duet", ["duet:ping", "ping"], handler), /duet:/);
    router.register("duet", ["duet:ping"], handler);
    assert.throws(() => router.register("duet", ["duet:pong"], handler), /already registered/i);
});

test("BASE-001: only the router listens to runtime.onMessage", () => {
    const calls = [...readSource("background.js").matchAll(/importScripts\(([^)]*)\)/g)];
    const imported = calls.flatMap((call) => [...call[1].matchAll(/["']([^"']+)["']/g)].map((match) => match[1]));
    assert.ok(imported.includes("base/router.js"), "background.js imports base/router.js");

    // A port's own onMessage (the DUET keep-alive) is not the runtime message channel.
    const listens = (file) => (readSource(file).match(/(?<!port\.)onMessage\.addListener/g) ?? []).map(() => file);
    assert.deepEqual(["background.js", ...imported].flatMap(listens), ["base/router.js"]);

    const popupDir = path.join(extensionDir, "popup");
    const popupScripts = fs.existsSync(popupDir)
        ? fs.readdirSync(popupDir, { recursive: true }).filter((file) => file.endsWith(".js"))
        : [];
    assert.deepEqual(
        popupScripts.flatMap((file) => listens(path.join("popup", file))),
        [],
    );
});
