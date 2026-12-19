const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

function loadAutoplayHelpers() {
    const source = fs.readFileSync("extension/eclass/textbook-video-autoplay.js", "utf8");
    const exposedSource = source.replace(
        /\n\s*if \(!settingsAPI\) return;/,
        "\n    window.__videoAutoplayTest = { findNextPageNumber, decideEndedAction, applyStartMute, setMutedByScript, consumeScriptMute };\n    if (!settingsAPI) return;",
    );
    const context = {
        DefficaCoexReader: { readCoex: async () => ({ betterDuet: "absent", betterEclass: "absent" }) },
        Number,
        console,
        window: null,
    };
    context.window = context;
    context.location = {
        pathname: "/webclass/other.php",
        origin: "https://eclass.doshisha.ac.jp",
    };
    vm.createContext(context);
    vm.runInContext(exposedSource, context);
    return context.window.__videoAutoplayTest;
}

test("VIDEO-005: finds the next section number in numeric order", () => {
    const { findNextPageNumber } = loadAutoplayHelpers();

    assert.equal(findNextPageNumber("1", ["1", "2", "3"]), 2);
    assert.equal(findNextPageNumber("2", ["10", "3", "2", "1"]), 3);
    assert.equal(findNextPageNumber("3", ["1", "2", "3"]), null);
    assert.equal(findNextPageNumber(null, ["1", "2"]), null);
});

test("VIDEO-005: does nothing after a video ends while auto-advance is disabled", () => {
    const { decideEndedAction } = loadAutoplayHelpers();
    const result = decideEndedAction({ enabled: false, index: 0, count: 1, nextPage: 2 });

    assert.equal(result.action, "none");
});

test("VIDEO-005: plays the next video on the same page before moving on", () => {
    const { decideEndedAction } = loadAutoplayHelpers();
    const result = decideEndedAction({ enabled: true, index: 0, count: 2, nextPage: 2 });

    assert.equal(result.action, "playIndex");
    assert.equal(result.index, 1);
});

test("VIDEO-005: moves to the next section after the last video on the page", () => {
    const { decideEndedAction } = loadAutoplayHelpers();
    const result = decideEndedAction({ enabled: true, index: 1, count: 2, nextPage: 3 });

    assert.equal(result.action, "goPage");
    assert.equal(result.page, 3);
});

test("VIDEO-005: stops after the last video of the last section", () => {
    const { decideEndedAction } = loadAutoplayHelpers();
    const result = decideEndedAction({ enabled: true, index: 0, count: 1, nextPage: null });

    assert.equal(result.action, "none");
});

test("VIDEO-006: sets a video's starting mute state only once", () => {
    const { applyStartMute } = loadAutoplayHelpers();
    const video = { muted: false, dataset: {} };

    assert.equal(applyStartMute(video, true), true);
    assert.equal(video.muted, true);

    video.muted = false;
    assert.equal(applyStartMute(video, true), false);
    assert.equal(video.muted, false);
});

test("VIDEO-006: tells script mute changes apart from the user's", () => {
    const { setMutedByScript, consumeScriptMute } = loadAutoplayHelpers();
    const video = { muted: false, dataset: {} };

    setMutedByScript(video, false);
    assert.equal(consumeScriptMute(video), false);

    setMutedByScript(video, true);
    assert.equal(video.muted, true);
    assert.equal(consumeScriptMute(video), true);
    assert.equal(consumeScriptMute(video), false);
});
