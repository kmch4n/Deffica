const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const CORE = require("../extension/duet/core.js");
const { FakeEvent, parseHtml, readPopup, popupScripts, loadPopup, matchPattern } = require("./popup-dom.js");

const EXTENSION_ROOT = path.join(__dirname, "..", "extension");
const POPUP_CSS = path.join(EXTENSION_ROOT, "popup", "popup.css");
const ECLASS_KEY = "deffica:eclass:settings";
const DUET_KEY = "deffica:duet:settings";
const CATEGORY_KEY = "deffica:base:popupCategory";
const SAVE_ERROR = "設定を保存できませんでした。もう一度切り替えてください";
// UI-003's premise: neither original extension is enabled.
const NO_COEX = { "deffica:base:coex": { betterDuet: "absent", betterEclass: "absent" } };

function load(options = {}) {
    return loadPopup({ ...options, local: { ...NO_COEX, ...(options.local || {}) } });
}

// The switches a user can see: their own item and their panel are both shown.
function visibleSwitches(doc) {
    return Array.from(doc.querySelectorAll("input.switch"))
        .filter((input) => !input.closest(".setting").hidden && !input.closest("section.panel").hidden)
        .map((input) => input.id);
}

function visiblePanels(doc) {
    return Array.from(doc.querySelectorAll("section.panel"))
        .filter((panel) => !panel.hidden)
        .map((panel) => panel.dataset.category);
}

// Only the selected tab is in the tab order and selected, and only its panel is shown.
function assertSelected(doc, category) {
    doc.querySelectorAll('.category[role="tab"]').forEach((tab) => {
        const selected = tab.dataset.category === category;
        assert.equal(tab.getAttribute("aria-selected"), String(selected), tab.id);
        assert.equal(tab.tabIndex, selected ? 0 : -1, tab.id);
    });
    assert.deepEqual(visiblePanels(doc), [category]);
}

function count(doc, category) {
    const element = doc.querySelector(`[data-count-for="${category}"]`);
    return [element.textContent, element.title];
}

// The keyboard walk of UI-004: the five e-class moves, across the DUET heading, wrapping, then Home and End.
const MOVES = [
    ["ArrowDown", "files"],
    ["ArrowDown", "top"],
    ["ArrowDown", "course"],
    ["ArrowDown", "appearance"],
    ["ArrowDown", "developer"],
    ["ArrowDown", "protection"],
    ["ArrowDown", "links"],
    ["ArrowDown", "video"],
    ["ArrowUp", "links"],
    ["Home", "video"],
    ["End", "links"],
];

// The e-class defaults, read from settings.js the way the popup page loads it (no storage call at load time).
function eclassDefaults() {
    const context = { chrome: { storage: { local: {}, onChanged: {} } }, console };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(EXTENSION_ROOT, "eclass", "utils", "settings.js"), "utf8"), context);
    return { ...context.DefficaEclass.settings.DEFAULT_SETTINGS };
}

function htmlFiles(directory, top = true) {
    const found = [];
    fs.readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
        if (top && (entry.name === "vendor" || entry.name === "icons" || entry.name.startsWith("_"))) return;
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) found.push(...htmlFiles(full, false));
        else if (entry.name.endsWith(".html"))
            found.push(path.relative(EXTENSION_ROOT, full).split(path.sep).join("/"));
    });
    return found;
}

function switchIds(panel) {
    return Array.from(panel.querySelectorAll("input.switch"), (input) => input.id);
}

function tabFor(doc, panel) {
    return doc.querySelector(`.category[role="tab"][data-category="${panel.dataset.category}"]`);
}

// The texts of one switch inside a category panel; a missing element reads as null.
function switchTexts(doc, category, id) {
    const label = doc.querySelector(`#panel-${category} label[for="${id}"]`);
    assert.ok(label, `${id} is in the ${category} panel`);
    const text = (selector) => {
        const element = label.querySelector(selector);
        return element ? element.textContent : null;
    };
    return {
        name: text(".setting-name"),
        desc: text(".setting-desc"),
        note: text(".setting-note"),
        warn: text(".setting-warn"),
    };
}

// The settings screen: one page, both services (UI-001, UI-002, UI-004, SET-001, SET-003).

test("UI-001: one popup page, and every category is under one service heading", () => {
    assert.deepEqual(htmlFiles(EXTENSION_ROOT), ["popup/popup.html"]);
    const doc = readPopup();
    const nav = doc.querySelector("nav.categories");
    const items = Array.from(nav.children, (child) => {
        if (child.classList.contains("category-heading"))
            return `heading:${child.dataset.service}:${child.textContent}`;
        assert.equal(child.getAttribute("role"), "tab");
        assert.ok(child.classList.contains("category"));
        return `tab:${child.dataset.category}`;
    });
    assert.deepEqual(items, [
        "heading:eclass:e-class",
        "tab:video",
        "tab:files",
        "tab:top",
        "tab:course",
        "tab:appearance",
        "tab:developer",
        "heading:duet:DUET",
        "tab:protection",
        "tab:links",
    ]);

    let service = null;
    Array.from(nav.children).forEach((child) => {
        if (child.classList.contains("category-heading")) {
            service = child.dataset.service;
            assert.equal(child.getAttribute("role"), "presentation", child.textContent);
            return;
        }
        assert.equal(child.dataset.service, service, child.id);
        const panel = doc.getElementById(child.getAttribute("aria-controls"));
        assert.ok(panel, `${child.id} controls a panel`);
        assert.equal(panel.getAttribute("role"), "tabpanel", child.id);
        assert.equal(panel.dataset.category, child.dataset.category, child.id);
    });
    const tabs = doc.querySelectorAll('.category[role="tab"]');
    assert.equal(tabs.length, 8);
    assert.equal(new Set(Array.from(tabs, (tab) => tab.dataset.category)).size, tabs.length);
});

