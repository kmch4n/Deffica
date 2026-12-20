const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const { createPage, createFrames, load } = require("./eclass-dom");

const SETTINGS_KEY = "deffica:eclass:settings";
const ORIGIN = "https://eclass.doshisha.ac.jp";
const TEXT_URL = `${ORIGIN}/webclass/txtbk_show_text.php?id=1`;
const QUIZ_URL = `${ORIGIN}/webclass/qstn_frame.php`;
const PDF_URL = `${ORIGIN}/webclass/data/course01/sample.pdf`;
const OPENER = [
    "base/coex-reader.js",
    "eclass/utils/settings.js",
    "eclass/utils/icons.js",
    "eclass/utils/controls.js",
    "eclass/utils/duet-guard.js",
    "eclass/attachment-opener.js",
];
const DUET_REASON = "DUET の URL のため、保存もプレビューもしませんでした。";
const UNREADABLE_REASON = "URL を読み取れなかったため、保存もプレビューもしませんでした。";

const ATTACHMENT =
    '<a href="file_down.php?file_name=sample.pdf" onclick="filedownload(1); return false;">attachment</a>';
const cell = (content) => `<table><tbody><tr><td id="cell">${content}</td></tr></tbody></table>`;
const directLink = (href) => `<a href="${href}" target="_blank">open</a>`;
const ALL_LINKS = [
    cell(ATTACHMENT),
    `<div id="direct">${directLink("data/course01/direct.pdf")}<span>note</span></div>`,
    '<div id="loadit"><a href="loadit.php?file=course01/loaded.pdf">loadit</a></div>',
].join("");

// The script looks for the links 100 ms after the page is ready.
async function openerPage(html, settings = {}) {
    const page = createPage(html, { url: TEXT_URL });
    page.storage.items[SETTINGS_KEY] = settings;
    page.window.filedownload = () => {};
    // Everything succeeds by default, so that a call that must not happen shows as a call, not as an error.
    page.network.respond = () => ({ body: "pdf" });
    page.runtime.respond = () => ({ success: true });
    load(page, OPENER);
    await page.advance(150);
    return page;
}

const groups = (page) => [...page.document.querySelectorAll(".dfe-file-actions")];
const names = (page) => groups(page).map((group) => group.getAttribute("aria-label"));
const buttons = (group) => [...group.querySelectorAll("button")];

test("FILE-005: each link type gets one group in its place, also when the script runs twice", async () => {
    // With the tab switch off the attachment link keeps onclick, so the second run sees it again.
    const page = await openerPage(ALL_LINKS, { enableAttachmentTab: false });
    const { document } = page;
    const inPlace = () => {
        const attachment = document.getElementById("cell").childNodes.at(-1);
        const direct = document.querySelector("#direct a").nextElementSibling;
        const loadit = document.getElementById("loadit").childNodes.at(-1);
        assert.deepEqual(groups(page), [attachment, direct, loadit]);
        assert.deepEqual(names(page), ["sample.pdf", "direct.pdf", "loaded.pdf"]);
    };

    inPlace();
    for (const group of groups(page)) {
        assert.equal(group.getAttribute("role"), "group");
        const name = group.getAttribute("aria-label");
        assert.deepEqual(
            buttons(group).map((button) => [button.getAttribute("aria-label"), button.title]),
            [
                ["ダウンロード", `${name} をダウンロードします`],
                ["保存先を選ぶ", "保存先と名前を選んで保存します"],
                ["プレビュー", "新しいタブでプレビューします"],
            ],
        );
    }

    load(page, ["eclass/attachment-opener.js"]);
    await page.advance(150);
    inPlace();
});

test("FILE-005: no group on a frameset frame or a txt loadit link, and SAMPLE.PDF gets one", async () => {
    const frameset = await openerPage(
        '<html><head></head><frameset><frame src="loadit.php?file=sample.pdf"></frameset></html>',
    );
    assert.equal(frameset.document.querySelectorAll("frame").length, 1);
    assert.deepEqual(groups(frameset), []);

    const page = createPage(
        [
            '<div><a href="loadit.php?file=sample.txt">txt</a></div>',
            '<div><a href="loadit.php?file=course01/SAMPLE.PDF">pdf</a></div>',
            '<div id="redirect"></div>',
        ].join(""),
        { url: TEXT_URL },
    );
    const redirect = page.document.createElement("a");
    redirect.setAttribute("href", "loadit.php?action=redirect&file=external.pdf");
    page.document.getElementById("redirect").append(redirect);
    load(page, OPENER);
    await page.advance(150);

    assert.deepEqual(names(page), ["SAMPLE.PDF"]);
});

