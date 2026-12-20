const assert = require("node:assert/strict");
const test = require("node:test");
const { createFrames, load } = require("./eclass-dom");

const SETTINGS_KEY = "deffica:eclass:settings";
const ORIGIN = "https://eclass.doshisha.ac.jp";
const SCRIPT = "eclass/quiz-attachment-buttons.js";
const SCRIPTS = [
    "base/coex-reader.js",
    "eclass/utils/settings.js",
    "eclass/utils/icons.js",
    "eclass/utils/controls.js",
    SCRIPT,
];
const STARTED = "[Deffica] Quiz attachment buttons script initialized";
const DUET_REASON = "DUET の URL のため、保存もプレビューもしませんでした。";

const attachment = (href) => `<a href="${href}" target="download">attachment</a>`;
const paragraph = (href) => `<p>${attachment(href)}</p>`;
const SAMPLE = paragraph("file_down.php?file_name=sample.pdf");

const answerFrame = (html) => ({ name: "answer", url: "dqstn_answer.php", html });
const questionFrame = (html) => ({ name: "question", url: "dqstn_question.php", html });
const BUTTON_FRAME = { name: "button", url: "dqstn_button.php", html: "" };

// The manifest loads the script in every frame of a quiz page; it picks its own frame.
async function openQuiz(frames, { storage, scripts = SCRIPTS } = {}) {
    const tree = createFrames({ url: `${ORIGIN}/webclass/qstn_frame.php`, html: "", frames }, { storage });
    load(tree.top, scripts);
    for (const { name } of frames) tree.load(name, scripts);
    await tree.flush();
    return tree;
}

const groups = (frame) => [...frame.document.querySelectorAll(".dfe-attachment-btns")];
const buttons = (frame) => [...frame.document.querySelectorAll(".dfe-attachment-btns button")];
// Nodes are compared as booleans and counts: a failing comparison of the nodes themselves takes minutes to print.
// Without this, a frame without buttons could just be one where the script never got going.
const started = (frame) => frame.logs.some(([, message]) => message === STARTED);

function addLink(frame, href = "file_down.php?file_name=late.pdf") {
    const link = frame.document.createElement("a");
    link.setAttribute("href", href);
    link.setAttribute("target", "download");
    frame.document.body.append(link);
    return link;
}

test("FILE-009: two buttons follow the answer frame link, once", async () => {
    // The last two links miss one of the two conditions each.
    const tree = await openQuiz([
        answerFrame(
            SAMPLE +
                '<p><a href="file_down.php?file_name=other.pdf">no target</a></p>' +
                '<p><a href="other.php?file_name=other.pdf" target="download">other page</a></p>',
        ),
        BUTTON_FRAME,
    ]);
    const answer = tree.frame("answer");

    const [group] = groups(answer);
    assert.equal(groups(answer).length, 1);
    assert.equal(answer.document.querySelector("a").nextElementSibling === group, true);
    assert.deepEqual(
        buttons(answer).map((button) => [button.getAttribute("aria-label"), button.title]),
        [
            ["保存", "sample.pdf をダウンロードします"],
            ["保存先を選んで保存", "保存先と名前を選んで保存します"],
        ],
    );

    tree.load("answer", [SCRIPT]);
    await tree.flush();
    assert.equal(groups(answer).length, 1);

    // The page had a link when it was read, so nothing watches for more.
    const late = addLink(answer);
    await tree.flush();
    assert.equal(late.nextElementSibling === null, true);
});

test("FILE-009: each button sends its message with the absolute URL and the decoded file name", async () => {
    const tree = await openQuiz([
        answerFrame(
            [
                "file_down.php?file_name=%E3%80%87%E3%80%87.pdf",
                "/webclass/file_down.php?file_name=100%25.pdf",
                "https://files.example.test/file_down.php?id=1",
            ]
                .map(paragraph)
                .join(""),
        ),
        BUTTON_FRAME,
    ]);
    const answer = tree.frame("answer");
    answer.runtime.respond = () => ({ success: true });

    for (const button of buttons(answer)) button.click();
    await tree.flush();

    const files = [
        [`${ORIGIN}/webclass/file_down.php?file_name=%E3%80%87%E3%80%87.pdf`, "〇〇.pdf"],
        [`${ORIGIN}/webclass/file_down.php?file_name=100%25.pdf`, "100%.pdf"],
        ["https://files.example.test/file_down.php?id=1", "download"],
    ];
    assert.deepEqual(
        answer.runtime.sent,
        files.flatMap(([url, filename]) =>
            ["eclass:downloadDirect", "eclass:downloadWithDialog"].map((type) => ({ type, url, filename })),
        ),
    );
});