test("UI-001: each panel holds the switches of its own service only", () => {
    const doc = readPopup();
    const panels = doc.querySelectorAll("section.panel");
    assert.equal(panels.length, 8);
    const ids = { eclass: [], duet: [] };
    panels.forEach((panel) => {
        const tab = tabFor(doc, panel);
        assert.ok(tab, panel.id);
        assert.equal(panel.dataset.service, tab.dataset.service, panel.id);
        assert.equal(panel.getAttribute("aria-labelledby"), tab.id, panel.id);
        ids[panel.dataset.service].push(...switchIds(panel));
    });
    assert.deepEqual([...ids.eclass].sort(), Object.keys(eclassDefaults()).sort());
    assert.deepEqual([...ids.duet].sort(), Object.keys(CORE.DEFAULT_SETTINGS).sort());
});

test("UI-002: the two rail links are exact", () => {
    const links = readPopup().querySelectorAll(".rail-links a");
    assert.deepEqual(
        Array.from(links, (link) => [link.textContent, link.getAttribute("href")]),
        [
            ["使い方", "https://github.com/kmch4n/Deffica#readme"],
            ["不具合の報告", "https://github.com/kmch4n/Deffica/issues/new/choose"],
        ],
    );
    links.forEach((link) => {
        assert.equal(link.getAttribute("target"), "_blank");
        assert.equal(link.getAttribute("rel"), "noopener");
    });
});

test("UI-002: every switch is a role=switch checkbox inside its label", () => {
    const switches = readPopup().querySelectorAll("input.switch");
    assert.equal(switches.length, 16);
    switches.forEach((input) => {
        assert.equal(input.getAttribute("type"), "checkbox", input.id);
        assert.equal(input.getAttribute("role"), "switch", input.id);
        const label = input.closest("label");
        assert.ok(label, input.id);
        assert.equal(label.getAttribute("for"), input.id);
    });
});

test("UI-002: language, list label, width, focus, color scheme and motion", () => {
    const doc = readPopup();
    assert.equal(doc.documentElement.getAttribute("lang"), "ja");
    const nav = doc.querySelector("nav");
    assert.equal(nav.getAttribute("aria-label"), "設定のカテゴリ");
    assert.equal(nav.getAttribute("role"), "tablist");
    assert.equal(nav.getAttribute("aria-orientation"), "vertical");
    const css = fs.readFileSync(POPUP_CSS, "utf8");
    [
        "width: 640px",
        ":focus-visible",
        "@media (prefers-color-scheme: dark)",
        "@media (prefers-reduced-motion: reduce)",
    ].forEach((needle) => assert.ok(css.includes(needle), needle));
});

test("UI-002: the status region and the search empty text exist", () => {
    const doc = readPopup();
    const status = doc.querySelector("p#status");
    assert.ok(status);
    assert.equal(status.getAttribute("role"), "status");
    const empty = doc.querySelector("p#searchEmpty");
    assert.ok(empty);
    assert.equal(empty.hidden, true);
});

test("UI-004: the search field", () => {
    const doc = readPopup();
    assert.equal(doc.querySelector('label[for="settingSearch"]').textContent, "設定を検索");
    const input = doc.querySelector("input#settingSearch");
    assert.equal(input.getAttribute("type"), "search");
    assert.equal(input.getAttribute("placeholder"), "設定を検索");
    assert.equal(input.getAttribute("autocomplete"), "off");
    assert.equal(input.getAttribute("spellcheck"), "false");
});

test("SET-001: the DUET categories hold their switches", () => {
    const doc = readPopup();
    assert.deepEqual(switchIds(doc.getElementById("panel-protection")), ["protection", "back"]);
    assert.deepEqual(switchIds(doc.getElementById("panel-links")), ["links"]);
});

test("SET-001: DUET texts are exact", () => {
    const doc = readPopup();
    const categories = [
        ["protection", "保護と操作", "DUET のログアウトを防ぐ仕組みと、ブラウザの「戻る」"],
        ["links", "リンク", "DUET の外のページへのリンクの開き方"],
    ];
    categories.forEach(([category, name, summary]) => {
        assert.equal(doc.querySelector(`#tab-${category} .category-name`).textContent, name);
        assert.equal(doc.querySelector(`#panel-${category} .panel-title`).textContent, name);
        assert.equal(doc.querySelector(`#panel-${category} .panel-summary`).textContent, summary);
    });

    const note = "DUET の画面を次に移ったときから効きます";
    assert.deepEqual(switchTexts(doc, "protection", "protection"), {
        name: "タブとセッションの保護",
        desc: "複数のタブ、再読み込み、休止したタブへの切り替えで DUET がログアウトしないようにします",
        note,
        warn: "オフにすると DUET 本来の動きに戻り、2つ目のタブや再読み込みでログアウトすることがあります",
    });
    assert.deepEqual(switchTexts(doc, "protection", "back"), {
        name: "ブラウザの「戻る」",
        desc: "「戻る」で、そのタブで1つ前に見ていた画面を開き直します",
        note,
        warn: null,
    });
    assert.deepEqual(switchTexts(doc, "links", "links"), {
        name: "外部リンクを新しいタブで開く",
        desc: "参照URLやマニュアルの PDF を、別ウィンドウではなく新しいタブで開きます",
        note,
        warn: null,
    });
    const warn = doc.querySelector('label[for="protection"] .setting-warn');
    assert.equal(warn.id, "protection-warn");
    assert.equal(doc.getElementById("protection").getAttribute("aria-describedby"), "protection-warn");
});

