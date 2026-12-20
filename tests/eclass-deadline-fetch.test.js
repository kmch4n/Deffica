const assert = require("node:assert/strict");
const test = require("node:test");
const { createPage, load } = require("./eclass-dom");

const SETTINGS_KEY = "deffica:eclass:settings";
const FILES = [
    "base/coex-reader.js",
    "eclass/utils/settings.js",
    "eclass/utils/icons.js",
    "eclass/utils/duet-guard.js",
    "eclass/utils/deadline-api.js",
    "eclass/deadline-list.js",
];
const API = "https://eclass.doshisha.ac.jp/webclass/ip_mods.php/plugin/score_summary_table/contents?group_id=";

const courseLink = (id, name) =>
    `<a href="https://eclass.doshisha.ac.jp/webclass/course.php/${id}/login?acs_=x">» ${name}-ab(2026-春学期)</a>`;
const NOTICE = '<span class="course-contents-info">締切が近い課題があります。</span>';
// Course 101 has a notice in the schedule table and another in the other courses list.
const NOTICES =
    `<table><tbody><tr><td>${courseLink(101, "〇〇演習")}${NOTICE}</td>` +
    `<td>${courseLink(102, "□□講義")}${NOTICE}</td></tr></tbody></table>` +
    `<ul><li>${courseLink(101, "〇〇演習")}${NOTICE}</li></ul>`;
const SIDEBAR = '<div class="col-sm-3"><div class="side-block-outer">枠</div></div>';

// The harness starts at 2026-04-01 12:00 in Japan; dates below are read as Japan time.
const task = (name, end, overrides) => ({
    contents_id: name,
    contents_name: name,
    start_date: "2026-03-01 00:00",
    end_date: end,
    hidden_content: false,
    scores: [],
    ...overrides,
});
const done = (name) => task(name, "2026-04-02 12:00", { scores: [{ answer_datetime: "2026-03-31 10:00" }] });
const reply = (tasks) => () => ({ body: tasks });

// The page as the top page loads it: responses maps a course ID to what the fake e-class answers.
async function openPage(responses, html = NOTICES + SIDEBAR, enabled = true) {
    const page = createPage(html);
    page.storage.items[SETTINGS_KEY] = { enableDeadlineHighlight: enabled };
    page.network.respond = (url) => responses[new URL(url).searchParams.get("group_id")]();
    load(page, FILES);
    await page.advance(50);
    return page;
}

const list = (page) => page.document.getElementById("dfe-deadline-list");
const count = (page) => list(page).querySelector(".dfe-side-widget-count").textContent;
const texts = (root, selector) => Array.from(root.querySelectorAll(selector), (element) => element.textContent);
// One entry per row: the course name, then the names of its tasks.
const rows = (page) =>
    Array.from(list(page).querySelectorAll(".dfe-side-widget-item"), (item) => [
        item.querySelector(".dfe-side-widget-link").textContent,
        ...texts(item, ".dfe-deadline-task-name"),
    ]);
const PLAIN_ROWS = [["〇〇演習"], ["□□講義"], ["〇〇演習"]];
const requested = (page) => page.network.calls.map((call) => call.url);
const warnings = (page) => page.logs.filter(([level]) => level === "warn");

// ---- DUE-004 ----------------------------------------------------------------

test("DUE-004: one request per course id with credentials same-origin", async () => {
    const page = await openPage({ 101: reply([]), 102: reply([]) });

    assert.deepEqual(requested(page), [`${API}101`, `${API}102`]);
    for (const { options } of page.network.calls) {
        assert.equal(options.credentials, "same-origin");
        assert.deepEqual(Object.keys(options).sort(), ["credentials", "signal"]);
    }
    await page.advance(10 * 60 * 1000);
    assert.equal(page.network.calls.length, 2);
});

test("DUE-004: a slow course is cut off after 5 s and the others are used", async () => {
    const never = () => new Promise(() => {});
    // No answer at all, and an answer whose body never finishes: the 5 s cover both.
    for (const slow of [never, () => ({ body: never() })]) {
        const page = await openPage({ 101: slow, 102: reply([task("〇〇レポート", "2026-04-03 12:00")]) });

        await page.advance(4999);
        assert.deepEqual(rows(page), PLAIN_ROWS);
        await page.advance(1);
        assert.deepEqual(rows(page), [["□□講義", "〇〇レポート"], ["〇〇演習"], ["〇〇演習"]]);
        assert.equal(warnings(page).length, 1);
    }
});

