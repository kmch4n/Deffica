const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

function createHarness({ chromeState = {}, legacyState = {} } = {}) {
    const stored = { ...chromeState };
    const legacy = { ...legacyState };
    const calls = { get: [], set: [], remove: [], localStorage: [] };
    const context = {
        chrome: {
            storage: {
                local: {
                    async get(key) {
                        calls.get.push(key);
                        return Object.prototype.hasOwnProperty.call(stored, key) ? { [key]: stored[key] } : {};
                    },
                    async set(values) {
                        calls.set.push(Object.keys(values));
                        Object.assign(stored, values);
                    },
                    async remove(key) {
                        calls.remove.push(key);
                    },
                },
            },
        },
        localStorage: {
            getItem(key) {
                calls.localStorage.push(["getItem", key]);
                return Object.prototype.hasOwnProperty.call(legacy, key) ? legacy[key] : null;
            },
            setItem(key) {
                calls.localStorage.push(["setItem", key]);
            },
            removeItem(key) {
                calls.localStorage.push(["removeItem", key]);
            },
        },
    };
    context.window = context;
    vm.createContext(context);
    vm.runInContext(fs.readFileSync("extension/eclass/utils/ui-state.js", "utf8"), context);
    return { api: context.DefficaEclass.uiState, calls, legacy, stored };
}

test("TOP-005: getState returns the default and writes nothing when the key is missing", async () => {
    const harness = createHarness();
    const fallback = [];

    const result = await harness.api.getState("pinnedCourses", fallback);

    assert.equal(result, fallback);
    assert.deepEqual(harness.calls.set, []);
    assert.deepEqual(harness.stored, {});
});

test("TOP-005: setState writes under deffica:eclass:ui:", async () => {
    const harness = createHarness();

    await harness.api.setState("pinnedCourses", [{ name: "Course A" }]);

    assert.deepEqual(Object.keys(harness.stored), ["deffica:eclass:ui:pinnedCourses"]);
    assert.equal(harness.stored["deffica:eclass:ui:pinnedCourses"][0].name, "Course A");
    assert.equal((await harness.api.getState("pinnedCourses", []))[0].name, "Course A");
});

test("BASE-002: page localStorage and betterEclass_ui_ keys are never read or removed", async () => {
    const chromeState = { betterEclass_ui_pinnedCourses: [{ name: "Old" }] };
    const legacyState = { betterEclassPinnedCourses: JSON.stringify([{ name: "Older" }]) };
    const harness = createHarness({ chromeState, legacyState });

    const result = await harness.api.getState("pinnedCourses", "none");
    await harness.api.setState("pinnedCourses", []);

    assert.equal(result, "none");
    assert.deepEqual(harness.calls.get, ["deffica:eclass:ui:pinnedCourses"]);
    assert.deepEqual(harness.calls.set, [["deffica:eclass:ui:pinnedCourses"]]);
    assert.deepEqual(harness.calls.remove, []);
    assert.deepEqual(harness.calls.localStorage, []);
    assert.equal(harness.stored.betterEclass_ui_pinnedCourses, chromeState.betterEclass_ui_pinnedCourses);
    assert.deepEqual(harness.legacy, legacyState);
});