test("SET-003: the back lock text is exact and hidden at first", () => {
    const lock = readPopup().querySelector('label[for="back"] span#back-lock.setting-lock');
    assert.ok(lock);
    assert.equal(lock.hidden, true);
    assert.equal(lock.textContent, "タブとセッションの保護がオフの間は使えません");
});

// The behavior of the settings screen, run with popup.js (UI-001..005, SET-002, SET-003, BASE-001, BASE-006).

test("UI-001, UI-002: the rail shows Deffica and the manifest version", async () => {
    const h = await load();
    const manifest = JSON.parse(fs.readFileSync(path.join(EXTENSION_ROOT, "manifest.json"), "utf8"));
    assert.equal(h.document.querySelector(".brand-name").textContent, "Deffica");
    assert.equal(h.document.getElementById("version").textContent, `v${manifest.version}`);
    assert.equal(h.document.getElementById("version").textContent, "v1.0.0");
});

test("UI-002: the count follows the switch at once", async () => {
    const h = await load();
    assert.deepEqual(count(h.document, "appearance"), ["0/1", "1項目中0項目がオン"]);
    h.document.getElementById("enableDarkMode").click();
    assert.deepEqual(count(h.document, "appearance"), ["1/1", "1項目中1項目がオン"]);
    await h.settle();
    assert.deepEqual(count(h.document, "appearance"), ["1/1", "1項目中1項目がオン"]);
});

test("UI-002: a failed e-class save reverts the switch and shows the message for about 4 s", async () => {
    const h = await load();
    const input = h.document.getElementById("hideSaturday");
    const status = h.document.getElementById("status");
    h.storage.failSet = true;
    await h.toggle("hideSaturday");
    assert.equal(input.checked, false);
    assert.equal(input.getAttribute("aria-invalid"), "true");
    assert.equal(status.textContent, SAVE_ERROR);
    assert.deepEqual(count(h.document, "top"), ["1/3", "3項目中1項目がオン"]);
    h.clock.tick(3999);
    assert.equal(status.textContent, SAVE_ERROR);
    h.clock.tick(1);
    assert.equal(status.textContent, "");

    h.storage.failSet = false;
    await h.toggle("hideSaturday");
    assert.equal(input.checked, true);
    assert.equal(input.getAttribute("aria-invalid"), null);
    assert.equal(status.textContent, "");
    assert.equal(h.storage.items[ECLASS_KEY].hideSaturday, true);
});

test("UI-002, SET-002: a failed DUET save reverts the switch the same way", async () => {
    const h = await load();
    const input = h.document.getElementById("links");
    const status = h.document.getElementById("status");
    h.storage.failSet = true;
    await h.toggle("links");
    assert.equal(input.checked, true);
    assert.equal(input.getAttribute("aria-invalid"), "true");
    assert.equal(status.textContent, SAVE_ERROR);
    assert.deepEqual(count(h.document, "links"), ["1/1", "1項目中1項目がオン"]);
    assert.equal(h.storage.items[DUET_KEY], undefined);
    h.clock.tick(3999);
    assert.equal(status.textContent, SAVE_ERROR);
    h.clock.tick(1);
    assert.equal(status.textContent, "");

    h.storage.failSet = false;
    await h.toggle("links");
    assert.equal(input.checked, false);
    assert.equal(input.getAttribute("aria-invalid"), null);
    assert.equal(status.textContent, "");
    assert.deepEqual(h.storage.items[DUET_KEY], { protection: true, back: true, links: false });
});

test("UI-004: ダーク, ﾀﾞｰｸ and ダー ク find only the dark mode switch", async () => {
    for (const query of ["ダーク", "ﾀﾞｰｸ", "ダー ク"]) {
        const h = await load();
        h.type(query);
        assert.deepEqual(visibleSwitches(h.document), ["enableDarkMode"], query);
        assert.deepEqual(visiblePanels(h.document), ["appearance"], query);
        assert.equal(h.document.querySelector("nav.categories").classList.contains("is-searching"), true, query);
        assert.equal(h.document.getElementById("searchEmpty").hidden, true, query);
    }
});

test("UI-004: a word only in a DUET description shows that switch while an e-class category is open", async () => {
    const h = await load();
    h.document.getElementById("tab-video").click();
    h.type("休止");
    assert.deepEqual(visibleSwitches(h.document), ["protection"]);
});

// Open question 16, decided 2026-12-12 (D4 (a)): ported as-is from BetterE-class popup.js:166-167, the search
// reads the whole text of the item, the warning included. If the maintainer narrows it, this test changes with popup.js.
test("UI-004: the search covers the whole item text, as BetterE-class does", async () => {
    const h = await load();
    h.type("ログアウトすることがあります");
    assert.deepEqual(visibleSwitches(h.document), ["protection"]);
});

test("UI-004: no match shows the message and Escape restores the category", async () => {
    const h = await load();
    const input = h.document.getElementById("settingSearch");
    const empty = h.document.getElementById("searchEmpty");
    h.type("zzz");
    assert.equal(empty.hidden, false);
    assert.equal(empty.textContent, "「zzz」に一致する設定はありません");
    assert.deepEqual(visibleSwitches(h.document), []);

    const event = h.key(input, "Escape");
    assert.equal(event.defaultPrevented, true);
    assert.equal(input.value, "");
    assert.equal(empty.hidden, true);
    assertSelected(h.document, "video");
    assert.deepEqual(visibleSwitches(h.document), [
        "enableVideoAutoAdvance",
        "enableVideoMute",
        "enableVideoMergeDownload",
    ]);
    assert.equal(h.document.querySelector("nav.categories").classList.contains("is-searching"), false);
});

