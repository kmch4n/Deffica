const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { readPopup, loadPopup } = require("./popup-dom.js");

const RELOAD_NOTE = "切り替えると、開いている e-class のページを再読み込みします";
const POPUP_DIR = path.join(__dirname, "..", "extension", "popup");
const ECLASS_KEY = "deffica:eclass:settings";
const COEX_KEY = "deffica:base:coex";
const ABSENT = { betterDuet: "absent", betterEclass: "absent" };
const ALL_ECLASS = "*://eclass.doshisha.ac.jp/*";

// ECORE-001's table of items and defaults.
const DEFAULTS = {
    enableVideoAutoAdvance: false,
    enableVideoMute: false,
    enableVideoMergeDownload: false,
    enableDirectDownload: true,
    enableNewTab: true,
    enableAttachmentTab: true,
    preventMessagePopup: true,
    enableDeadlineHighlight: true,
    hideSaturday: false,
    hide67thPeriod: false,
    enableTocSidebar: true,
    enableDarkMode: false,
    debugMode: false,
};

// The settings screen with neither original extension enabled, unless coex says otherwise (null: no key at all).
function load({ coex = ABSENT, local = {}, ...options } = {}) {
    return loadPopup({ ...options, local: coex === null ? local : { [COEX_KEY]: coex, ...local } });
}

function assertNoTab(h, label) {
    assert.deepEqual(h.calls.query, [], `${label}: query`);
    assert.deepEqual(h.calls.reload, [], `${label}: reload`);
    assert.deepEqual(h.calls.sendMessage, [], `${label}: sendMessage`);
}

// The texts of one switch inside a category panel; a missing element reads as null.
function switchTexts(doc, category, id) {
    const label = doc.querySelector(`#panel-${category} label[for="${id}"]`);
    assert.ok(label, `${id} is in the ${category} panel`);
    const text = (selector) => {
        const element = label.querySelector(selector);
        return element ? element.textContent : null;
    };
    return { name: text(".setting-name"), desc: text(".setting-desc"), note: text(".setting-note") };
}

test("ECORE-002: the e-class categories, in order, with their switches in order", () => {
    const doc = readPopup();
    const expected = [
        ["video", ["enableVideoAutoAdvance", "enableVideoMute", "enableVideoMergeDownload"]],
        ["files", ["enableDirectDownload", "enableNewTab", "enableAttachmentTab", "preventMessagePopup"]],
        ["top", ["enableDeadlineHighlight", "hideSaturday", "hide67thPeriod"]],
        ["course", ["enableTocSidebar"]],
        ["appearance", ["enableDarkMode"]],
        ["developer", ["debugMode"]],
    ];
    const tabs = doc.querySelectorAll('.category[role="tab"][data-service="eclass"]');
    assert.deepEqual(
        Array.from(tabs, (tab) => tab.dataset.category),
        expected.map(([category]) => category),
    );
    expected.forEach(([category, ids]) => {
        const panel = doc.querySelector(`section.panel[data-category="${category}"]`);
        assert.equal(panel.dataset.service, "eclass", category);
        assert.deepEqual(
            Array.from(panel.querySelectorAll("input.switch"), (input) => input.id),
            ids,
        );
    });
});

test("ECORE-002: category names, summaries and the debugMode texts are exact", () => {
    const doc = readPopup();
    const categories = [
        ["video", "動画", "教材ページの動画の再生と保存"],
        ["files", "ファイル・リンク", "レポートや添付ファイル、メッセージの開き方と保存"],
        ["top", "トップページ", "科目一覧の締切と時間割表の表示"],
        ["course", "コース", "各科目のコースページの表示"],
        ["appearance", "外観", "e-class 全体の見た目"],
        ["developer", "開発者向け", "不具合を調べるときの設定"],
    ];
    categories.forEach(([category, name, summary]) => {
        assert.equal(doc.querySelector(`#tab-${category} .category-name`).textContent, name);
        assert.equal(doc.querySelector(`#panel-${category} .panel-title`).textContent, name);
        assert.equal(doc.querySelector(`#panel-${category} .panel-summary`).textContent, summary);
    });
    assert.deepEqual(switchTexts(doc, "developer", "debugMode"), {
        name: "デバッグモード",
        desc: "コンソールに詳細なデバッグ情報を表示します",
        note: null,
    });
});

