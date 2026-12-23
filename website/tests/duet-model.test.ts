import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import {
    NOTICES,
    createSession,
    dismiss,
    goBack,
    openCourse,
    openMenu,
    reload,
    reopen,
    restart,
    type DuetState,
} from "../src/demo/duet-model.ts";

const statuses = (state: DuetState) => state.tabs.map((tab) => tab.status);
const screens = (state: DuetState) => state.tabs.map((tab) => tab.screen);

test("tab 1 starts on the course list and tab 2 on the home screen", () => {
    assert.deepEqual(screens(createSession(true)), ["courses", "home"]);
});

test("off: a menu click in the stale tab breaks the session for both tabs", () => {
    let state = createSession(false);
    state = openMenu(state, 1, "news");
    assert.deepEqual(statuses(state), ["ok", "ok"]);
    state = openMenu(state, 0, "faq");
    assert.deepEqual(statuses(state), ["move-error", "ok"]);
    state = openMenu(state, 1, "faq");
    assert.deepEqual(statuses(state), ["move-error", "auth-error"]);
});

test("off: a course row in the stale tab breaks the session too", () => {
    let state = openMenu(createSession(false), 1, "news");
    state = openCourse(state, 0);
    assert.deepEqual(statuses(state), ["move-error", "ok"]);
    state = openMenu(state, 1, "faq");
    assert.deepEqual(statuses(state), ["move-error", "auth-error"]);
});

test("off: reload logs out, and the other tab fails on its next move", () => {
    let state = reload(createSession(false), 0);
    assert.deepEqual(statuses(state), ["auth-error", "ok"]);
    state = openMenu(state, 1, "news");
    assert.deepEqual(statuses(state), ["auth-error", "auth-error"]);
});

test("off: back only shows DUET's warning", () => {
    const before = openMenu(createSession(false), 0, "news");
    const state = goBack(before, 0);
    assert.equal(state.tabs[0].backAlert, true);
    assert.equal(state.tabs[0].screen, "news");
    assert.equal(state.tabs[0].status, "ok");
    assert.equal(dismiss(state, 0).tabs[0].backAlert, false);
});

test("on: menus work in either tab (DUET TAB-001)", () => {
    let state = createSession(true);
    state = openMenu(state, 1, "news");
    state = openMenu(state, 0, "faq");
    state = openMenu(state, 1, "courses");
    assert.deepEqual(statuses(state), ["ok", "ok"]);
    assert.deepEqual(screens(state), ["faq", "courses"]);
});

test("on: a course row in the stale tab is stopped, and reopening lets it go on (DUET TAB-002)", () => {
    let state = openMenu(createSession(true), 1, "news");
    const revision = state.server.revision;
    state = openCourse(state, 0);
    assert.equal(state.tabs[0].screen, "courses");
    assert.equal(state.tabs[0].notice, "TAB-1");
    assert.equal(state.server.revision, revision, "nothing is sent");
    state = reopen(state, 0);
    assert.equal(state.tabs[0].notice, null);
    state = openCourse(state, 0);
    assert.equal(state.tabs[0].screen, "course");
    assert.deepEqual(statuses(state), ["ok", "ok"]);
});

test("on: reload reopens the same screen (DUET GUARD-002)", () => {
    let state = openMenu(createSession(true), 0, "news");
    state = reload(state, 0);
    assert.equal(state.tabs[0].screen, "news");
    assert.equal(state.tabs[0].status, "ok");
    assert.equal(state.tabs[0].notice, null);
    assert.equal(openMenu(state, 1, "faq").tabs[1].status, "ok");
});

test("on: reload on a detail screen returns to the list and says why (DUET GUARD-002)", () => {
    let state = openMenu(createSession(true), 0, "courses");
    state = reload(openCourse(state, 0), 0);
    assert.equal(state.tabs[0].screen, "courses");
    assert.equal(state.tabs[0].notice, "GUARD-1");
});

test("on: back walks through the history and stops at the start (DUET BACK-002, BACK-003)", () => {
    let state = openMenu(openMenu(createSession(true), 1, "news"), 1, "faq");
    state = goBack(state, 1);
    assert.equal(state.tabs[1].screen, "news");
    state = goBack(state, 1);
    assert.equal(state.tabs[1].screen, "home");
    assert.equal(state.tabs[1].notice, null);
    state = goBack(state, 1);
    assert.equal(state.tabs[1].screen, "home");
    assert.equal(state.tabs[1].notice, "BACK-1");
});

test("on: back from a course opens the course list, then the screen before it", () => {
    let state = openCourse(openMenu(openMenu(createSession(true), 0, "news"), 0, "courses"), 0);
    state = goBack(state, 0);
    assert.equal(state.tabs[0].screen, "courses");
    state = goBack(state, 0);
    assert.equal(state.tabs[0].screen, "news");
});

test("on: back after reload from a course skips the list it already shows", () => {
    let state = openCourse(openMenu(openMenu(createSession(true), 0, "news"), 0, "courses"), 0);
    state = goBack(reload(state, 0), 0);
    assert.equal(state.tabs[0].screen, "news");
});

test("on: back in the stale tab keeps every tab working", () => {
    let state = openMenu(createSession(true), 0, "news");
    state = goBack(openMenu(state, 1, "faq"), 0);
    assert.deepEqual(statuses(state), ["ok", "ok"]);
    assert.equal(state.tabs[0].screen, "courses");
});

test("an error screen only leaves by starting over", () => {
    const broken = reload(createSession(false), 0);
    assert.equal(openMenu(broken, 0, "news"), broken);
    assert.equal(openCourse(broken, 0), broken);
    assert.equal(reload(broken, 0), broken);
    assert.equal(goBack(broken, 0), broken);
    const fresh = restart(broken);
    assert.deepEqual(statuses(fresh), ["ok", "ok"]);
    assert.equal(fresh.deffica, false);
});

test("the guided steps are marked as they happen, and survive starting over", () => {
    let state = createSession(false);
    state = openMenu(state, 0, "news");
    assert.deepEqual(state.done, [], "moving in tab 1 first is not a step");
    state = restart(state);
    state = openMenu(state, 1, "news");
    assert.deepEqual(state.done, ["move-tab-2"]);
    state = openMenu(state, 0, "faq");
    assert.deepEqual(state.done, ["move-tab-2", "return-tab-1"]);
    state = goBack(reload(restart(state), 0), 1);
    assert.deepEqual(state.done, ["move-tab-2", "return-tab-1", "reload", "back"]);
});

test("notice texts match the extension", () => {
    const require = createRequire(import.meta.url);
    require("../../extension/duet/core.js");
    const core = (globalThis as { DefficaDuetCore?: { NOTICES: Record<string, unknown> } }).DefficaDuetCore;
    assert.ok(core);
    for (const [id, notice] of Object.entries(NOTICES)) {
        const source = core.NOTICES[id] as { kind: string; text: string; button: { label: string } | null };
        assert.equal(notice.text, source.text);
        assert.equal(notice.kind, source.kind);
        assert.equal(notice.button, source.button?.label ?? null);
    }
});