test("UI-004: choosing a category during a search clears it", async () => {
    const h = await load();
    h.type("ダーク");
    h.document.getElementById("tab-files").click();
    assert.equal(h.document.getElementById("settingSearch").value, "");
    assertSelected(h.document, "files");
    assert.deepEqual(visibleSwitches(h.document), [
        "enableDirectDownload",
        "enableNewTab",
        "enableAttachmentTab",
        "preventMessagePopup",
    ]);
    assert.equal(h.document.querySelector("nav.categories").classList.contains("is-searching"), false);
});

test("UI-004: arrow keys, Home and End move through both services as one list", async () => {
    const h = await load();
    const tab = (category) => h.document.getElementById(`tab-${category}`);
    tab("video").focus();
    assert.equal(h.document.activeElement, tab("video"));
    MOVES.forEach(([key, expected]) => {
        const event = h.key(h.document.activeElement, key);
        assert.equal(event.defaultPrevented, true, key);
        assert.equal(h.document.activeElement, tab(expected), `${key} -> ${expected}`);
        assert.deepEqual(visiblePanels(h.document), [expected], `${key} -> ${expected}`);
    });
});

test("UI-004: only the selected category is in the tab order", async () => {
    const h = await load();
    assertSelected(h.document, "video");
    h.document.getElementById("tab-video").focus();
    MOVES.forEach(([key, expected]) => {
        h.key(h.document.activeElement, key);
        assertSelected(h.document, expected);
    });
});

test("UI-005: the stored category is restored and each choice is stored", async () => {
    const h = await load({ localStorage: { [CATEGORY_KEY]: "links" } });
    assertSelected(h.document, "links");
    h.document.getElementById("tab-appearance").click();
    assertSelected(h.document, "appearance");
    assert.deepEqual(h.localStorageItems, { [CATEGORY_KEY]: "appearance" });
});

test("UI-005: a missing, unknown or old-style key shows the first category", async () => {
    for (const items of [{}, { [CATEGORY_KEY]: "nope" }, { betterEclass_popupCategory: "links" }]) {
        const h = await load({ localStorage: items });
        assertSelected(h.document, "video");
        assert.equal(h.localStorageItems[CATEGORY_KEY], "video", JSON.stringify(items));
    }
});

test("UI-005: a throwing localStorage still shows the first category and saves switches", async () => {
    const h = await load({ localStorage: "throw" });
    assertSelected(h.document, "video");
    await h.toggle("enableVideoMute");
    assert.equal(h.storage.items[ECLASS_KEY].enableVideoMute, true);
    assert.equal(h.document.getElementById("enableVideoMute").checked, true);
    h.document.getElementById("tab-links").click();
    assertSelected(h.document, "links");
});

test("SET-002: invalid stored DUET values show the defaults", async () => {
    const h = await load({ local: { [DUET_KEY]: { protection: "false", back: 0 } } });
    ["protection", "back", "links"].forEach((id) => assert.equal(h.document.getElementById(id).checked, true, id));
    assert.equal(h.document.getElementById("back").getAttribute("aria-disabled"), null);
    assert.equal(h.storage.sets.length, 0);
});

test("SET-002: the popup writes only the three DUET items", async () => {
    const h = await load({ local: { [DUET_KEY]: { protection: true, back: true, links: true, extra: 1 } } });
    await h.toggle("links");
    assert.deepEqual(h.storage.items[DUET_KEY], { protection: true, back: true, links: false });
    assert.equal(h.storage.sets.length, 1);
    h.storage.sets.forEach((items) => assert.deepEqual(Object.keys(items), [DUET_KEY]));
});

test("SET-002: two quick DUET toggles are both saved", async () => {
    const h = await load();
    h.document.getElementById("links").click();
    h.document.getElementById("back").click();
    await h.settle();
    assert.deepEqual(h.storage.items[DUET_KEY], { protection: true, back: false, links: false });
});

// Open question 5, decided 2026-12-12 (D2 (a)): the lock is built in 3b.
test("SET-003: back is locked while protection is off and its stored value is kept", async () => {
    const h = await load({ local: { [DUET_KEY]: { protection: false, back: true, links: true } } });
    const back = h.document.getElementById("back");
    const lock = h.document.getElementById("back-lock");
    const assertLocked = () => {
        assert.equal(back.checked, false);
        assert.equal(back.getAttribute("aria-disabled"), "true");
        assert.equal(back.getAttribute("aria-describedby"), "back-lock");
        assert.equal(lock.hidden, false);
        assert.deepEqual(count(h.document, "protection"), ["0/2", "2項目中0項目がオン"]);
    };
    assertLocked();

    const click = new FakeEvent("click");
    back.dispatchEvent(click);
    assert.equal(click.defaultPrevented, true);
    await h.toggle("back");
    assertLocked();
    assert.equal(h.storage.sets.length, 0);
    assert.equal(h.storage.items[DUET_KEY].back, true);

    await h.toggle("protection");
    assert.equal(back.checked, true);
    assert.equal(back.getAttribute("aria-disabled"), null);
    assert.equal(back.getAttribute("aria-describedby"), null);
    assert.equal(lock.hidden, true);
    assert.deepEqual(count(h.document, "protection"), ["2/2", "2項目中2項目がオン"]);
    assert.deepEqual(h.storage.items[DUET_KEY], { protection: true, back: true, links: true });
    const unlocked = new FakeEvent("click");
    back.dispatchEvent(unlocked);
    assert.equal(unlocked.defaultPrevented, false);

    await h.toggle("protection");
    assertLocked();
    assert.deepEqual(h.storage.items[DUET_KEY], { protection: false, back: true, links: true });
    assert.equal(h.document.getElementById("protection").getAttribute("aria-describedby"), "protection-warn");
});

test("BASE-006, SET-001: a DUET switch touches no tab", async () => {
    const h = await load();
    for (const id of ["back", "links", "protection"]) await h.toggle(id);
    assert.equal(h.storage.sets.length, 3);
    assert.deepEqual(h.storage.items[DUET_KEY], { protection: false, back: false, links: false });
    assert.deepEqual(h.calls.query, []);
    assert.deepEqual(h.calls.reload, []);
    assert.deepEqual(h.calls.sendMessage, []);
});