test("VIDEO-001: the three video switch texts", () => {
    const doc = readPopup();
    assert.deepEqual(switchTexts(doc, "video", "enableVideoAutoAdvance"), {
        name: "教材の動画を連続再生",
        desc: "動画が終わったら次の節へ進み、続けて再生します",
        note: null,
    });
    assert.deepEqual(switchTexts(doc, "video", "enableVideoMute"), {
        name: "教材の動画をミュートで再生",
        desc: "動画を常に消音で始めます。字幕で視聴するときに便利です",
        note: null,
    });
    assert.deepEqual(switchTexts(doc, "video", "enableVideoMergeDownload"), {
        name: "全動画の結合保存ボタンを表示",
        desc: "動画が複数ある教材の目次に、全動画を1つのMP4に結合して保存するボタンを追加します",
        note: null,
    });
});

test("FILE-001: the three file switch texts", () => {
    const doc = readPopup();
    assert.deepEqual(switchTexts(doc, "files", "enableDirectDownload"), {
        name: "ダウンロードボタンを表示",
        desc: "教材や添付ファイルにダウンロード・保存ボタンを追加します",
        note: RELOAD_NOTE,
    });
    assert.deepEqual(switchTexts(doc, "files", "enableNewTab"), {
        name: "レポートを新しいタブで開く",
        desc: "レポート一覧のファイルを現在の画面から離れずに開きます",
        note: RELOAD_NOTE,
    });
    assert.deepEqual(switchTexts(doc, "files", "enableAttachmentTab"), {
        name: "添付ファイルを新しいタブで開く",
        desc: "添付ファイルの小さな別ウインドウ表示を新しいタブに置き換えます",
        note: RELOAD_NOTE,
    });
});

test("MSG-001: the message switch text", () => {
    assert.deepEqual(switchTexts(readPopup(), "files", "preventMessagePopup"), {
        name: "メッセージのポップアップを抑止",
        desc: "メッセージ画面を小さな別ウインドウではなく通常のタブで開きます",
        note: RELOAD_NOTE,
    });
});

test("DUE-001: the deadline switch text", () => {
    assert.deepEqual(switchTexts(readPopup(), "top", "enableDeadlineHighlight"), {
        name: "締切の強調表示",
        desc: "締切が近い課題を強調し、トップページに一覧表示します",
        note: RELOAD_NOTE,
    });
});

test("TOP-001: the two timetable switch texts", () => {
    const doc = readPopup();
    assert.deepEqual(switchTexts(doc, "top", "hideSaturday"), {
        name: "土曜日を非表示",
        desc: "時間割表の土曜日列を非表示にします",
        note: null,
    });
    assert.deepEqual(switchTexts(doc, "top", "hide67thPeriod"), {
        name: "6・7限を非表示",
        desc: "時間割表の6限と7限の行を非表示にします",
        note: null,
    });
});

test("PAGE-001: the table-of-contents switch text", () => {
    assert.deepEqual(switchTexts(readPopup(), "course", "enableTocSidebar"), {
        name: "目次を表示",
        desc: "コースページの左の列（タイムラインの下）に目次を表示します",
        note: "切り替えると、開いているコースページを再読み込みします",
    });
});

test("LOOK-001: the dark mode switch text", () => {
    const doc = readPopup();
    const label = doc.querySelector('#panel-appearance label[for="enableDarkMode"]');
    const name = label.querySelector(".setting-name");
    const tag = name.querySelector(".tag");
    assert.equal(tag.textContent, "Beta");
    assert.equal(name.textContent.replace(tag.textContent, "").trim(), "ダークモード");
    const texts = switchTexts(doc, "appearance", "enableDarkMode");
    assert.equal(texts.desc, "e-classをダークテーマで表示します");
    assert.equal(texts.note, null);
});