test("FILE-005: a pdf attachment with target=_blank gets two groups only with the tab switch on", async () => {
    const link =
        '<a href="file_down.php?file_name=sample.pdf" target="_blank" onclick="filedownload(1)">attachment</a>';
    const followed = cell(`${link}<span>note</span>`);

    for (const [html, settings, count] of [
        [followed, {}, 2],
        [cell(link), {}, 1],
        [followed, { enableAttachmentTab: false }, 1],
        [cell(link), { enableAttachmentTab: false }, 1],
    ]) {
        const page = await openerPage(html, settings);
        const label = `${html} ${JSON.stringify(settings)}`;

        assert.equal(groups(page).length, count, label);
        assert.equal(page.document.getElementById("cell").childNodes.at(-1), groups(page).at(-1), label);
        if (count === 2) {
            assert.equal(page.document.querySelector("a").nextElementSibling, groups(page)[0], label);
        }
    }
});

test("FILE-005: with the switch off no group is added", async () => {
    const page = await openerPage(ALL_LINKS, { enableDirectDownload: false });

    // The attachment link shows that the script did run.
    assert.equal(page.document.querySelector("#cell a").hasAttribute("onclick"), false);
    assert.deepEqual(groups(page), []);
});

test("FILE-005: a pdf frame outside a frameset gets floating buttons without preview, and none with the switch off", async () => {
    const html = `<div id="holder"><frame src="loadit.php?file=course01/sample.pdf"></div>${cell(ATTACHMENT)}`;
    const framed = (page) => [...page.document.getElementById("holder").querySelectorAll(".dfe-file-actions")];

    const page = await openerPage(html);
    const [group] = framed(page);
    assert.equal(framed(page).length, 1);
    assert.equal(group.classList.contains("dfe-file-actions--floating"), true);
    assert.equal(group.getAttribute("aria-label"), "sample.pdf");
    assert.deepEqual(
        buttons(group).map((button) => button.getAttribute("aria-label")),
        ["ダウンロード", "保存先を選ぶ"],
    );
    assert.equal(page.document.getElementById("holder").style.position, "relative");

    const off = await openerPage(html, { enableDirectDownload: false });
    assert.equal(off.document.querySelector("#cell a").hasAttribute("onclick"), false);
    assert.deepEqual(framed(off), []);
    assert.equal(off.document.getElementById("holder").hasAttribute("style"), false);
});

test("FILE-005: an intermediate link is sent to the worker and nothing is fetched", async () => {
    const page = await openerPage(cell(ATTACHMENT));
    const [save] = buttons(groups(page)[0]);

    save.click();
    assert.equal(save.getAttribute("aria-busy"), "true");
    save.click();
    await page.flush();

    assert.deepEqual(page.runtime.sent, [
        {
            type: "eclass:downloadDirect",
            url: `${ORIGIN}/webclass/file_down.php?file_name=sample.pdf`,
            filename: "sample.pdf",
        },
    ]);
    assert.deepEqual(page.network.calls, []);
    assert.equal(save.hasAttribute("aria-busy"), false);
    assert.equal(save.title, "sample.pdf をダウンロードします");
});