test("BASE-006: an e-class switch never reloads or messages a DUET tab", async () => {
    const h = await load();
    const ids = Array.from(
        h.document.querySelectorAll('section.panel[data-service="eclass"] input.switch'),
        (input) => input.id,
    );
    assert.equal(ids.length, 13);
    for (const id of ids) {
        await h.toggle(id);
        await h.toggle(id);
    }
    assert.equal(h.storage.sets.length, 26);
    assert.ok(h.calls.query.length > 0);
    assert.ok(h.calls.reload.length > 0);
    assert.ok(h.calls.sendMessage.length > 0);
    assert.equal(h.calls.reload.includes(3), false);
    assert.equal(
        h.calls.sendMessage.some((call) => call.tabId === 3),
        false,
    );
    h.calls.query.forEach((query) => assert.ok(String(query.url).startsWith("*://eclass.doshisha.ac.jp/"), query.url));
});

test("UI-001, BASE-002: a switch writes only its own service's key", async () => {
    const h = await load();
    await h.toggle("enableVideoMute");
    assert.deepEqual(
        h.storage.sets.map((items) => Object.keys(items)),
        [[ECLASS_KEY]],
    );
    await h.toggle("links");
    assert.deepEqual(
        h.storage.sets.map((items) => Object.keys(items)),
        [[ECLASS_KEY], [DUET_KEY]],
    );
});

test("BASE-001: the popup adds no runtime.onMessage listener", async () => {
    const h = await load();
    assert.equal(h.calls.onMessage.length, 0);
});

test("UI-001: popup.js declares each function name once", () => {
    const scripts = popupScripts();
    assert.equal(path.basename(scripts[scripts.length - 1]), "popup.js");
    const source = fs.readFileSync(scripts[scripts.length - 1], "utf8");
    const names = Array.from(source.matchAll(/^\s*(?:async\s+)?function\s+(\w+)/gm), (match) => match[1]);
    assert.ok(names.length > 0);
    assert.deepEqual(
        names.filter((name, index) => names.indexOf(name) !== index),
        [],
    );

    // What the other scripts leave in the page's global scope: properties of globalThis and top-level let/const.
    const context = vm.createContext({
        chrome: { storage: { local: {}, onChanged: { addListener() {}, removeListener() {} } } },
        console,
    });
    vm.runInContext("var window = globalThis;", context);
    scripts.slice(0, -1).forEach((file) => vm.runInContext(fs.readFileSync(file, "utf8"), context));
    assert.equal(vm.runInContext("typeof DefficaDuetCore", context), "object");
    names.forEach((name) => assert.equal(vm.runInContext(`typeof ${name}`, context), "undefined", name));
});

// The helper itself: the parser subset, the selector subset and the element surface popup.js relies on.

test("popup-dom: parses void tags with and without />, multi-line start tags and bare attributes", () => {
    const doc = parseHtml(
        [
            "<!doctype html>",
            '<html lang="ja">',
            '<head><meta charset="UTF-8"><link rel="stylesheet" href="a/b.css" /></head>',
            "<body>",
            "<input",
            '    type="checkbox"',
            '    id="box"',
            "    checked",
            "/>",
            '<p id="p">a<br>b</p>',
            '<img src="../icons/icon-128.png" alt="" />',
            "</body>",
            "</html>",
        ].join("\n"),
    );
    assert.equal(doc.documentElement.tagName, "HTML");
    assert.equal(doc.documentElement.getAttribute("lang"), "ja");
    const box = doc.getElementById("box");
    assert.equal(box.tagName, "INPUT");
    assert.equal(box.getAttribute("type"), "checkbox");
    assert.equal(box.hasAttribute("checked"), true);
    assert.equal(box.getAttribute("checked"), "");
    assert.equal(box.checked, true);
    assert.equal(doc.getElementById("p").textContent, "ab");
    assert.equal(doc.querySelector("img").getAttribute("src"), "../icons/icon-128.png");
    assert.equal(doc.querySelector("link").getAttribute("href"), "a/b.css");
});

test("popup-dom: rejects comments, ampersands, mismatched or unclosed tags and /> on other tags", () => {
    assert.throws(() => parseHtml("<html><!-- x --></html>"), /comment/);
    assert.throws(() => parseHtml("<html><p>a &amp; b</p></html>"), /&/);
    assert.throws(() => parseHtml('<html><a href="?a=1&b=2">x</a></html>'), /&/);
    assert.throws(() => parseHtml("<html><p><span></p></span></html>"), /end tag/);
    assert.throws(() => parseHtml("<html><p>"), /unclosed/);
    assert.throws(() => parseHtml("<html><span /></html>"), /\/>/);
    assert.throws(() => parseHtml("<html><p class='x'></p></html>"), /attribute/);
    assert.throws(() => parseHtml("<html><p class=x></p></html>"), /attribute/);
});

