const assert = require("node:assert/strict");
const test = require("node:test");
const { createPage, createFrames, load } = require("./eclass-dom");

const SETTINGS_KEY = "deffica:eclass:settings";
const ORIGIN = "https://eclass.doshisha.ac.jp";
const CHAPTER_URL = `${ORIGIN}/webclass/txtbk_show_chapter.php`;
const CONTENTS = "/webclass/data/course01/";
const PDF_URL = `${ORIGIN}${CONTENTS}sample.pdf`;
const SECTION_1_URL = `${ORIGIN}${CONTENTS}〇〇演習.pdf`;
const SECTION_2_URL = `${ORIGIN}${CONTENTS}〇〇資料.pdf`;
const COMMON = ["base/coex-reader.js", "eclass/utils/settings.js"];
const PANEL_PARTS = [
    ...COMMON,
    "eclass/utils/icons.js",
    "eclass/utils/controls.js",
    "eclass/textbook-panel.js",
    "eclass/utils/duet-guard.js",
];
const CHAPTER_SCRIPTS = [...PANEL_PARTS, "eclass/textbook-chapter-buttons.js"];
const EXTRACTOR = [...COMMON, "eclass/textbook-loadit-extractor.js"];
const DUET_REASON = "DUET の URL のため、保存もプレビューもしませんでした。";
const NO_PAGE = "ページ情報が取得できませんでした。";
const NO_URL = "ファイルURLが取得できませんでした。";
const STREAM_ONLY = "この動画はストリーミング配信のため、動画ファイルとしてダウンロードできません。";
const PREVIEW_PDF_ONLY = "プレビューはPDFファイルのみ対応しています";

const fileLink = (name) =>
    `<a href="file_down.php?file_name=${name}" onclick="filedownload(1); return false;">file</a>`;

// The chapter frame: one row and one text_urls entry per file; an empty name is a section without a file.
function chapterHtml({ files = ["〇〇演習.pdf", "〇〇資料.pdf"], cells = [] } = {}) {
    const rows = files.map(
        (file, index) =>
            `<tr${index === 0 ? ' class="bkkhaki"' : ""} data-page="${index + 1}"><td>第${index + 1}節</td>` +
            `<td><span>〇〇演習</span></td><td></td><td>${cells[index] || ""}</td></tr>`,
    );
    const textUrls = Object.fromEntries(files.map((file, index) => [index + 1, `loadit.php?file=${file}`]));
    const data = JSON.stringify({ contents_url: CONTENTS, text_urls: textUrls });
    return (
        `<div><table id="TOCLayout"><tbody>${rows.join("")}</tbody></table></div>` +
        `<script id="json-data" type="application/json">${data}</script>`
    );
}

async function chapter(options, { settings = {}, scripts = CHAPTER_SCRIPTS } = {}) {
    const page = createPage(chapterHtml(options), { url: CHAPTER_URL });
    page.storage.items[SETTINGS_KEY] = settings;
    page.runtime.respond = () => ({ success: true });
    load(page, scripts);
    await page.flush();
    return page;
}

const panels = (page) => [...page.document.querySelectorAll("#dfe-textbook-panel")];
const part = (page, role) => panels(page)[0].querySelector(`[data-dfe-role="${role}"]`);
const panelButtons = (page) => [...part(page, "current").querySelectorAll("button")];
const panelButton = (page, label) => panelButtons(page).find((button) => button.textContent === label);
const rows = (page) => [...page.document.querySelectorAll("#TOCLayout tr[data-page]")];

// What e-class does when the reader moves to another section: the highlight class moves to its row.
function moveTo(page, number) {
    rows(page).forEach((row) => row.classList.remove("bkkhaki"));
    if (number) rows(page)[number - 1].classList.add("bkkhaki");
}

async function press(page, label) {
    panelButton(page, label).click();
    await page.flush();
}

// The role and the text of the panel's message, or null while there is none.
function messageOf(page) {
    const message = part(page, "message");
    return message.hidden ? null : [message.getAttribute("role"), message.textContent];
}

