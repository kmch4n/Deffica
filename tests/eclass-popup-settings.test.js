const assert = require("node:assert/strict");
const test = require("node:test");

const { readPopup } = require("./popup-dom.js");

const RELOAD_NOTE = "切り替えると、開いている e-class のページを再読み込みします";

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