test("FILE-005: a direct link is fetched with credentials and clicked with its file name, a 404 shows on the button", async () => {
    const page = await openerPage(directLink(PDF_URL));
    const [save] = buttons(groups(page)[0]);

    save.click();
    await page.flush();

    assert.deepEqual(page.network.calls, [{ url: PDF_URL, options: { credentials: "include" } }]);
    assert.deepEqual(page.linkClicks, [
        { href: `blob:${ORIGIN}/1`, download: "sample.pdf", target: "", connected: true },
    ]);
    assert.equal(page.objectUrls.created[0].blob.content, "pdf");
    await page.advance(100);
    assert.deepEqual(page.objectUrls.revoked, [`blob:${ORIGIN}/1`]);
    assert.equal(page.document.querySelectorAll("a").length, 1);
    assert.deepEqual(page.runtime.sent, []);

    page.network.respond = () => ({ status: 404 });
    save.click();
    await page.flush();

    assert.equal(save.title, "できませんでした: HTTP 404");
    assert.equal(save.dataset.dfeState, "error");
    assert.equal(page.linkClicks.length, 1);
    await page.advance(3000);
    assert.equal(save.dataset.dfeState, undefined);

    page.network.respond = () => {
        throw new Error("Failed to fetch");
    };
    save.click();
    await page.flush();

    assert.equal(save.title, "できませんでした: Failed to fetch");
});

test("FILE-005: an error from the worker shows on the button", async () => {
    const page = await openerPage(directLink(PDF_URL));
    const [, saveAs, preview] = buttons(groups(page)[0]);

    page.runtime.respond = () => ({ error: "Invalid filename" });
    saveAs.click();
    await page.flush();
    assert.equal(saveAs.title, "できませんでした: Invalid filename");
    assert.equal(saveAs.dataset.dfeState, "error");

    page.runtime.lastError = "The message port closed before a response was received.";
    preview.click();
    await page.flush();
    assert.equal(preview.title, `できませんでした: ${page.runtime.lastError}`);

    assert.deepEqual(page.runtime.sent, [
        { type: "eclass:downloadWithDialog", url: PDF_URL, filename: "sample.pdf" },
        { type: "eclass:previewFile", url: PDF_URL, filename: "sample.pdf" },
    ]);
    assert.deepEqual(page.network.calls, []);
});

test("ECORE-008: a direct DUET link reaches neither fetch nor the worker", async () => {
    for (const href of [
        "https://duet.doshisha.ac.jp/gakusei/sample.pdf",
        "HTTP://DUET.doshisha.ac.jp:8080/sample.pdf",
        "https://duet.doshisha.ac.jp./sample.pdf",
    ]) {
        const page = await openerPage(directLink(href));
        const [save] = buttons(groups(page)[0]);

        save.click();
        await page.flush();

        assert.deepEqual(page.network.calls, [], href);
        assert.deepEqual(page.runtime.sent, [], href);
        assert.deepEqual(page.linkClicks, [], href);
        assert.equal(save.title, `できませんでした: ${DUET_REASON}`, href);
        assert.equal(save.dataset.dfeState, "error", href);
    }

    // A URL that cannot be read gives the same text on all three buttons.
    const page = await openerPage(directLink("http://[x.pdf"));
    for (const button of buttons(groups(page)[0])) {
        button.click();
        await page.flush();
        assert.equal(button.title, `できませんでした: ${UNREADABLE_REASON}`, button.getAttribute("aria-label"));
    }
    assert.deepEqual(page.network.calls, []);
    assert.deepEqual(page.runtime.sent, []);
    assert.deepEqual(page.linkClicks, []);
});

const SIDEBAR = [
    '<table align="CENTER"><tbody>',
    '<tr><td id="q1">Q.1</td></tr><tr><td id="q2">Q.2</td></tr>',
    "</tbody></table>",
].join("");

function quizTree(question, settings = {}) {
    const tree = createFrames(
        {
            url: QUIZ_URL,
            html: "",
            frames: [
                { name: "question", url: "dqstn_question.php", html: question },
                { name: "answer", url: "dqstn_answer.php", html: "" },
                { name: "button", url: "dqstn_button.php", html: SIDEBAR },
            ],
        },
        { storage: { [SETTINGS_KEY]: settings } },
    );
    tree.load("question", OPENER);
    tree.load("button", OPENER);
    return tree;
}

const sidebarRows = (tree) => [...tree.frame("button").document.querySelectorAll("tr")];