// The e-class switches at work (ECORE-001..003, UI-003, COEX-003).

test("ECORE-001, ECORE-002: an empty storage shows every e-class switch at its default", async () => {
    const h = await load();
    const shown = {};
    Object.keys(DEFAULTS).forEach((id) => {
        shown[id] = h.document.getElementById(id).checked;
    });
    assert.deepEqual(shown, DEFAULTS);
    assert.equal(h.storage.sets.length, 0);
});

test("ECORE-001: toggling hideSaturday keeps the stored enableDarkMode", async () => {
    const h = await load({ local: { [ECLASS_KEY]: { enableDarkMode: true } } });
    assert.equal(h.document.getElementById("enableDarkMode").checked, true);
    await h.toggle("hideSaturday");
    assert.deepEqual(h.storage.items[ECLASS_KEY], { enableDarkMode: true, hideSaturday: true });
});

test("ECORE-002: the stored category appearance is restored", async () => {
    const h = await load({ localStorage: { "deffica:base:popupCategory": "appearance" } });
    const tab = h.document.getElementById("tab-appearance");
    assert.equal(tab.getAttribute("aria-selected"), "true");
    assert.equal(tab.tabIndex, 0);
    assert.equal(h.document.getElementById("panel-appearance").hidden, false);
    assert.equal(h.document.getElementById("panel-video").hidden, true);
});

test("ECORE-003: enableNewTab reloads every e-class tab once", async () => {
    const h = await load();
    await h.toggle("enableNewTab");
    assert.equal(h.storage.items[ECLASS_KEY].enableNewTab, false);
    assert.deepEqual(h.calls.query, [{ url: ALL_ECLASS }]);
    assert.deepEqual(h.calls.reload, [1, 2]);
    assert.deepEqual(h.calls.sendMessage, []);
});

test("ECORE-003: the five reload items reload e-class tabs only", async () => {
    for (const id of [
        "enableAttachmentTab",
        "enableDirectDownload",
        "preventMessagePopup",
        "enableDeadlineHighlight",
    ]) {
        const h = await load();
        await h.toggle(id);
        assert.deepEqual(h.calls.query, [{ url: ALL_ECLASS }], id);
        assert.deepEqual(h.calls.reload, [1, 2], id);
        assert.deepEqual(h.calls.sendMessage, [], id);
    }
});

test("ECORE-003: enableTocSidebar reloads course pages only", async () => {
    const h = await load();
    await h.toggle("enableTocSidebar");
    assert.deepEqual(h.calls.query, [{ url: "*://eclass.doshisha.ac.jp/webclass/course.php*" }]);
    assert.deepEqual(h.calls.reload, [2]);
});

test("ECORE-003: enableDarkMode sends the dark mode message and reloads nothing", async () => {
    const h = await load();
    await h.toggle("enableDarkMode");
    const message = { type: "eclass:darkModeSettingChanged", settings: { enableDarkMode: true } };
    assert.deepEqual(h.calls.query, [{ url: ALL_ECLASS }]);
    assert.deepEqual(h.calls.sendMessage, [
        { tabId: 1, message },
        { tabId: 2, message },
    ]);
    assert.deepEqual(h.calls.reload, []);
});

test("ECORE-003: hideSaturday sends both schedule values", async () => {
    const h = await load();
    await h.toggle("hideSaturday");
    const message = {
        type: "eclass:scheduleSettingsChanged",
        settings: { hideSaturday: true, hide67thPeriod: false },
    };
    assert.deepEqual(h.calls.query, [{ url: "*://eclass.doshisha.ac.jp/webclass/*" }]);
    assert.deepEqual(h.calls.sendMessage, [
        { tabId: 1, message },
        { tabId: 2, message },
    ]);
    assert.deepEqual(h.calls.reload, []);
});

