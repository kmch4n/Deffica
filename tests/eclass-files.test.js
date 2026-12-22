const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const { createPage, createFrames, load } = require("./eclass-dom");

const SETTINGS_KEY = "deffica:eclass:settings";
const REPORTS_URL = "https://eclass.doshisha.ac.jp/webclass/course.php/101/my-reports?view=1";
const TEXT_URL = "https://eclass.doshisha.ac.jp/webclass/txtbk_show_text.php?id=1";
const QUIZ_URL = "https://eclass.doshisha.ac.jp/webclass/qstn_frame.php";
const PDF_URL = "https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf";
const CONTENT = ["base/coex-reader.js", "eclass/utils/settings.js", "eclass/content.js"];
// The save buttons need the last three parts when the download switch is on.
const OPENER = [
    "base/coex-reader.js",
    "eclass/utils/settings.js",
    "eclass/utils/icons.js",
    "eclass/utils/controls.js",
    "eclass/utils/duet-guard.js",
    "eclass/attachment-opener.js",
];

test("FILE-002: rule 1 removes Content-Disposition on submitted reports", () => {
    const rules = JSON.parse(fs.readFileSync("extension/eclass/rules.json", "utf8"));
    const rule = rules.find(({ id }) => id === 1);

    assert.equal(rule.priority, 1);
    assert.deepEqual(rule.action, {
        type: "modifyHeaders",
        responseHeaders: [{ header: "Content-Disposition", operation: "remove" }],
    });
    assert.deepEqual(rule.condition, {
        urlFilter: "eclass.doshisha.ac.jp/webclass/course.php/*/my-reports*",
        resourceTypes: ["main_frame", "sub_frame"],
    });
});

const FILE_LINKS = [
    '<a id="download" href="/webclass/course.php/101/my-reports/download?id=1">report</a>',
    '<a id="pdf" href="sample.pdf">pdf</a>',
];
// The second logout and script links, and "#top" on this page's "?view=1", would count as files without the
// exclusions.
const OTHER_LINKS = [
    '<a id="logout" href="/webclass/logout/">logout</a>',
    '<a id="logout-query" href="/webclass/logout/?file=1">logout</a>',
    '<a id="top" href="#top">top</a>',
    '<a id="script" href="javascript:void(0)">script</a>',
    '<a id="script-file" href="javascript:x.pdf">script</a>',
];
const COURSE_LINK = '<a id="course" href="/webclass/course.php/101/" target="_blank">course</a>';

function reportsPage(settings = {}) {
    const page = createPage([...FILE_LINKS, ...OTHER_LINKS, COURSE_LINK].join(""), { url: REPORTS_URL });
    page.storage.items[SETTINGS_KEY] = settings;
    load(page, CONTENT);
    return page;
}

const attributes = (page, id) => {
    const link = page.document.getElementById(id);
    return [link.getAttribute("target"), link.getAttribute("rel")];
};
const NEW_TAB = ["_blank", "noopener"];
const UNTOUCHED = [null, null];

function append(page, parent, tag, values) {
    const element = page.document.createElement(tag);
    Object.entries(values).forEach(([name, value]) => element.setAttribute(name, value));
    parent.append(element);
    return element;
}

test("FILE-003: file links get target=_blank and rel=noopener, logout and in-page links do not", async () => {
    const page = reportsPage();
    await page.flush();

    for (const id of ["download", "pdf"]) assert.deepEqual(attributes(page, id), NEW_TAB, id);
    for (const id of ["logout", "logout-query", "top", "script", "script-file"]) {
        assert.deepEqual(attributes(page, id), UNTOUCHED, id);
    }
});

test("FILE-003: with the switch off no file link changes, and course links lose target=_blank either way", async () => {
    for (const enableNewTab of [true, false]) {
        const page = reportsPage({ enableNewTab });
        await page.flush();

        assert.deepEqual(attributes(page, "course"), UNTOUCHED, String(enableNewTab));
        for (const id of ["download", "pdf"]) {
            assert.deepEqual(attributes(page, id), enableNewTab ? NEW_TAB : UNTOUCHED, `${id} ${enableNewTab}`);
        }
    }
});

test("FILE-003: links present when the check finishes and links added later are both handled", async () => {
    const page = reportsPage();
    const { body } = page.document;
    // The scripts are still waiting for the coexistence result here.
    append(page, body, "a", { id: "early", href: "sample.zip" });
    await page.flush();
    assert.deepEqual(attributes(page, "early"), NEW_TAB);

    append(page, body, "a", { id: "later", href: "sample.docx" });
    const list = append(page, body, "div", {});
    append(page, list, "a", { id: "nested", href: "sample.xlsx" });
    page.document.getElementById("logout").setAttribute("href", "sample.txt");
    await page.flush();

    for (const id of ["later", "nested", "logout"]) assert.deepEqual(attributes(page, id), NEW_TAB, id);
});

const ATTACHMENT =
    '<a href="file_down.php?file_name=sample.pdf" onclick="filedownload(1); return false;">attachment</a>';

async function attachmentPage(settings = {}) {
    const page = createPage(ATTACHMENT, { url: TEXT_URL });
    page.storage.items[SETTINGS_KEY] = settings;
    page.downloads = 0;
    page.window.filedownload = () => {
        page.downloads += 1;
    };
    load(page, OPENER);
    // The script looks for the links 100 ms after the page is ready.
    await page.advance(150);
    return page;
}

test("FILE-004: a filedownload link opens in a new tab and loses onclick", async () => {
    const page = await attachmentPage();
    const link = page.document.querySelector("a");

    link.click();
    await page.flush();

    assert.deepEqual(page.opened, [["file_down.php?file_name=sample.pdf", "_blank", "noopener,noreferrer"]]);
    assert.equal(page.downloads, 0);
    assert.equal(link.hasAttribute("onclick"), false);
    assert.deepEqual(page.linkClicks, []);
});

test("FILE-004: with the switch off the link keeps its onclick", async () => {
    const page = await attachmentPage({ enableAttachmentTab: false });
    const link = page.document.querySelector("a");

    link.click();
    await page.flush();

    assert.equal(link.getAttribute("onclick"), "filedownload(1); return false;");
    assert.equal(page.downloads, 1);
    assert.deepEqual(page.opened, []);
});

test("FILE-006: with the switch off the quiz PDF link stays visible and nothing is posted", async () => {
    // The attachment link shows that the script did run in this frame.
    const question = `<p>before <a href="${PDF_URL}" target="_blank">open</a> after</p>${ATTACHMENT}`;
    const tree = createFrames(
        {
            url: QUIZ_URL,
            html: "",
            frames: [
                { name: "question", url: "dqstn_question.php", html: question },
                { name: "answer", url: "dqstn_answer.php", html: "" },
                { name: "button", url: "dqstn_button.php", html: '<table align="CENTER"><tbody></tbody></table>' },
            ],
        },
        { storage: { [SETTINGS_KEY]: { enableDirectDownload: false } } },
    );
    tree.load("question", OPENER);
    tree.load("button", OPENER);
    const { document } = tree.frame("question");
    const paragraph = document.querySelector("p");
    const before = paragraph.innerHTML;
    await tree.advance(150);

    assert.equal(document.querySelector('a[href*="file_down.php"]').hasAttribute("onclick"), false);
    assert.equal(paragraph.querySelector("a").getClientRects().length, 1);
    assert.equal(paragraph.innerHTML, before);
    assert.deepEqual(tree.top.posts, []);
});
