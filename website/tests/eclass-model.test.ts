import assert from "node:assert/strict";
import { test } from "node:test";
import {
    COURSES,
    DEADLINES,
    INITIAL_PINS,
    SECTIONS,
    TIMETABLE,
    courseName,
    togglePin,
    visibleDays,
    visiblePeriods,
} from "../src/demo/eclass-model.ts";

test("a pin is added at the end and removed by a second press", () => {
    const added = togglePin(["english"], "history");
    assert.deepEqual(added, ["english", "history"]);
    assert.deepEqual(togglePin(added, "english"), ["history"]);
    assert.deepEqual(togglePin(["history"], "history"), []);
});

test("Saturday and periods 6 and 7 can be hidden", () => {
    assert.equal(visibleDays(false).at(-1), "土");
    assert.equal(visibleDays(true).at(-1), "金");
    assert.deepEqual(visiblePeriods(false), [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(visiblePeriods(true), [1, 2, 3, 4, 5]);
});

test("every reference points at a course that exists", () => {
    const ids = [...DEADLINES.map((d) => d.courseId), ...INITIAL_PINS, ...TIMETABLE.map((s) => s.courseId)];
    for (const id of ids) assert.ok(courseName(id), id);
    assert.equal(new Set(COURSES.map((c) => c.id)).size, COURSES.length);
});

test("the demo shows no calendar dates", () => {
    const text = JSON.stringify({ COURSES, DEADLINES, SECTIONS });
    assert.doesNotMatch(text, /\d{1,2}\/\d{1,2}|\d{4}年|\d{1,2}月/);
});

test("material ids are unique, so the table of contents can jump to them", () => {
    const ids = SECTIONS.flatMap((section) => section.materials.map((material) => material.id));
    assert.equal(new Set(ids).size, ids.length);
});