test("ECORE-003, VIDEO-001: the video switches and debugMode touch no tab", async () => {
    for (const id of ["enableVideoAutoAdvance", "enableVideoMute", "enableVideoMergeDownload", "debugMode"]) {
        const h = await load();
        await h.toggle(id);
        assert.equal(h.storage.items[ECLASS_KEY][id], true, id);
        assertNoTab(h, id);
    }
});

test("ECORE-003: a failed save reaches no tab", async () => {
    const h = await load();
    h.storage.failSet = true;
    await h.toggle("enableNewTab");
    assert.equal(h.document.getElementById("enableNewTab").checked, true);
    assert.deepEqual(h.calls.query, []);
    assert.deepEqual(h.calls.reload, []);
});

test("ECORE-003: a failed message does not stop the next one or show an error", async () => {
    const h = await load({ sendMessageFails: [1] });
    await h.toggle("enableDarkMode");
    assert.deepEqual(
        h.calls.sendMessage.map((call) => call.tabId),
        [1, 2],
    );
    assert.equal(h.document.getElementById("status").textContent, "");
    assert.equal(h.document.getElementById("enableDarkMode").getAttribute("aria-invalid"), null);
});

test("ECORE-003: nothing reaches the tabs while BetterE-class is enabled", async () => {
    const h = await load({ coex: { betterDuet: "absent", betterEclass: "enabled" } });
    for (const id of ["enableNewTab", "enableDarkMode", "hideSaturday"]) {
        await h.toggle(id);
        assert.equal(h.storage.items[ECLASS_KEY][id], !DEFAULTS[id], id);
        assertNoTab(h, id);
    }
});

test("ECORE-003: an unknown or missing detection result does not stop it", async () => {
    for (const coex of [{ betterDuet: "absent", betterEclass: "unknown" }, null]) {
        const h = await load({ coex });
        await h.toggle("enableNewTab");
        assert.deepEqual(h.calls.reload, [1, 2], JSON.stringify(coex));
    }
});

test("ECORE-003: a failed detection read does not stop it", async () => {
    const h = await load();
    const get = h.chrome.storage.local.get;
    let refused = 0;
    // Only the detection result fails to read; the settings keys read as before.
    h.chrome.storage.local.get = (keys) => {
        const asked = typeof keys === "string" ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys || {});
        if (!asked.includes(COEX_KEY)) return get(keys);
        refused++;
        return Promise.reject(new Error("coex read failed"));
    };
    await h.toggle("enableNewTab");
    assert.equal(refused, 1);
    assert.equal(h.storage.items[ECLASS_KEY].enableNewTab, false);
    assert.deepEqual(h.calls.reload, [1, 2]);
    assert.equal(h.document.getElementById("status").textContent, "");
    assert.equal(h.document.getElementById("enableNewTab").getAttribute("aria-invalid"), null);
});

test("ECORE-003: every tabs.query in the popup names an e-class url", () => {
    const files = fs.readdirSync(POPUP_DIR).filter((name) => name.endsWith(".js"));
    assert.ok(files.length > 0);
    let total = 0;
    files.forEach((name) => {
        const source = fs.readFileSync(path.join(POPUP_DIR, name), "utf8");
        const calls = source.split("chrome.tabs.query(").length - 1;
        const urls = Array.from(source.matchAll(/chrome\.tabs\.query\(\{\s*url:\s*"([^"]+)"/g), (match) => match[1]);
        assert.equal(urls.length, calls, name);
        urls.forEach((url) => assert.ok(url.startsWith("*://eclass.doshisha.ac.jp/"), `${name}: ${url}`));
        total += calls;
    });
    assert.equal(total, 4);
});

// Ported from BetterE-class tests/debug-settings.test.js:31-36.
test("ECORE-003: no textbook-only reload for debugMode", () => {
    const source = fs.readFileSync(path.join(POPUP_DIR, "popup.js"), "utf8");
    assert.doesNotMatch(source, /reloadTextbookPages/);
    assert.doesNotMatch(source, /txtbk_\*\.php/);
});