const pdfUrlMessage = { source: "__deffica_eclass", type: "pdfUrl", url: PDF_URL, filename: "sample.pdf" };

test("FILE-007: one panel before the table with three buttons", async () => {
    const page = await chapter();
    const check = () => {
        const [panel] = panels(page);
        assert.equal(panels(page).length, 1);
        assert.equal(page.document.getElementById("TOCLayout").previousElementSibling, panel);
        assert.equal(panel.getAttribute("aria-label"), "Deffica: 教材の操作");
        assert.equal(panel.hidden, false);
        assert.equal(part(page, "current").hidden, false);
        assert.deepEqual(
            panelButtons(page).map((button) => [button.textContent, button.title]),
            [
                ["保存", "この節の資料をダウンロードします"],
                ["保存先", "保存先と名前を選んで保存します"],
                ["表示", "新しいタブでプレビューします"],
            ],
        );
    };

    check();
    assert.equal(part(page, "current").querySelector("p").textContent, "第1節 〇〇演習");

    moveTo(page, 2);
    await page.advance(100);
    check();
    assert.equal(part(page, "current").querySelector("p").textContent, "第2節 〇〇演習");
});

test("FILE-007: moving to a section without a file hides the upper part after 100 ms", async () => {
    const page = await chapter({ files: ["〇〇演習.pdf", ""] });

    moveTo(page, 2);
    await page.advance(99);
    assert.equal(part(page, "current").hidden, false);

    await page.advance(1);
    assert.equal(part(page, "current").hidden, true);
    assert.equal(panels(page)[0].hidden, true);
});

test("FILE-007: save sends the built url and name with rejectStreamManifest", async () => {
    const page = await chapter();

    await press(page, "保存");

    assert.deepEqual(page.runtime.sent, [
        { type: "eclass:downloadDirect", url: SECTION_1_URL, filename: "〇〇演習.pdf", rejectStreamManifest: true },
    ]);
    assert.equal(messageOf(page), null);
});

test("FILE-007: a docx attachment is saved and preview is disabled without a message", async () => {
    const page = await chapter({ cells: [fileLink("sample.docx")] });
    const preview = panelButton(page, "表示");
    assert.equal(preview.getAttribute("aria-disabled"), "true");
    assert.equal(preview.title, PREVIEW_PDF_ONLY);

    await press(page, "表示");
    assert.deepEqual(page.runtime.sent, []);
    assert.equal(messageOf(page), null);

    await press(page, "保存");
    assert.deepEqual(page.runtime.sent, [
        {
            type: "eclass:downloadDirect",
            url: `${ORIGIN}/webclass/file_down.php?file_name=sample.docx`,
            filename: "sample.docx",
            rejectStreamManifest: true,
        },
    ]);
});

test("FILE-007: an error response shows as an alert in the panel", async () => {
    const page = await chapter();
    page.runtime.respond = () => ({ error: DUET_REASON });

    await press(page, "保存");

    assert.deepEqual(messageOf(page), ["alert", `ダウンロードエラー: ${DUET_REASON}`]);
    await page.advance(60000);
    assert.deepEqual(messageOf(page), ["alert", `ダウンロードエラー: ${DUET_REASON}`]);
});

test("FILE-007: save-as sends downloadWithDialog and its error starts with 保存エラー", async () => {
    const page = await chapter();
    page.runtime.respond = () => ({ error: "Invalid filename" });

    await press(page, "保存先");

    assert.deepEqual(page.runtime.sent, [
        { type: "eclass:downloadWithDialog", url: SECTION_1_URL, filename: "〇〇演習.pdf", rejectStreamManifest: true },
    ]);
    assert.deepEqual(messageOf(page), ["alert", "保存エラー: Invalid filename"]);
});