test("FILE-009: none without a button frame or in the question frame, and with the switch off they still appear", async () => {
    const full = await openQuiz([questionFrame(SAMPLE), answerFrame(SAMPLE), BUTTON_FRAME]);
    assert.equal(groups(full.frame("answer")).length, 1);
    assert.equal(started(full.frame("question")), true);
    assert.equal(groups(full.frame("question")).length, 0);

    const noButton = await openQuiz([questionFrame(""), answerFrame(SAMPLE)]);
    assert.equal(started(noButton.frame("answer")), true);
    assert.equal(groups(noButton.frame("answer")).length, 0);

    // A parent that throws when touched.
    const blocked = createFrames({
        url: `${ORIGIN}/webclass/qstn_frame.php`,
        html: "",
        frames: [answerFrame(SAMPLE), BUTTON_FRAME],
    });
    blocked.frame("answer").window.parent = {
        get frames() {
            throw new Error("cross-origin");
        },
    };
    blocked.load("answer", SCRIPTS);
    await blocked.flush();
    assert.equal(started(blocked.frame("answer")), true);
    assert.equal(groups(blocked.frame("answer")).length, 0);

    const bare = await openQuiz([answerFrame(SAMPLE), BUTTON_FRAME], {
        scripts: SCRIPTS.filter((file) => file !== "eclass/utils/controls.js"),
    });
    assert.equal(started(bare.frame("answer")), true);
    assert.equal(groups(bare.frame("answer")).length, 0);

    const off = await openQuiz([answerFrame(SAMPLE), BUTTON_FRAME], {
        storage: { [SETTINGS_KEY]: { enableDirectDownload: false } },
    });
    assert.equal(groups(off.frame("answer")).length, 1);
});

test("FILE-009: an error response shows in the button title", async () => {
    const tree = await openQuiz([answerFrame(SAMPLE), BUTTON_FRAME]);
    const answer = tree.frame("answer");
    const [save, saveAs] = buttons(answer);
    answer.runtime.respond = () => ({ error: DUET_REASON });

    save.click();
    assert.equal(save.getAttribute("aria-busy"), "true");
    save.click();
    assert.equal(answer.runtime.sent.length, 1);
    await tree.flush();
    assert.equal(save.hasAttribute("aria-busy"), false);
    assert.equal(save.dataset.dfeState, "error");
    assert.equal(save.title, `保存できませんでした: ${DUET_REASON}`);

    answer.runtime.lastError = "The message port closed before a response was received.";
    saveAs.click();
    await tree.flush();
    assert.equal(saveAs.dataset.dfeState, "error");
    assert.equal(saveAs.title, `保存できませんでした: ${answer.runtime.lastError}`);

    // A success returns the button to idle.
    answer.runtime.lastError = null;
    answer.runtime.respond = () => ({ success: true, downloadId: 1 });
    save.click();
    assert.equal(save.getAttribute("aria-busy"), "true");
    await tree.flush();
    assert.equal(save.hasAttribute("aria-busy"), false);
    assert.equal(save.dataset.dfeState, undefined);
});

test("FILE-009: a link added after 1 s gets buttons, after 11 s it does not", async () => {
    // A tree each: the watch also ends with the first link that gets buttons.
    const early = await openQuiz([answerFrame(""), BUTTON_FRAME]);
    await early.advance(1000);
    const link = addLink(early.frame("answer"));
    await early.flush();
    assert.equal(link.nextElementSibling?.classList.contains("dfe-attachment-btns"), true);
    assert.equal(buttons(early.frame("answer")).length, 2);

    const second = addLink(early.frame("answer"));
    await early.flush();
    assert.equal(second.nextElementSibling === null, true);

    const late = await openQuiz([answerFrame(""), BUTTON_FRAME]);
    await late.advance(11000);
    addLink(late.frame("answer"));
    await late.advance(1000);
    assert.equal(started(late.frame("answer")), true);
    assert.equal(groups(late.frame("answer")).length, 0);
});
