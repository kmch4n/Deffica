const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const { FakeEvent, createPage, load } = require("./eclass-dom");

const SETTINGS_KEY = "deffica:eclass:settings";
const TIMELINE_KEY = "deffica:eclass:ui:courseTimelineCollapsed";
const URL_COURSE = "https://eclass.doshisha.ac.jp/webclass/course.php/101/?acs_=x";
const TOC_FILES = [
    "base/coex-reader.js",
    "eclass/utils/settings.js",
    "eclass/utils/icons.js",
    "eclass/utils/material-icons.js",
    "eclass/utils/expand-transition.js",
    "eclass/course-toc-sidebar.js",
];
const TIMELINE_FILES = [
    "base/coex-reader.js",
    "eclass/utils/icons.js",
    "eclass/utils/ui-state.js",
    "eclass/course-timeline-toggle.js",
];
const TOP_FILES = ["base/coex-reader.js", "eclass/utils/settings.js", "eclass/eclass-top-button.js"];

async function coursePage(html, files, { items = {}, prepare, ...options } = {}) {
    const page = createPage(html, { url: URL_COURSE, ...options });
    Object.assign(page.storage.items, items);
    if (prepare) prepare(page);
    load(page, files);
    await page.flush();
    return page;
}

const byId = (page, id) => page.document.getElementById(id);
const all = (root, selector) => Array.from(root.querySelectorAll(selector));
const has = (element, name) => element.classList.contains(name);
const scrolls = (element) => element.scrollIntoViewCalls.map((options) => ({ ...options }));