test("FILE-007: preview sends previewFile and its error starts with プレビューエラー", async () => {
    const page = await chapter();
    page.runtime.respond = () => ({ error: "Invalid filename" });

    await press(page, "表示");
    assert.deepEqual(messageOf(page), ["alert", "プレビューエラー: Invalid filename"]);

    page.deliver({ data: pdfUrlMessage, origin: ORIGIN });
    await press(page, "表示");

    assert.deepEqual(page.runtime.sent, [
        { type: "eclass:previewFile", url: SECTION_1_URL, filename: "document.pdf" },
        { type: "eclass:previewFile", url: PDF_URL, filename: "sample.pdf" },
    ]);

    // The attachment gives the name when nothing was received, and its URL comes before a received one.
    const attached = await chapter({ cells: [fileLink("attached.pdf")] });
    const url = `${ORIGIN}/webclass/file_down.php?file_name=attached.pdf`;
    await press(attached, "表示");
    attached.deliver({ data: pdfUrlMessage, origin: ORIGIN });
    await press(attached, "表示");
    assert.deepEqual(attached.runtime.sent, [
        { type: "eclass:previewFile", url, filename: "attached.pdf" },
        // As ported, the received name wins even though the URL is the attachment's.
        { type: "eclass:previewFile", url, filename: "sample.pdf" },
    ]);
});

test("FILE-007: a streamOnly answer shows the streaming message", async () => {
    const page = await chapter();
    page.runtime.respond = () => ({ streamOnly: true });
    for (const label of ["保存", "保存先"]) {
        page.window.DefficaEclass.textbookPanel.clearMessage();
        await press(page, label);
        assert.deepEqual(messageOf(page), ["alert", STREAM_ONLY], label);
    }

    // A stream list is not sent at all: it goes to the video part (VIDEO-002), and without it the panel says so.
    const video = await chapter({ files: ["a.m3u8"] });
    await press(video, "保存");
    assert.deepEqual(video.runtime.sent, []);
    assert.deepEqual(messageOf(video), ["alert", STREAM_ONLY]);

    const calls = [];
    video.window.DefficaEclass.textbookPanel.clearMessage();
    video.window.DefficaEclass.textbookVideo = {
        downloadPage: (number, options) => calls.push([number, options.saveAs]),
    };
    await press(video, "保存");
    await press(video, "保存先");
    assert.deepEqual(calls, [
        ["1", false],
        ["1", true],
    ]);
    assert.equal(messageOf(video), null);
    assert.deepEqual(video.runtime.sent, []);
});

test("FILE-007: without page data or a file url the panel says so", async () => {
    // No row is highlighted and the JSON names no page, so the section is unknown.
    const unknown = await chapter();
    moveTo(unknown, null);
    await unknown.advance(100);
    for (const label of ["保存", "保存先"]) {
        unknown.window.DefficaEclass.textbookPanel.clearMessage();
        await press(unknown, label);
        assert.deepEqual(messageOf(unknown), ["alert", NO_PAGE], label);
    }
    assert.deepEqual(unknown.runtime.sent, []);

    // In the 100 ms before the panel is rebuilt, the buttons already act for the section without a file.
    for (const label of ["保存", "保存先"]) {
        const empty = await chapter({ files: ["〇〇演習.pdf", ""] });
        moveTo(empty, 2);
        await press(empty, label);
        assert.deepEqual(messageOf(empty), ["alert", NO_URL], label);
        assert.deepEqual(empty.runtime.sent, [], label);
    }
});

test("FILE-007: moving to another section drops the received pdf url", async () => {
    const page = await chapter();
    page.deliver({ data: pdfUrlMessage, origin: ORIGIN });
    await press(page, "保存");

    moveTo(page, 2);
    await page.advance(100);
    await press(page, "保存");

    assert.deepEqual(
        page.runtime.sent.map(({ url, filename }) => [url, filename]),
        [
            [PDF_URL, "sample.pdf"],
            [SECTION_2_URL, "〇〇資料.pdf"],
        ],
    );
});