test("popup-dom: selectors match tags, classes, ids and attributes joined by descendants, in document order", () => {
    const doc = parseHtml(
        [
            "<html><body>",
            '<nav class="categories" role="tablist">',
            '<button class="category" role="tab" data-category="a" id="tab-a"><span class="name">A</span></button>',
            '<button class="category other" role="tab" data-category="b" id="tab-b"><span class="name">B</span></button>',
            "</nav>",
            '<section class="panel" id="panel-a"><label for="x"><span id="lock" class="lock" hidden>L</span></label></section>',
            "</body></html>",
        ].join(""),
    );
    const ids = (list) => Array.from(list, (element) => element.id);
    assert.deepEqual(ids(doc.querySelectorAll('.category[role="tab"]')), ["tab-a", "tab-b"]);
    assert.deepEqual(ids(doc.querySelectorAll('[data-category="b"]')), ["tab-b"]);
    assert.deepEqual(ids(doc.querySelectorAll("#tab-b, #tab-a")), ["tab-a", "tab-b"]);
    assert.deepEqual(ids(doc.querySelectorAll("nav button.other")), ["tab-b"]);
    assert.equal(doc.querySelector('label[for="x"] span#lock.lock').id, "lock");
    assert.equal(doc.querySelector("section button"), null);
    // Like Chrome: querySelectorAll gives a static NodeList, children an HTMLCollection, not Arrays.
    const list = doc.querySelectorAll("button");
    assert.equal(Array.isArray(list), false);
    assert.equal(list.length, 2);
    assert.equal(list[1].id, "tab-b");
    assert.equal(list.item(0).id, "tab-a");
    assert.equal(list.item(5), null);
    assert.deepEqual(
        [...list].map((element) => element.id),
        ["tab-a", "tab-b"],
    );
    const visited = [];
    list.forEach((element, index) => visited.push(`${index}:${element.id}`));
    assert.deepEqual(visited, ["0:tab-a", "1:tab-b"]);
    const children = doc.querySelector("nav").children;
    assert.equal(Array.isArray(children), false);
    assert.equal(children.length, 2);
    assert.equal(children[0].id, "tab-a");
    assert.equal(children.item(1).id, "tab-b");
    assert.deepEqual(
        Array.from(children, (element) => element.id),
        ["tab-a", "tab-b"],
    );
    ["map", "filter", "find", "some"].forEach((method) => {
        assert.equal(list[method], undefined, `NodeList has no ${method}`);
        assert.equal(children[method], undefined, `HTMLCollection has no ${method}`);
    });
    assert.equal(children.forEach, undefined);
    // Element queries look at descendants only, but the ancestors of a match may be outside the element.
    const tabA = doc.getElementById("tab-a");
    assert.equal(tabA.querySelector("nav .name").textContent, "A");
    assert.equal(tabA.querySelector("button"), null);
    assert.equal(tabA.querySelector(".name").closest("button"), tabA);
    assert.equal(tabA.closest(".category"), tabA);
    assert.equal(tabA.closest("section"), null);
    assert.equal(tabA.parentElement.tagName, "NAV");
    assert.equal(doc.documentElement.parentElement, null);
    assert.throws(() => doc.querySelector("nav > button"), /selector/);
    assert.throws(() => doc.querySelector("button:first-child"), /selector/);
    assert.throws(() => doc.querySelector("[role='tab']"), /selector/);
});

test("popup-dom: attributes, classList, dataset, hidden, tabIndex, value, title and textContent", () => {
    const doc = parseHtml(
        '<html><body><div id="d" class="a b" data-count-for="video" title="t"> x <span>y</span> </div>' +
            '<button id="btn">B</button><input id="in" value="v" /></body></html>',
    );
    const div = doc.getElementById("d");
    assert.equal(div.className, "a b");
    assert.equal(div.classList.contains("b"), true);
    div.classList.add("c");
    div.classList.remove("a");
    assert.equal(div.className, "b c");
    assert.equal(div.classList.toggle("b"), false);
    assert.equal(div.classList.toggle("is-searching", true), true);
    assert.equal(div.classList.toggle("is-searching", true), true);
    assert.equal(div.classList.toggle("c", false), false);
    assert.equal(div.className, "is-searching");
    assert.equal(div.dataset.countFor, "video");
    div.dataset.serviceName = "duet";
    assert.equal(div.getAttribute("data-service-name"), "duet");
    assert.equal(div.title, "t");
    div.title = "u";
    assert.equal(div.getAttribute("title"), "u");
    assert.equal(div.textContent, " x y ");
    assert.equal(div.children.length, 1);
    div.textContent = "new";
    assert.equal(div.textContent, "new");
    assert.equal(div.children.length, 0);
    assert.equal(div.hidden, false);
    div.hidden = true;
    assert.equal(div.getAttribute("hidden"), "");
    div.hidden = false;
    assert.equal(div.hasAttribute("hidden"), false);
    assert.equal(div.tabIndex, -1);
    const button = doc.getElementById("btn");
    assert.equal(button.tabIndex, 0);
    button.tabIndex = -1;
    assert.equal(button.getAttribute("tabindex"), "-1");
    assert.equal(button.tabIndex, -1);
    button.id = "btn2";
    assert.equal(doc.getElementById("btn2"), button);
    const input = doc.getElementById("in");
    assert.equal(input.value, "v");
    input.value = "w";
    assert.equal(input.value, "w");
    assert.equal(input.getAttribute("value"), "v");
    input.setAttribute("aria-invalid", "true");
    assert.equal(input.getAttribute("aria-invalid"), "true");
    input.removeAttribute("aria-invalid");
    assert.equal(input.getAttribute("aria-invalid"), null);
});

