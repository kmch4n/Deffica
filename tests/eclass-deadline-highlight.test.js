const assert = require("node:assert/strict");
const test = require("node:test");
const { createPage, load } = require("./eclass-dom");

const SETTINGS_KEY = "deffica:eclass:settings";
const NOTICE = "締切が近い課題があります。";
const COURSE_URL = "https://eclass.doshisha.ac.jp/webclass/course.php/101/login?acs_=x";
const CHIP_FILES = ["base/coex-reader.js", "eclass/utils/settings.js", "eclass/deadline-highlight.js"];
const LIST_FILES = [
    "base/coex-reader.js",
    "eclass/utils/settings.js",
    "eclass/utils/icons.js",
    "eclass/deadline-list.js",
];

// A page with a recording fetch, so that "never called" is an observation and not an absence of fetch.
async function openPage(html, files, enabled) {
    const page = createPage(html);
    page.fetches = [];
    page.window.fetch = async (...args) => {
        page.fetches.push(args);
        throw new Error("no requests in this unit");
    };
    page.storage.items[SETTINGS_KEY] = { enableDeadlineHighlight: enabled };
    load(page, files);
    await page.advance(50);
    return page;
}

const all = (root, selector) => Array.from(root.querySelectorAll(selector));

// ---- DUE-002 ----------------------------------------------------------------

const NOTICES =
    `<div id="box"><span class="course-contents-info">${NOTICE}</span>` +
    '<span class="course-contents-info other">別の知らせ</span></div>';

const chipPage = (enabled = true) => openPage(NOTICES, CHIP_FILES, enabled);
const notices = (page) => all(page.document, ".course-contents-info");

async function addNotice(page) {
    const added = page.document.createElement("span");
    added.className = "course-contents-info";
    added.textContent = NOTICE;
    page.document.getElementById("box").appendChild(added);
    await page.flush();
}

test("DUE-002: deadline notices become chips, also when added later", async () => {
    const page = await chipPage();
    await addNotice(page);

    assert.deepEqual(
        notices(page).map((notice) => notice.className),
        [
            "course-contents-info dfe-scope dfe-deadline-chip",
            "course-contents-info other dfe-scope dfe-deadline-chip",
            "course-contents-info dfe-scope dfe-deadline-chip",
        ],
    );
    assert.deepEqual(
        notices(page).map((notice) => notice.textContent),
        [NOTICE, "別の知らせ", NOTICE],
    );
});

test("DUE-002: with the switch off no class and no observer", async () => {
    const page = await chipPage(false);
    assert.equal(page.document.observers.size, 0);
    await addNotice(page);

    assert.deepEqual(
        notices(page).map((notice) => notice.className),
        ["course-contents-info", "course-contents-info other", "course-contents-info"],
    );
});

// ---- DUE-003 ----------------------------------------------------------------

const listHtml = (notice = `<span class="course-contents-info">${NOTICE}</span>`) =>
    `<table id="schedule-table"><tbody><tr><td><a href="${COURSE_URL}">» △〇〇演習-ab(2026-春学期)</a>${notice}</td></tr></tbody></table>` +
    '<div class="col-sm-3" id="side"><h4>見出し</h4><div id="plugin-links"><div class="side-block-outer">枠</div></div></div>';
const noticeSpan = (text) => `<span class="course-contents-info">${text}</span>`;

const listPage = (html = listHtml(), enabled = true) => openPage(html, LIST_FILES, enabled);
const lists = (page) => all(page.document, "#dfe-deadline-list");

test("DUE-003: one list before the e-class block with short names", async () => {
    const page = await listPage();
    const [list] = lists(page);

    assert.equal(lists(page).length, 1);
    assert.equal(list.parentElement.id, "side");
    assert.equal(list.nextElementSibling.id, "plugin-links");
    assert.equal(list.querySelector(".dfe-side-widget-label").textContent, "締切が近い課題");
    assert.equal(list.querySelector(".dfe-side-widget-count").textContent, "1件");
    const link = list.querySelector(".dfe-side-widget-link");
    assert.equal(link.textContent, "〇〇演習");
    assert.equal(link.title, "△〇〇演習-ab(2026-春学期)");
    assert.equal(link.getAttribute("href"), COURSE_URL);
    assert.equal(link.getAttribute("target"), "_top");
    assert.equal(page.fetches.length, 0);
});

test("DUE-003: the standard notice text is not shown", async () => {
    for (const text of [NOTICE, NOTICE.slice(0, -1), `⚠ ${NOTICE}`, ""]) {
        const page = await listPage(listHtml(noticeSpan(text)));
        const [list] = lists(page);

        assert.equal(list.querySelector(".dfe-side-widget-meta"), null, text);
        assert.equal(list.querySelector(".dfe-side-widget-item").textContent, "〇〇演習", text);
    }
});

test("DUE-003: another notice text is shown under the course name", async () => {
    const text = "〇〇レポートの締切が近づいています";
    const page = await listPage(listHtml(noticeSpan(text)));
    const item = lists(page)[0].querySelector(".dfe-side-widget-item");

    assert.deepEqual(
        Array.from(item.children, (child) => [child.className, child.textContent]),
        [
            ["dfe-side-widget-link", "〇〇演習"],
            ["dfe-side-widget-meta", text],
        ],
    );
});

test("DUE-003: without notices or with the switch off no list appears and fetch is never called", async () => {
    for (const page of [await listPage(listHtml("")), await listPage(listHtml(), false)]) {
        await page.advance(60 * 1000);

        assert.equal(lists(page).length, 0);
        assert.equal(page.fetches.length, 0);
    }
});

test("DUE-003: running twice leaves one list", async () => {
    const page = await listPage();
    const [first] = lists(page);

    load(page, ["eclass/deadline-list.js"]);
    await page.advance(50);

    assert.equal(lists(page).length, 1);
    assert.notEqual(lists(page)[0], first, "the second run built the list again");
    assert.equal(page.fetches.length, 0);
});