test("FILE-007: with both switches off there is no panel", async () => {
    // Two video sections, so that the merge button would make a panel of its own.
    const options = { files: ["a.m3u8", "b.m3u8"] };
    const scripts = [...PANEL_PARTS, "eclass/textbook-video-download.js", "eclass/textbook-chapter-buttons.js"];

    const merge = await chapter(options, {
        scripts,
        settings: { enableDirectDownload: false, enableVideoMergeDownload: true },
    });
    assert.equal(panels(merge).length, 1);
    assert.equal(part(merge, "current").hidden, true);
    assert.deepEqual(panelButtons(merge), []);
    assert.equal(part(merge, "merge").hidden, false);

    const off = await chapter(options, {
        scripts,
        settings: { enableDirectDownload: false, enableVideoMergeDownload: false },
    });
    moveTo(off, 2);
    await off.advance(100);
    assert.deepEqual(panels(off), []);
});

test("FILE-007: the panel shows for actions, progress and messages", async () => {
    const page = createPage(chapterHtml(), { url: CHAPTER_URL });
    load(page, PANEL_PARTS);
    const api = page.window.DefficaEclass.textbookPanel;
    const button = () => api.createButton({ icon: "download", label: "保存", onClick: () => {} });
    const shown = (role) => {
        assert.equal(panels(page)[0].hidden, false, role);
        assert.equal(part(page, role).hidden, false, role);
    };

    api.setCurrentActions("第1節", [button()]);
    shown("current");
    api.setCurrentActions(null, []);
    assert.equal(panels(page)[0].hidden, true);

    api.setMergeAction(button());
    shown("merge");
    api.setMergeAction(null);
    assert.equal(panels(page)[0].hidden, true);

    api.showProgress({ ratio: 0.5, text: "取得中" });
    shown("progress");
    api.hideProgress();
    assert.equal(panels(page)[0].hidden, true);

    api.showMessage("success", "保存しました");
    shown("message");
    assert.deepEqual(messageOf(page), ["status", "保存しました"]);
    await page.advance(4999);
    shown("message");
    await page.advance(1);
    assert.equal(panels(page)[0].hidden, true);

    api.showMessage("error", "失敗しました");
    await page.advance(60000);
    shown("message");
    api.clearMessage();
    assert.equal(panels(page)[0].hidden, true);
});

const SENT_LINK = `<a href="${PDF_URL}" target="_blank">別ウィンドウ</a>`;
const PROVIDE_URL = "loadit.php?action=providePDF&file=course01%2Fsample.pdf";

function textbookTree(content, { withChapter = true, url = PROVIDE_URL } = {}) {
    const chapterFrame = { name: "webclass_chapter", url: "txtbk_show_chapter.php", html: chapterHtml() };
    return createFrames({
        url: `${ORIGIN}/webclass/txtbk_frame.php`,
        html: "",
        frames: [
            { name: "title", url: "title.php", html: "" },
            ...(withChapter ? [chapterFrame] : []),
            { name: "webclass_content", url, html: content },
        ],
    });
}

const sentPost = (url, filename) => ({
    from: "webclass_content",
    to: "webclass_chapter",
    data: { source: "__deffica_eclass", type: "pdfUrl", url, filename },
    targetOrigin: "*",
    delivered: true,
});

test("FILE-007: the providePDF page posts its link once to the chapter frame, and nothing without that frame", async () => {
    const tree = textbookTree(SENT_LINK);
    tree.load("webclass_content", EXTRACTOR);
    await tree.advance(5000);
    assert.deepEqual(tree.top.posts, [sentPost(PDF_URL, "sample.pdf")]);

    const quiz = textbookTree(SENT_LINK, { withChapter: false });
    quiz.load("webclass_content", EXTRACTOR);
    await quiz.advance(5000);
    assert.deepEqual(quiz.top.posts, []);
});