test("DUE-004: a non-array, HTTP 500, HTML or a thrown fetch fails only that course", async () => {
    const failures = {
        "non-array": () => ({ body: { error: 1 } }),
        "HTTP 500": () => ({ status: 500, body: [] }),
        HTML: () => ({ body: "<!DOCTYPE html><html></html>" }),
        "thrown fetch": () => {
            throw new TypeError("network error");
        },
    };
    for (const [name, failure] of Object.entries(failures)) {
        const page = await openPage({ 101: failure, 102: reply([task("〇〇レポート", "2026-04-03 12:00")]) });

        assert.deepEqual(rows(page), [["□□講義", "〇〇レポート"], ["〇〇演習"], ["〇〇演習"]], name);
        assert.equal(list(page).querySelector(".dfe-side-widget-meta"), null, name);
        assert.equal(warnings(page).length, 1, name);
    }
});

test("DUE-004: without notices or with the switch off nothing is fetched", async () => {
    for (const page of [await openPage({}, SIDEBAR), await openPage({}, NOTICES + SIDEBAR, false)]) {
        await page.advance(10 * 60 * 1000);

        assert.equal(list(page), null);
        assert.deepEqual(requested(page), []);
    }
});

test("DUE-004: with no place for the list nothing is fetched", async () => {
    const page = await openPage({}, NOTICES);
    assert.equal(list(page), null);
    assert.deepEqual(requested(page), []);

    // The other place of DUE-003 still counts.
    const fallback = await openPage({ 101: reply([]), 102: reply([]) }, `<div id="UserTopInfo">情報</div>${NOTICES}`);
    assert.notEqual(list(fallback), null);
    assert.equal(fallback.network.calls.length, 2);
});

test("ECORE-008: a refused course keeps its plain rows and shows nothing to the user", async () => {
    const page = createPage(NOTICES + SIDEBAR);
    page.storage.items[SETTINGS_KEY] = { enableDeadlineHighlight: true };
    page.network.respond = () => ({ body: [task("〇〇レポート", "2026-04-03 12:00")] });
    load(page, FILES);
    page.window.DefficaEclass.duetGuard = {
        refusalReason: (url) => (url === `${API}101` ? "refused" : null),
    };
    await page.advance(50);

    assert.deepEqual(requested(page), [`${API}102`]);
    assert.deepEqual(rows(page), [["□□講義", "〇〇レポート"], ["〇〇演習"], ["〇〇演習"]]);
    assert.doesNotMatch(list(page).textContent, /refused/);
});

// ---- DUE-005 ----------------------------------------------------------------

test("DUE-005: unsubmitted tasks are listed once per course, nearest first, and counted", async () => {
    const page = await openPage({
        101: reply([task("〇〇レポート", "2026-04-03 12:00"), task("〇〇小テスト", "2026-04-02 12:00")]),
        102: reply([done("提出済みの課題")]),
    });

    assert.deepEqual(rows(page), [["〇〇演習", "〇〇小テスト", "〇〇レポート"]]);
    assert.equal(count(page), "2件");
});

test("DUE-005: when everything due soon is submitted the list is removed", async () => {
    const page = await openPage({ 101: reply([done("〇〇レポート")]), 102: reply([done("〇〇小テスト")]) });

    assert.equal(list(page), null);
});

test("DUE-005: a failed course keeps one plain row per notice after the loaded course", async () => {
    const page = await openPage({
        101: () => ({ status: 500 }),
        102: reply([task("〇〇レポート", "2026-04-04 12:00")]),
    });

    assert.deepEqual(rows(page), [["□□講義", "〇〇レポート"], ["〇〇演習"], ["〇〇演習"]]);
    assert.equal(count(page), "3件");
});

test("DUE-005: a list removed while loading stays removed", async () => {
    let answer;
    const held = new Promise((resolve) => {
        answer = resolve;
    });
    const page = await openPage({ 101: () => held, 102: () => held });
    list(page).remove();

    answer({ body: [task("〇〇レポート", "2026-04-03 12:00")] });
    await page.advance(0);

    assert.equal(list(page), null);
    assert.equal(warnings(page).length, 0);
});

// ---- DUE-006 ----------------------------------------------------------------

test("DUE-006: rewrites every minute and marks urgent rows without fetching", async () => {
    // 24 hours and 1 minute from now.
    const page = await openPage({ 101: reply([task("〇〇レポート", "2026-04-02 12:01")]), 102: reply([]) });
    const remaining = () => list(page).querySelector(".dfe-deadline-task-remaining");
    const urgent = () => list(page).querySelector(".dfe-deadline-task").classList.contains("dfe-is-urgent");

    assert.equal(remaining().localName, "time");
    assert.equal(remaining().getAttribute("datetime"), "2026-04-02T03:01:00.000Z");
    assert.equal(list(page).querySelector(".dfe-deadline-task-date").textContent, "4/2(木) 12:01");
    assert.equal(remaining().textContent, "あと1日");
    assert.equal(urgent(), false);

    await page.advance(2 * 60 * 1000);

    assert.equal(remaining().textContent, "あと23時間");
    assert.equal(urgent(), true);
    await page.advance(10 * 60 * 1000);
    assert.equal(page.network.calls.length, 2);
});