test("FILE-006: the question frame hides its link and the button frame gets one labelled group", async () => {
    const tree = quizTree(directLink(PDF_URL));
    await tree.advance(150);

    assert.equal(tree.frame("question").document.querySelector("a").getClientRects().length, 0);
    assert.deepEqual(groups(tree.frame("question")), []);
    const rows = sidebarRows(tree);
    const [group] = groups(tree.frame("button"));
    assert.equal(groups(tree.frame("button")).length, 1);
    assert.equal(rows.length, 3);
    assert.equal(rows[1].querySelector(".dfe-file-actions"), group);
    assert.equal(rows[1].querySelector("td").getAttribute("colspan"), "2");
    assert.equal(group.getAttribute("aria-label"), "sample.pdf");
    assert.deepEqual(
        buttons(group).map((button) => button.textContent),
        ["ダウンロード", "保存先を選ぶ", "プレビュー"],
    );
});

test("FILE-006: several pdf links give one group, and the text around each link is blanked", async () => {
    const second = `${ORIGIN}/webclass/data/course01/second.pdf`;
    const tree = quizTree(`<p>before ${directLink(PDF_URL)} after</p><p>before ${directLink(second)} after</p>`);
    await tree.advance(150);

    const { document } = tree.frame("question");
    for (const paragraph of document.querySelectorAll("p")) {
        assert.equal(paragraph.textContent, "open");
        assert.equal(paragraph.querySelector("a").getClientRects().length, 0);
    }
    assert.equal(tree.top.posts.length, 2);
    assert.deepEqual(names(tree.frame("button")), ["sample.pdf"]);
});

test("FILE-006: a marked message from another origin, or an unmarked one, adds nothing", async () => {
    const tree = quizTree("");
    await tree.advance(150);
    const button = tree.frame("button");
    const message = { source: "__deffica_eclass", type: "quizPdfUrl", url: PDF_URL, filename: "sample.pdf" };

    button.deliver({ data: message, origin: "https://example.com" });
    button.deliver({ data: { type: "quizPdfUrl", url: PDF_URL, filename: "sample.pdf" }, origin: ORIGIN });
    button.deliver({ data: { ...message, type: "betterEclass_quizPdfUrl" }, origin: ORIGIN });
    await tree.flush();
    assert.deepEqual(groups(button), []);

    // The same message with the right origin shows that the listener is there.
    button.deliver({ data: message, origin: ORIGIN });
    await tree.flush();
    assert.equal(groups(button).length, 1);
});

test("FILE-006: the listener is there before the question frame posts", async () => {
    const tree = quizTree(directLink(PDF_URL));
    // Both frames have finished the coexistence check and read the settings; no timer has run.
    await tree.flush();

    assert.equal(tree.frame("button").windowListeners.get("message")?.length, 1);
    assert.deepEqual(tree.top.posts, []);

    await tree.advance(150);
    assert.deepEqual(
        tree.top.posts.map((post) => [post.data.type, post.delivered]),
        [["quizPdfUrl", true]],
    );
    assert.equal(groups(tree.frame("button")).length, 1);
});

test("FILE-013: fetch appears once in the content scripts of this document, after the DUET check", () => {
    const calls = [
        "content.js",
        "attachment-opener.js",
        "textbook-panel.js",
        "textbook-chapter-buttons.js",
        "textbook-loadit-extractor.js",
        "quiz-attachment-buttons.js",
    ].flatMap((file) => {
        const source = fs.readFileSync(`extension/eclass/${file}`, "utf8");
        return Array.from(source.matchAll(/\bfetch\s*\(/g), (match) => ({ file, source, index: match.index }));
    });

    assert.deepEqual(
        calls.map(({ file }) => file),
        ["attachment-opener.js"],
    );
    // Between the intermediate page branch and the fetch, the same URL is checked and a refusal returns.
    const [{ source, index }] = calls;
    const before = source.slice(0, index);
    const branch = before.lastIndexOf("needsHtmlExtraction(absoluteUrl)");
    assert.ok(branch >= 0);
    assert.match(
        before.slice(branch),
        /const refused = refusalReason\(absoluteUrl\);\s*if \(refused\) return refused;/,
    );
    assert.match(source, /function refusalReason\(url\) \{\s*return DefficaEclass\.duetGuard\.refusalReason\(/);
});