// Rules of a style sheet: the selectors (":is()" written out), the declarations and the enclosing at-rule.
function parseCss(css) {
    const rules = [];
    const walk = (text, media) => {
        let start = 0;
        let depth = 0;
        let open = 0;
        for (let index = 0; index < text.length; index++) {
            if (text[index] === "{") {
                if (depth === 0) open = index;
                depth += 1;
            } else if (text[index] === "}") {
                depth -= 1;
                if (depth > 0) continue;
                const prelude = text.slice(start, open).trim();
                const body = text.slice(open + 1, index);
                if (prelude.startsWith("@")) walk(body, prelude);
                else rules.push({ media, selectors: splitSelectors(prelude).flatMap(expandIs), body: body.trim() });
                start = index + 1;
            }
        }
    };
    walk(css.replace(/\/\*[\s\S]*?\*\//g, ""), "");
    return rules;
}

function splitSelectors(list) {
    const selectors = [];
    let depth = 0;
    let current = "";
    for (const char of list) {
        if (char === "(") depth += 1;
        if (char === ")") depth -= 1;
        if (char === "," && depth === 0) {
            selectors.push(current.trim());
            current = "";
        } else {
            current += char;
        }
    }
    return [...selectors, current.trim()];
}

function expandIs(selector) {
    const match = /:is\(([^()]*)\)/.exec(selector);
    if (!match) return [selector];
    return splitSelectors(match[1]).flatMap((part) => expandIs(selector.replace(match[0], () => part)));
}

const sidebarCss = () => parseCss(fs.readFileSync("extension/eclass/course-sidebars.css", "utf8"));
const hides = (rule) => /(^|;)\s*display:\s*none/.test(rule.body);

// ---- PAGE-002 ---------------------------------------------------------------

const material = ({ id, title, link = true, isNew = false, type = "", used = false }) =>
    `<div class="list-group-item" id="${id}"><h4>` +
    (isNew ? '<span class="cl-contentsList_new">New</span> ' : "") +
    (link ? `<a href="/webclass/do_contents.php">${title}</a>` : title) +
    "</h4>" +
    (type ? `<span class="cl-contentsList_categoryLabel">${type}</span>` : "") +
    (used ? "<span>利用回数 1</span>" : "") +
    "</div>";
const tocLink = (id, name) => `<li><a href="javascript:switchQuestion('#${id}')">${name}</a></li>`;
const section = (id, materials, title = "") =>
    `<section class="panel panel-default" id="${id}">` +
    (title ? `<h4 class="panel-title">${title}</h4>` : "") +
    `<div class="list-group">${materials}</div></section>`;

const FIRST = material({ id: "m1", title: "教材A", isNew: true, type: "資料" });
const SECOND = material({ id: "m2", title: "教材B", link: false });
const THIRD = material({ id: "m3", title: "教材C", used: true });

function courseHtml({
    column = true,
    list = tocLink("s1", "第1回 〇〇の概要") + tocLink("s2", "第2回 〇〇"),
    sections = section("s1", FIRST + SECOND) + section("s2", THIRD),
} = {}) {
    return (
        (column
            ? '<div class="col-sm-4 col-md-3" id="column"><h3 class="page-header">タイムライン</h3><div></div></div>'
            : "") +
        '<div class="col-sm-8 col-md-9">' +
        '<button type="button" data-target="#labelModal">目次</button>' +
        `<div id="labelModal">${list === null ? "" : `<ul class="cm-sideNav_folders">${list}</ul>`}</div>` +
        `${sections}</div>`
    );
}

const tocPage = (html = courseHtml(), options) => coursePage(html, TOC_FILES, options);
const rows = (page) => all(byId(page, "dfe-toc-sidebar"), ".dfe-toc-item");
const sublinks = (page) => all(byId(page, "dfe-toc-sidebar"), ".dfe-toc-sublink");

test("PAGE-002: one TOC at the end of the left column, with a New badge and no lock on the first section", async () => {
    const page = await tocPage();

    const sidebars = all(page.document, "#dfe-toc-sidebar");
    assert.equal(sidebars.length, 1);
    assert.equal(Array.from(byId(page, "column").children).at(-1), sidebars[0]);
    assert.equal(sidebars[0].querySelector(".dfe-toc-sidebar-title").textContent, "目次");
    assert.equal(sidebars[0].getAttribute("aria-label"), "目次");
    assert.equal(rows(page).length, 2);
    const header = rows(page)[0].querySelector(".dfe-toc-item-header");
    assert.equal(header.querySelector(".dfe-toc-link").textContent, "第1回 〇〇の概要");
    assert.equal(header.querySelector(".dfe-new-badge").textContent, "New");
    assert.equal(header.querySelector(".dfe-toc-lock-icon"), null);
    assert.equal(has(rows(page)[0], "dfe-locked"), false);
});

test("PAGE-002: opening a section shows the material rows with type, unread, New and unavailable", async () => {
    const page = await tocPage();
    const item = rows(page)[0];
    const toggle = item.querySelector(".dfe-toc-toggle");
    assert.equal(toggle.getAttribute("aria-expanded"), "false");
    assert.equal(has(item, "dfe-expanded"), false);

    toggle.click();

    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    assert.equal(has(item, "dfe-expanded"), true);
    assert.equal(item.querySelector(".dfe-toc-sublist").style.maxHeight, "none");
    const links = all(item, ".dfe-toc-sublink");
    assert.equal(links.length, 2);
    const [first, second] = links;
    const icon = first.querySelector(".dfe-toc-type-icon");
    assert.equal(icon.getAttribute("aria-label"), "資料");
    assert.equal(icon.getAttribute("role"), "img");
    assert.equal(icon.childNodes.length, 4, "the fileText icon has four paths");
    assert.equal(first.querySelector(".dfe-toc-title").textContent, "教材A");
    const dot = first.querySelector(".dfe-unread-dot");
    assert.equal(dot.title, "未読");
    assert.equal(dot.getAttribute("aria-label"), "未読");
    assert.equal(first.querySelector(".dfe-new-badge").textContent, "New");
    assert.equal(first.getAttribute("aria-disabled"), null);
    assert.equal(second.getAttribute("aria-disabled"), "true");
    assert.equal(second.title, "現在は利用できません");
    assert.ok(second.querySelector(".dfe-toc-lock-icon"));
    assert.equal(second.querySelector(".dfe-unread-dot"), null);
});

test("PAGE-002: a material click scrolls it to the center and flashes it for 1.6 s; an unavailable row does not scroll", async () => {
    const page = await tocPage();
    const [first, second] = sublinks(page);

    first.click();

    assert.deepEqual(scrolls(byId(page, "m1")), [{ behavior: "smooth", block: "center" }]);
    assert.equal(has(byId(page, "m1"), "dfe-flash"), true);
    await page.advance(1599);
    assert.equal(has(byId(page, "m1"), "dfe-flash"), true);
    await page.advance(1);
    assert.equal(has(byId(page, "m1"), "dfe-flash"), false);

    second.click();

    assert.deepEqual(scrolls(byId(page, "m2")), []);
    assert.equal(has(byId(page, "m2"), "dfe-flash"), false);
    assert.equal(has(second, "dfe-active"), false);
});

test("PAGE-002: a section-only row scrolls to the start and the active marks follow the rules", async () => {
    const list = tocLink("s1", "第1回 〇〇の概要") + tocLink("s2", "第2回 〇〇") + tocLink("s3", "第3回 〇〇");
    const sections = section("s1", FIRST + SECOND) + section("s2", THIRD);
    const page = await tocPage(courseHtml({ list, sections: sections + section("s3", "") }));
    const link = rows(page)[2].querySelector(".dfe-toc-link");
    const [first, , third] = sublinks(page);
    assert.equal(rows(page)[2].querySelector(".dfe-toc-toggle"), null);

    first.click();
    link.click();

    assert.equal(has(first, "dfe-active"), true);
    assert.equal(has(link, "dfe-active"), true);
    assert.deepEqual(scrolls(byId(page, "s3")), [{ behavior: "smooth", block: "start" }]);

    third.click();

    assert.equal(has(first, "dfe-active"), false);
    assert.equal(has(third, "dfe-active"), true);
    assert.equal(has(link, "dfe-active"), true);

    // No rule styles the mark of a section-only row, while one does style the material row's mark.
    const marked = sidebarCss()
        .flatMap((rule) => rule.selectors)
        .filter((selector) => /\.dfe-active(?![\w-])/.test(selector))
        .map((selector) => selector.replaceAll(":hover", ""));
    assert.ok(marked.some((selector) => third.matches(selector)));
    assert.deepEqual(
        marked.filter((selector) => link.matches(selector)),
        [],
    );

    const without = await tocPage(courseHtml({ list, sections }));
    const orphan = rows(without)[2].querySelector(".dfe-toc-link");
    orphan.click();
    assert.equal(has(orphan, "dfe-active"), false);
    for (const id of ["s1", "s2", "m1", "m3"]) assert.deepEqual(scrolls(byId(without, id)), []);
});

test("PAGE-002: one style hides the original TOC", async () => {
    const page = await tocPage();
    const styles = all(page.document, "#dfe-hide-original-toc");
    assert.equal(styles.length, 1);
    assert.equal(styles[0].parentElement, page.document.head);

    const hidden = parseCss(styles[0].textContent)
        .filter((rule) => rule.media === "" && /display:\s*none\s*!important/.test(rule.body))
        .flatMap((rule) => rule.selectors);
    for (const target of ["ul.cm-sideNav_folders", "#labelModal", 'button[data-target="#labelModal"]']) {
        const element = page.document.querySelector(target);
        assert.ok(
            hidden.some((selector) => !selector.includes(":empty") && element.matches(selector)),
            target,
        );
    }
    assert.ok(hidden.includes('.modalBtn[data-target="#labelModal"]'));
});

test("PAGE-002: without the left column the panel floats and its CSS hides it at 768px or less", async () => {
    const floating = await tocPage(courseHtml({ column: false }));
    const placed = await tocPage();
    const panel = byId(floating, "dfe-toc-sidebar");
    const inColumn = byId(placed, "dfe-toc-sidebar");

    assert.equal(panel.parentElement, floating.document.body);
    assert.equal(Array.from(floating.document.body.children).at(-1), panel);
    assert.equal(has(panel, "dfe-is-floating"), true);
    assert.equal(has(inColumn, "dfe-is-floating"), false);

    const hiding = sidebarCss().filter(hides);
    const matching = (element) => hiding.filter((rule) => rule.selectors.some((selector) => element.matches(selector)));
    assert.deepEqual(
        matching(panel).map((rule) => rule.media),
        ["@media (max-width: 768px)"],
    );
    assert.deepEqual(matching(inColumn), []);
});

test("PAGE-002: an empty list shows 教材一覧 without すべて展開; no list or the switch off adds nothing", async () => {
    const flat = await tocPage(courseHtml({ list: "" }));
    const sidebar = byId(flat, "dfe-toc-sidebar");
    assert.equal(sidebar.querySelector(".dfe-toc-sidebar-title").textContent, "教材一覧");
    assert.equal(sidebar.getAttribute("aria-label"), "教材一覧");
    assert.equal(sidebar.querySelector(".dfe-toc-expand-all-btn"), null);
    assert.equal(sidebar.querySelector(".dfe-toc-collapse-all-btn"), null);
    assert.equal(all(sidebar, ".dfe-toc-link").length, 3);

    const off = { items: { [SETTINGS_KEY]: { enableTocSidebar: false } } };
    for (const page of [await tocPage(courseHtml({ list: null })), await tocPage(courseHtml(), off)]) {
        assert.equal(byId(page, "dfe-toc-sidebar"), null);
        assert.equal(all(page.document, "style").length, 0);
    }
});

test("PAGE-002: turning the switch off removes the TOC and the style", async () => {
    const page = await tocPage(courseHtml(), { items: { [SETTINGS_KEY]: { enableTocSidebar: true } } });
    assert.ok(byId(page, "dfe-toc-sidebar"));
    assert.ok(byId(page, "dfe-hide-original-toc"));

    await page.chrome.storage.local.set({ [SETTINGS_KEY]: { enableTocSidebar: false } });
    await page.flush();

    assert.equal(byId(page, "dfe-toc-sidebar"), null);
    assert.equal(byId(page, "dfe-hide-original-toc"), null);
    assert.equal(page.window.location.reloads, 0);
});

test("PAGE-002: turning the switch on reloads the page", async () => {
    const page = await tocPage(courseHtml(), { items: { [SETTINGS_KEY]: { enableTocSidebar: false } } });
    assert.equal(page.window.location.reloads, 0);

    await page.chrome.storage.local.set({ [SETTINGS_KEY]: { enableTocSidebar: true } });
    await page.flush();

    assert.equal(page.window.location.reloads, 1);
    assert.equal(byId(page, "dfe-toc-sidebar"), null);
});

test("PAGE-002: running twice adds and wires one TOC, one style and one scroll listener", async () => {
    const html = courseHtml({
        list: tocLink("s1", "第1回") + tocLink("s2", "第2回"),
        sections: section("s1", FIRST, "第1回") + section("s2", THIRD, "第2回"),
    });
    const assertOnce = async (page) => {
        assert.equal(all(page.document, "#dfe-toc-sidebar").length, 1);
        assert.equal(all(page.document, "#dfe-hide-original-toc").length, 1);
        assert.equal(page.windowListeners.get("scroll").length, 1);
        assert.equal(page.chrome.storage.onChanged.listeners.length, 1);

        // One settings listener: switching on reloads once.
        await page.chrome.storage.local.set({ [SETTINGS_KEY]: { enableTocSidebar: true } });
        await page.flush();
        assert.equal(page.window.location.reloads, 1);
    };
    const script = "eclass/course-toc-sidebar.js";

    // Both runs before the coexistence read is done, then a second run after the first has finished.
    const together = await coursePage(html, [...TOC_FILES, script]);
    await assertOnce(together);

    const later = await tocPage(html);
    load(later, [script]);
    await later.flush();
    await assertOnce(later);
});

// ---- PAGE-003 ---------------------------------------------------------------

const HEIGHT = 1000;
const NAMES = ["第1回", "第2回", "第3回", "第4回", "第5回"];

function placeSections(page, scrollY) {
    page.window.scrollY = scrollY;
    NAMES.forEach((_, index) => {
        byId(page, `s${index + 1}`).rect.top = index * HEIGHT - scrollY;
    });
}

async function spyPage(scrollHeight = NAMES.length * HEIGHT) {
    const list = NAMES.map((name, index) => tocLink(`s${index + 1}`, name)).join("");
    const sections = NAMES.map((name, index) =>
        section(`s${index + 1}`, material({ id: `m${index + 1}`, title: "教材" }), name),
    ).join("");
    return tocPage(courseHtml({ list, sections }), {
        innerHeight: 900,
        prepare(page) {
            page.document.documentElement.scrollHeight = scrollHeight;
            placeSections(page, 0);
        },
    });
}

async function scrollPage(page, scrollY) {
    placeSections(page, scrollY);
    page.window.dispatchEvent(new FakeEvent("scroll"));
    await page.flush();
}

// 1 for each open section, and the numbers of the marked ones.
const openState = (page) => rows(page).map((row) => Number(has(row, "dfe-expanded")));
const marked = (page) => rows(page).flatMap((row, index) => (has(row, "dfe-active-section") ? [index + 1] : []));

test("PAGE-003: the section at the reading line is marked and its neighbours open", async () => {
    const page = await spyPage();
    assert.equal(page.windowListeners.get("scroll").length, 1);
    assert.deepEqual(marked(page), [1]);
    assert.deepEqual(openState(page), [1, 1, 1, 0, 0]);

    // The top of the third section is 200px below the top of the screen; the reading line is at 300px.
    await scrollPage(page, 2 * HEIGHT - 200);

    assert.deepEqual(marked(page), [3]);
    assert.deepEqual(openState(page), [0, 1, 1, 1, 0]);
    assert.equal(rows(page)[2].querySelector(".dfe-toc-toggle").getAttribute("aria-expanded"), "true");
    assert.equal(rows(page)[0].querySelector(".dfe-toc-toggle").getAttribute("aria-expanded"), "false");
});

test("PAGE-003: a section the user toggled stays as the user left it", async () => {
    const page = await spyPage();

    rows(page)[4].querySelector(".dfe-toc-toggle").click();
    await scrollPage(page, 3 * HEIGHT);
    assert.deepEqual(openState(page), [0, 0, 1, 1, 1]);
    await scrollPage(page, 0);

    assert.deepEqual(marked(page), [1]);
    assert.deepEqual(openState(page), [1, 1, 1, 0, 1]);
});

test("PAGE-003: the page bottom marks the last section", async () => {
    // A short last section: its top never reaches the reading line.
    const page = await spyPage(4500);

    await scrollPage(page, 4500 - 900 - 3);
    assert.deepEqual(marked(page), [4]);
    await scrollPage(page, 4500 - 900 - 2);

    assert.deepEqual(marked(page), [5]);
});

test("PAGE-003: after すべて閉じる no section opens by scrolling", async () => {
    const page = await spyPage();

    byId(page, "dfe-toc-sidebar").querySelector(".dfe-toc-collapse-all-btn").click();
    assert.deepEqual(openState(page), [0, 0, 0, 0, 0]);
    await scrollPage(page, 2 * HEIGHT);
    assert.deepEqual(marked(page), [3]);
    await scrollPage(page, 4 * HEIGHT);

    assert.deepEqual(marked(page), [5]);
    assert.deepEqual(openState(page), [0, 0, 0, 0, 0]);
});

// ---- PAGE-004 ---------------------------------------------------------------

const timelineHtml = (title = "タイムライン") =>
    `<div class="col-sm-4 col-md-3"><h3 class="page-header">${title}</h3><div id="body">投稿</div></div>`;
const timelinePage = (items, html = timelineHtml()) => coursePage(html, TIMELINE_FILES, { items });
const heading = (page) => page.document.querySelector("h3.page-header");
const toggleOf = (page) => heading(page).querySelector("button");

function assertExpanded(page, expanded) {
    assert.equal(toggleOf(page).getAttribute("aria-expanded"), String(expanded));
    assert.equal(byId(page, "body").hasAttribute("hidden"), !expanded);
    assert.equal(has(heading(page), "dfe-is-collapsed"), !expanded);
}

test("PAGE-004: the heading becomes one open toggle, also when run twice", async () => {
    const page = await timelinePage();

    load(page, ["eclass/course-timeline-toggle.js"]);
    await page.flush();

    assert.equal(all(page.document, "button").length, 1);
    assert.equal(heading(page).children.length, 1);
    assert.equal(toggleOf(page).type, "button");
    assert.equal(toggleOf(page).textContent, "タイムライン");
    assert.equal(toggleOf(page).getAttribute("aria-controls"), "body");
    assertExpanded(page, true);
});

test("PAGE-004: a click hides the timeline and stores true", async () => {
    const page = await timelinePage();

    toggleOf(page).click();
    await page.flush();

    assertExpanded(page, false);
    assert.deepEqual(page.storage.sets, [{ [TIMELINE_KEY]: true }]);

    toggleOf(page).click();
    await page.flush();

    assertExpanded(page, true);
    assert.equal(page.storage.items[TIMELINE_KEY], false);
});

test("PAGE-004: a stored true starts collapsed and writes nothing", async () => {
    const page = await timelinePage({ [TIMELINE_KEY]: true });

    assertExpanded(page, false);
    assert.deepEqual(page.storage.sets, []);
});

test("PAGE-004: the old betterEclass_ui_ key is ignored", async () => {
    const page = await timelinePage({ betterEclass_ui_courseTimelineCollapsed: true });

    assertExpanded(page, true);
    assert.ok(page.storage.gets.includes(TIMELINE_KEY));
    assert.equal(
        page.storage.gets.some((keys) => String(keys).includes("betterEclass")),
        false,
    );
    assert.deepEqual(page.storage.sets, []);
});

test("PAGE-004: a heading other than タイムライン gets no toggle", async () => {
    const page = await timelinePage({}, timelineHtml("タイムライン（新着）"));

    assert.equal(all(page.document, "button").length, 0);
    assert.equal(heading(page).textContent, "タイムライン（新着）");
});

// ---- PAGE-005 ---------------------------------------------------------------

const topHtml = (onclick = "scrollGoTop()") => `<div id="nav"><button onclick="${onclick}">Top</button></div>`;
const topPage = (html = topHtml()) => coursePage(html, TOP_FILES);
const buttons = (page) => all(page.document, "button").map((button) => button.textContent);

test("PAGE-005: E-class Top follows the Top button and opens the top page", async () => {
    const page = await topPage();
    const container = byId(page, "nav");

    assert.deepEqual(buttons(page), ["Top", "E-class Top"]);
    const added = Array.from(container.children)[1];
    assert.equal(added.type, "button");
    assert.equal(added.className, "btn btn-default dfe-eclass-top-button");
    assert.equal(container.style.display, "flex");
    assert.equal(container.style.justifyContent, "center");

    added.click();

    assert.equal(page.window.location.href, "https://eclass.doshisha.ac.jp/webclass/");
});

test("PAGE-005: running twice leaves one button", async () => {
    const page = await topPage();

    load(page, ["eclass/eclass-top-button.js"]);
    await page.flush();

    assert.deepEqual(buttons(page), ["Top", "E-class Top"]);
});

test("PAGE-005: without the Top button nothing happens", async () => {
    const page = await topPage(topHtml("scrollGoTop();"));

    assert.deepEqual(buttons(page), ["Top"]);
    assert.equal(byId(page, "nav").getAttribute("style"), null);
});