test("FILE-007: without a link the providePDF page posts its own url, after retries at 500 and 1500 ms", async () => {
    const own = textbookTree("", { url: "loadit.php?action=providePDF&file=course01%2Fnotes.docx" });
    own.load("webclass_content", EXTRACTOR);
    await own.flush();
    const [post] = own.top.posts;
    assert.equal(own.top.posts.length, 1);
    assert.equal(post.data.url, own.frame("webclass_content").window.location.href);
    assert.equal(post.data.filename, "notes.docx");

    // Neither a link nor a file parameter: the link that appears later is found by a retry, if in time.
    for (const [appearsAt, sentAt] of [
        [200, 500],
        [600, 1500],
        [1600, null],
    ]) {
        const tree = textbookTree('<div id="late"></div>', { url: "loadit.php?action=providePDF" });
        tree.load("webclass_content", EXTRACTOR);
        await tree.advance(appearsAt);
        const link = tree.frame("webclass_content").document.createElement("a");
        link.href = PDF_URL;
        link.target = "_blank";
        tree.frame("webclass_content").document.getElementById("late").append(link);

        await tree.advance((sentAt ?? 5000) - 1 - appearsAt);
        assert.deepEqual(tree.top.posts, [], `link at ${appearsAt}`);
        await tree.advance(1);
        assert.deepEqual(tree.top.posts, sentAt ? [sentPost(PDF_URL, "sample.pdf")] : [], `link at ${appearsAt}`);
    }
});

test("ECORE-005: a marked pdfUrl from the e-class origin is used, other origins and the BetterE-class form are not", async () => {
    const page = await chapter();

    page.deliver({ data: pdfUrlMessage, origin: "https://example.com" });
    page.deliver({ data: { type: "betterEclass_pdfUrl", url: PDF_URL, filename: "sample.pdf" }, origin: ORIGIN });
    page.deliver({ data: { type: "pdfUrl", url: PDF_URL, filename: "sample.pdf" }, origin: ORIGIN });
    page.deliver({ data: { ...pdfUrlMessage, source: "better-eclass" }, origin: ORIGIN });
    page.deliver({ data: { ...pdfUrlMessage, type: "quizPdfUrl" }, origin: ORIGIN });
    await press(page, "保存");
    page.deliver({ data: pdfUrlMessage, origin: ORIGIN });
    await press(page, "保存");

    assert.deepEqual(
        page.runtime.sent.map(({ url, filename }) => [url, filename]),
        [
            [SECTION_1_URL, "〇〇演習.pdf"],
            [PDF_URL, "sample.pdf"],
        ],
    );
});

test("ECORE-005: the chapter frame uses the pdfUrl that the providePDF frame posts", async () => {
    const tree = textbookTree(SENT_LINK);
    const page = tree.frame("webclass_chapter");
    page.runtime.respond = () => ({ success: true });
    tree.load("webclass_chapter", CHAPTER_SCRIPTS);
    tree.load("webclass_content", EXTRACTOR);
    await tree.flush();

    await press(page, "保存");

    assert.deepEqual(page.runtime.sent, [
        { type: "eclass:downloadDirect", url: PDF_URL, filename: "sample.pdf", rejectStreamManifest: true },
    ]);
});

const rowGroups = (page) => [...page.document.querySelectorAll(".dfe-attachment-btns")];
const rowButtons = (page) => [...rowGroups(page)[0].querySelectorAll("button")];
const ROW_URL = `${ORIGIN}/webclass/file_down.php?file_name=sample.pdf`;

test("FILE-008: a row gets one group of icon buttons and its link opens in a new tab", async () => {
    // The tab switch of attachment links does not apply to the table of contents (Q-FILE-2).
    const page = createPage(`${chapterHtml({ cells: [fileLink("sample.pdf")] })}<p>${fileLink("outside.pdf")}</p>`, {
        url: CHAPTER_URL,
    });
    page.storage.items[SETTINGS_KEY] = { enableAttachmentTab: false };
    const popups = [];
    page.window.filedownload = () => popups.push("popup");
    load(page, CHAPTER_SCRIPTS);
    await page.flush();

    const check = () => {
        const links = [...page.document.querySelectorAll('a[href*="file_down.php"]')];
        assert.equal(links.length, 2);
        links.forEach((link) => {
            assert.equal(link.target, "_blank");
            assert.equal(link.hasAttribute("onclick"), false);
        });
        const [group] = rowGroups(page);
        assert.equal(rowGroups(page).length, 1);
        assert.equal(links[0].parentElement.childNodes.at(-1), group);
        assert.equal(group.getAttribute("role"), "group");
        assert.equal(group.getAttribute("aria-label"), "sample.pdf");
        assert.deepEqual(
            rowButtons(page).map((button) => [button.getAttribute("aria-label"), button.textContent]),
            [
                ["sample.pdfをダウンロード", ""],
                ["sample.pdfを保存先を選んで保存", ""],
                ["sample.pdfをプレビュー", ""],
            ],
        );
    };
    check();

    moveTo(page, 2);
    await page.advance(100);
    check();

    page.document.querySelector("#TOCLayout a").click();
    assert.deepEqual(popups, []);
    assert.deepEqual(
        page.linkClicks.map(({ href, target }) => [href, target]),
        [[ROW_URL, "_blank"]],
    );
});