test("popup-dom: events bubble to the document, focus sets activeElement, and a checkbox click fires change", () => {
    const doc = parseHtml(
        '<html><body><label for="s"><input type="checkbox" id="s" /></label><button id="b">B</button></body></html>',
    );
    const box = doc.getElementById("s");
    const seen = [];
    const onLabel = (event) => seen.push(`label:${event.type}:${event.target.id}:${event.currentTarget.tagName}`);
    box.closest("label").addEventListener("click", onLabel);
    doc.addEventListener("change", (event) => seen.push(`document:${event.type}:${box.checked}`));
    box.addEventListener("click", () => seen.push(`box:click:${box.checked}`));

    box.click();
    assert.equal(box.checked, true);
    assert.deepEqual(seen, ["box:click:false", "label:click:s:LABEL", "document:change:true"]);

    seen.length = 0;
    box.closest("label").removeEventListener("click", onLabel);
    const stop = (event) => event.preventDefault();
    box.addEventListener("click", stop);
    box.click();
    assert.equal(box.checked, true);
    assert.deepEqual(seen, ["box:click:true"]);
    box.removeEventListener("click", stop);

    const keydown = new FakeEvent("keydown", { key: "ArrowDown" });
    let key = null;
    doc.addEventListener("keydown", (event) => {
        key = event.key;
        event.preventDefault();
    });
    assert.equal(doc.getElementById("b").dispatchEvent(keydown), false);
    assert.equal(key, "ArrowDown");
    assert.equal(keydown.defaultPrevented, true);

    const stopped = new FakeEvent("input");
    let reached = false;
    doc.addEventListener("input", () => (reached = true));
    box.addEventListener("input", (event) => event.stopPropagation());
    box.dispatchEvent(stopped);
    assert.equal(reached, false);

    let loaded = false;
    doc.addEventListener("DOMContentLoaded", () => (loaded = true));
    doc.dispatchEvent(new FakeEvent("DOMContentLoaded"));
    assert.equal(loaded, true);

    assert.equal(doc.activeElement, doc.querySelector("body"));
    doc.getElementById("b").focus();
    assert.equal(doc.activeElement, doc.getElementById("b"));
    assert.throws(() => box.dispatchEvent({ type: "click" }), TypeError);
});

test("popup-dom: focus skips hidden and unfocusable elements; addEventListener takes no options", () => {
    const doc = parseHtml(
        [
            '<html><body><button id="b">B</button>',
            '<section id="panel" hidden><input type="checkbox" id="inside" /></section>',
            '<button id="gone" hidden>G</button><div id="div">D</div><span id="minus" tabindex="-1">M</span>',
            '<a id="link" href="https://example.com/">L</a><a id="bare">A</a>',
            "</body></html>",
        ].join(""),
    );
    const byId = (id) => doc.getElementById(id);
    byId("b").focus();
    ["inside", "gone", "div", "bare"].forEach((id) => {
        byId(id).focus();
        assert.equal(doc.activeElement, byId("b"), `${id} takes no focus`);
    });
    // Script can focus tabindex="-1", as the category tabs need.
    byId("minus").focus();
    assert.equal(doc.activeElement, byId("minus"));
    byId("link").focus();
    assert.equal(doc.activeElement, byId("link"));
    byId("panel").hidden = false;
    byId("inside").focus();
    assert.equal(doc.activeElement, byId("inside"));

    assert.throws(() => byId("b").addEventListener("click", () => {}, { passive: true }), /options/);
    assert.throws(() => byId("b").addEventListener("click", () => {}, false), /options/);
    assert.throws(() => doc.addEventListener("click", () => {}, true), /options/);
});

test("popup-dom: match patterns, the clock and the fake chrome of loadPopup", async () => {
    const tabs = [
        "https://eclass.doshisha.ac.jp/webclass/",
        "http://eclass.doshisha.ac.jp/webclass/course.php/x/",
        "https://eclass.doshisha.ac.jp/",
        "https://duet.doshisha.ac.jp/gakusei/",
        "https://eclass.doshisha.ac.jp.example.com/",
    ];
    const matching = (pattern) => tabs.filter((url) => matchPattern(pattern).test(url));
    assert.deepEqual(matching("*://eclass.doshisha.ac.jp/*"), tabs.slice(0, 3));
    assert.deepEqual(matching("*://eclass.doshisha.ac.jp/webclass/*"), tabs.slice(0, 2));
    assert.deepEqual(matching("*://eclass.doshisha.ac.jp/webclass/course.php*"), [tabs[1]]);
    assert.deepEqual(matching("https://eclass.doshisha.ac.jp/webclass/*"), [tabs[0]]);
    assert.throws(() => matchPattern("<all_urls>"), /pattern/);

    const h = await load({ sendMessageFails: [1] });
    assert.deepEqual(
        (await h.chrome.tabs.query({ url: "*://eclass.doshisha.ac.jp/webclass/course.php*" })).map((tab) => tab.id),
        [2],
    );
    assert.deepEqual(
        (await h.chrome.tabs.query({})).map((tab) => tab.id),
        [1, 2, 3],
    );
    assert.deepEqual(h.calls.query, [{ url: "*://eclass.doshisha.ac.jp/webclass/course.php*" }, {}]);
    const errors = [];
    await assert.rejects(
        h.chrome.tabs.sendMessage(1, { type: "x" }, () => errors.push(h.chrome.runtime.lastError)),
        /Receiving end/,
    );
    await h.chrome.tabs.sendMessage(2, { type: "x" }, () => errors.push(h.chrome.runtime.lastError));
    await h.settle();
    assert.equal(errors.length, 2);
    assert.match(errors[0].message, /Receiving end/);
    assert.equal(errors[1], undefined);
    assert.equal(h.chrome.runtime.lastError, undefined);

    assert.deepEqual(await h.chrome.storage.local.get("deffica:base:coex"), NO_COEX);
    assert.deepEqual(await h.chrome.storage.local.get(["missing"]), {});
    assert.deepEqual(await h.chrome.storage.local.get({ missing: 1 }), { missing: 1 });
    h.storage.failSet = true;
    await assert.rejects(h.chrome.storage.local.set({ a: 1 }), /set failed/);
    assert.equal("a" in h.storage.items, false);

    const fired = [];
    h.window.setTimeout(() => fired.push("b"), 20);
    h.window.setTimeout(() => fired.push("a"), 10);
    const cleared = h.window.setTimeout(() => fired.push("x"), 5);
    h.window.clearTimeout(cleared);
    h.clock.tick(15);
    assert.deepEqual(fired, ["a"]);
    h.clock.tick(5);
    assert.deepEqual(fired, ["a", "b"]);

    const broken = await load({ localStorage: "throw" });
    assert.throws(() => broken.window.localStorage.getItem(CATEGORY_KEY), /localStorage/);
    assert.deepEqual(broken.localStorageItems, {});
});

