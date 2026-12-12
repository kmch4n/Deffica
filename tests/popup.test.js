const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const CORE = require("../extension/duet/core.js");
const { FakeEvent, parseHtml, readPopup } = require("./popup-dom.js");

const EXTENSION_ROOT = path.join(__dirname, "..", "extension");
const POPUP_CSS = path.join(EXTENSION_ROOT, "popup", "popup.css");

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
        if (child.classList.contains("category-heading")) service = child.dataset.service;
        else assert.equal(child.dataset.service, service, child.id);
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