test("FILE-008: download sends the absolute url, shows busy, then the error on the button", async () => {
    const page = await chapter({ cells: [fileLink("sample.pdf")] });
    const [save] = rowButtons(page);
    const label = "sample.pdfをダウンロード";
    page.runtime.respond = () => ({ error: DUET_REASON });

    save.click();
    assert.equal(save.getAttribute("aria-busy"), "true");
    save.click();
    await page.flush();

    assert.deepEqual(page.runtime.sent, [{ type: "eclass:downloadDirect", url: ROW_URL, filename: "sample.pdf" }]);
    assert.equal(save.hasAttribute("aria-busy"), false);
    assert.equal(save.dataset.dfeState, "error");
    assert.equal(save.title, `できませんでした: ${DUET_REASON}`);
    await page.advance(3000);
    assert.equal(save.dataset.dfeState, undefined);

    page.runtime.respond = () => ({ success: true, downloadId: 1 });
    save.click();
    await page.flush();
    assert.equal(save.hasAttribute("aria-busy"), false);
    assert.equal(save.dataset.dfeState, undefined);
    assert.equal(save.title, label);

    // The worker cannot be reached, and the extension was reloaded under the page.
    page.runtime.respond = null;
    save.click();
    await page.flush();
    assert.equal(save.title, "できませんでした: Could not establish connection. Receiving end does not exist.");

    page.runtime.respond = () => {
        throw new Error("Extension context invalidated.");
    };
    save.click();
    await page.flush();
    assert.equal(save.title, "できませんでした: Extension context invalidated.");
    assert.equal(save.dataset.dfeState, "error");
});

test("FILE-008: save-as and preview send their own messages and show the error the same way", async () => {
    // Preview is offered for every file type (Q-FILE-3).
    const page = await chapter({ cells: [fileLink("sample.docx")] });
    const [, saveAs, preview] = rowButtons(page);
    page.runtime.respond = () => ({ error: "Invalid filename" });

    for (const button of [saveAs, preview]) {
        button.click();
        assert.equal(button.getAttribute("aria-busy"), "true");
        await page.flush();
        assert.equal(button.title, "できませんでした: Invalid filename");
        assert.equal(button.dataset.dfeState, "error");
    }

    const url = `${ORIGIN}/webclass/file_down.php?file_name=sample.docx`;
    assert.deepEqual(page.runtime.sent, [
        { type: "eclass:downloadWithDialog", url, filename: "sample.docx" },
        { type: "eclass:previewFile", url, filename: "sample.docx" },
    ]);
});

test("FILE-008: with the switch off no button and onclick stays", async () => {
    const page = createPage(chapterHtml({ cells: [fileLink("sample.pdf")] }), { url: CHAPTER_URL });
    page.storage.items[SETTINGS_KEY] = { enableDirectDownload: false };
    const popups = [];
    page.window.filedownload = () => popups.push("popup");
    load(page, CHAPTER_SCRIPTS);
    await page.flush();
    const link = page.document.querySelector("#TOCLayout a");

    assert.deepEqual(rowGroups(page), []);
    assert.equal(link.hasAttribute("onclick"), true);
    assert.equal(link.hasAttribute("target"), false);
    link.click();
    assert.deepEqual(popups, ["popup"]);
});