// COEX-002..005: the categories of a stopped service say why their switches have no effect.
const COEX_KEY = "deffica:base:coex";
const coexOf = (betterDuet, betterEclass = "absent") => ({ [COEX_KEY]: { betterDuet, betterEclass } });
const PANELS = {
    duet: ["panel-protection", "panel-links"],
    eclass: ["panel-video", "panel-files", "panel-top", "panel-course", "panel-appearance", "panel-developer"],
};
const coexNotes = (doc, service) =>
    Array.from(doc.querySelectorAll(".coex-note"))
        .filter((note) => note.closest("section.panel").dataset.service === service)
        .map((note) => ({
            panel: note.closest("section.panel").id,
            text: note.textContent,
            hidden: note.hidden,
        }));
const shown = (service, text) => PANELS[service].map((panel) => ({ panel, text, hidden: false }));
const cleared = (service) => PANELS[service].map((panel) => ({ panel, text: "", hidden: true }));

// The text column of the COEX-005 table.
const SPEC_ROWS = fs.readFileSync(path.join(__dirname, "..", "docs", "spec", "architecture.md"), "utf8").split("\n");
const specText = (id) =>
    SPEC_ROWS.find((row) => row.startsWith(`| NOTICE-${id} |`))
        .split("|")[4]
        .trim();

test("COEX-005: the settings screen shows the texts of the table, per service", async () => {
    for (const [betterDuet, betterEclass, duetId, eclassId] of [
        ["enabled", "enabled", "COEX-1", "COEX-2"],
        ["enabled", "absent", "COEX-1", null],
        ["absent", "enabled", null, "COEX-2"],
        // Only DUET stops while the result is unknown (COEX-001).
        ["unknown", "unknown", "COEX-3", null],
        ["absent", "absent", null, null],
    ]) {
        const h = await load({ local: coexOf(betterDuet, betterEclass) });
        const label = `${betterDuet} ${betterEclass}`;
        const expected = (service, id) => (id ? shown(service, specText(id)) : cleared(service));
        assert.deepEqual(coexNotes(h.document, "duet"), expected("duet", duetId), label);
        assert.deepEqual(coexNotes(h.document, "eclass"), expected("eclass", eclassId), label);
    }
});

test("COEX-005: the DUET texts equal the table", () => {
    for (const id of ["COEX-1", "COEX-3", "COEX-4"]) {
        assert.equal(CORE.NOTICES[id].text, specText(id), id);
    }
});

test("COEX-005: each text names the extension to disable and where", () => {
    for (const [id, name] of [
        ["COEX-1", "BetterDuet"],
        ["COEX-2", "BetterE-class"],
    ]) {
        assert.ok(specText(id).includes(name) && specText(id).includes("chrome://extensions"), id);
    }
});

test("COEX-002, COEX-003: the text sits between the heading and the switches of every category", async () => {
    const h = await load({ local: coexOf("enabled", "enabled") });
    for (const panel of [...PANELS.eclass, ...PANELS.duet]) {
        const classes = Array.from(h.document.getElementById(panel).children).map((child) => child.className);
        assert.deepEqual(classes, ["panel-head", "coex-note", "settings"], panel);
    }
});

test("COEX-002: the switches still save while stopped", async () => {
    const h = await load({ local: coexOf("enabled") });
    await h.toggle("links");
    assert.deepEqual(h.storage.items[DUET_KEY], { protection: true, back: true, links: false });
    assert.deepEqual(h.calls.sendMessage, []);
    assert.deepEqual(h.calls.reload, []);
});

test("COEX-004: the texts follow the result while the settings screen is open", async () => {
    const h = await load({ local: coexOf("enabled", "enabled") });
    const change = async (...states) => {
        await h.chrome.storage.local.set(coexOf(...states));
        await h.settle();
    };
    await change("enabled", "absent");
    assert.deepEqual(coexNotes(h.document, "eclass"), cleared("eclass"));
    assert.deepEqual(coexNotes(h.document, "duet"), shown("duet", specText("COEX-1")));
    await change("absent", "absent");
    assert.deepEqual(coexNotes(h.document, "duet"), cleared("duet"));
    await change("unknown", "enabled");
    assert.deepEqual(coexNotes(h.document, "eclass"), shown("eclass", specText("COEX-2")));
    assert.deepEqual(coexNotes(h.document, "duet"), shown("duet", specText("COEX-3")));
    // Following the result reaches no tab.
    assert.deepEqual(h.calls.reload, []);
    assert.deepEqual(h.calls.sendMessage, []);
});

test("COEX-005: the search never matches the texts", async () => {
    const h = await load({ local: coexOf("enabled", "enabled") });
    for (const query of ["BetterE-class", "BetterDuet", "chrome://extensions"]) {
        const input = h.document.getElementById("settingSearch");
        input.value = query;
        input.dispatchEvent(new FakeEvent("input"));
        assert.deepEqual(visibleSwitches(h.document), [], query);
        assert.equal(h.document.getElementById("searchEmpty").hidden, false, query);
    }
});

test("BASE-002: an e-class switch changes the e-class settings key only", async () => {
    const h = await load({ local: { [DUET_KEY]: { protection: true, back: true, links: true } } });
    const changed = [];
    h.chrome.storage.onChanged.addListener((changes) => changed.push(...Object.keys(changes)));
    await h.toggle("enableDarkMode");
    assert.deepEqual(changed, [ECLASS_KEY]);
});
