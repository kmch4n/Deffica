const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { createFrames, createPage, load } = require("./eclass-dom");

const ORIGIN = "https://eclass.doshisha.ac.jp";
const SHARED = [
    "base/coex-reader.js",
    "eclass/utils/icons.js",
    "eclass/utils/controls.js",
    "eclass/utils/quiz-text.js",
];
const COPY = "eclass/quiz-copy-button.js";
const CONTROLLER = "eclass/quiz-export-controller.js";
const EXPORT = "eclass/quiz-export-all.js";
const SCRIPTS = [...SHARED, COPY, CONTROLLER, EXPORT];

const CHECK_ICON = "M20 6 9 17l-5-5";

// The prompt and options of the QUIZ-001 acceptance criteria.
const QUESTION = '<div class="question previewPlace"><p>　〇〇について、</p><p>正しいものを選びなさい。  </p></div>';
const option = (number, text) =>
    `<tr><td class="prefix"><label>${number}</label></td><td class="option-label"><label>${text}</label></td></tr>`;
const ANSWER = `<table class="seloptions"><tbody>${option(1, "〇〇は△△である")}${option(2, "〇〇は□□である")}</tbody></table>`;
const COPIED = "　〇〇について、\n正しいものを選びなさい。\n1 〇〇は△△である\n2 〇〇は□□である";

// The left column: one button per question, the one of the showing question disabled.
const pageButton = (number, showing) =>
    `<input type="button" name="page_num" value="${number}" onclick="setpage(${number})"` +
    `${number === showing ? ' disabled=""' : ""} />`;
const pageButtons = (count, showing) => {
    const buttons = Array.from({ length: count }, (_, index) => pageButton(index + 1, showing));
    return `<table><tbody><tr><td>${buttons.join("")}</td></tr></tbody></table>`;
};
const BUTTONS = pageButtons(3, 1);

const questionFrame = (html = QUESTION) => ({ name: "question", url: "dqstn_question.php", html });
const answerFrame = (html = ANSWER) => ({ name: "answer", url: "dqstn_answer.php", html });
const buttonFrame = (html = BUTTONS) => ({ name: "button", url: "dqstn_button.php", html });
const quizFrames = () => [questionFrame(), answerFrame(), buttonFrame()];
// A frame that only holds other frames; no quiz script has anything to do in it.
const wrapper = (name, frames) => ({ name, html: "", frames });

const quizTree = (frames = quizFrames(), page = "qstn_frame.php") =>
    createFrames({ url: `${ORIGIN}/webclass/${page}`, html: "", frames });

// The manifest loads every quiz script in every frame; each script picks its own frame.
async function openQuiz(frames = quizFrames(), { page, names = ["question", "answer", "button"] } = {}) {
    const tree = quizTree(frames, page);
    load(tree.top, SCRIPTS);
    for (const name of names) tree.load(name, SCRIPTS);
    await tree.flush();
    return tree;
}

const all = (frame, selector) => Array.from(frame.document.querySelectorAll(selector));
const iconPath = (button) => button.querySelector("path").getAttribute("d");

// ---- QUIZ-001 ----

const copyButton = (tree) => tree.frame("question").document.querySelector(".dfe-quiz-copy-btn");
const copyMessage = (tree) => tree.frame("question").document.querySelector(".dfe-message");
const writes = (tree) => tree.frame("question").clipboard.writes;

async function pressCopy(tree) {
    copyButton(tree).click();
    await tree.flush();
}

test("QUIZ-001: one copy button before the question, also when run twice", async () => {
    const tree = await openQuiz();
    tree.load("question", [COPY]);
    await tree.flush();

    const question = tree.frame("question");
    assert.equal(all(question, ".dfe-quiz-copy-btn").length, 1);
    const box = question.document.querySelector(".question").previousElementSibling;
    assert.equal(box.querySelector(".dfe-quiz-copy-btn"), copyButton(tree));
    assert.equal(copyButton(tree).textContent, "問題をコピー");
    assert.equal(copyButton(tree).title, "この問題と選択肢をクリップボードにコピーします");
    assert.equal(copyMessage(tree).getAttribute("role"), "status");
    assert.equal(copyMessage(tree).hidden, true);
});

test("QUIZ-001: the clipboard gets the prompt and the options, and the success mark leaves after 3 s", async () => {
    const tree = await openQuiz();

    await pressCopy(tree);

    assert.deepEqual(writes(tree), [COPIED]);
    const button = copyButton(tree);
    assert.equal(button.getAttribute("data-dfe-state"), "success");
    assert.equal(iconPath(button), CHECK_ICON);
    assert.equal(copyMessage(tree).hidden, true);

    await tree.advance(2999);
    assert.equal(button.getAttribute("data-dfe-state"), "success");
    await tree.advance(1);
    assert.equal(button.getAttribute("data-dfe-state"), null);
    assert.notEqual(iconPath(button), CHECK_ICON);
});

test("QUIZ-001: a rejected write shows コピーに失敗しました", async () => {
    const tree = await openQuiz();
    tree.frame("question").clipboard.failure = "NotAllowedError";

    await pressCopy(tree);

    assert.equal(copyButton(tree).getAttribute("data-dfe-state"), "error");
    assert.equal(copyMessage(tree).textContent, "コピーに失敗しました");
    assert.equal(copyMessage(tree).hidden, false);
});

test("QUIZ-001: the answer frame is found two levels down", async () => {
    const trees = [
        [wrapper("layout", [questionFrame(), answerFrame()]), buttonFrame()],
        // Not siblings: the answer frame is not among the children of the question frame's parent.
        [wrapper("upper", [questionFrame()]), wrapper("lower", [answerFrame()]), buttonFrame()],
    ];
    for (const [index, frames] of trees.entries()) {
        const tree = await openQuiz(frames);

        await pressCopy(tree);

        assert.deepEqual(writes(tree), [COPIED], `tree ${index}: ${copyMessage(tree).textContent}`);
    }
});

test("QUIZ-001: the search skips a frame that throws when touched", async () => {
    const tree = await openQuiz([wrapper("broken", []), wrapper("lower", [answerFrame()]), questionFrame()], {
        names: ["question", "answer"],
    });
    const broken = tree.frame("broken").window;
    for (const property of ["name", "frames"]) {
        Object.defineProperty(broken, property, {
            get() {
                throw new Error("cross-origin");
            },
        });
    }

    await pressCopy(tree);

    assert.deepEqual(writes(tree), [COPIED]);
});

test("QUIZ-001: an element named answer in an outer page is not taken for the answer frame", async () => {
    const tree = await openQuiz([
        wrapper("upper", [questionFrame()]),
        wrapper("lower", [answerFrame()]),
        buttonFrame(),
    ]);
    // A browser's window[name] returns an element of that id or name when no child frame has it.
    tree.top.window.answer = tree.top.document.createElement("div");

    await pressCopy(tree);

    assert.deepEqual(writes(tree), [COPIED]);
});

test("QUIZ-001: without an answer frame or any text the matching message shows and nothing is written", async () => {
    const cases = [
        [[questionFrame(), buttonFrame()], ["question", "button"], "解答フレームが見つかりません"],
        [
            [questionFrame('<div class="question previewPlace"></div>'), answerFrame("<p></p>")],
            ["question", "answer"],
            "問題テキストが見つかりません",
        ],
    ];
    for (const [frames, names, text] of cases) {
        const tree = await openQuiz(frames, { names });

        await pressCopy(tree);

        assert.equal(copyMessage(tree).textContent, text);
        assert.equal(copyMessage(tree).hidden, false);
        assert.equal(copyButton(tree).getAttribute("data-dfe-state"), "error");
        assert.deepEqual(writes(tree), []);
    }
});

test("QUIZ-001: a question added after 3 s gets the button, after 11 s it does not", async () => {
    for (const [delay, expected] of [
        [3000, 1],
        [11000, 0],
    ]) {
        const tree = await openQuiz([questionFrame(""), answerFrame(), buttonFrame()]);
        await tree.advance(delay);
        const question = tree.frame("question");
        const element = question.document.createElement("div");
        element.className = "question";

        question.document.body.append(element);
        await tree.flush();

        assert.equal(all(question, ".dfe-quiz-copy-btn").length, expected, `added after ${delay} ms`);
    }
});

test("QUIZ-001: a frame not named question gets no button", async () => {
    const frames = [...quizFrames(), { name: "other", url: "dqstn_question.php", html: QUESTION }];
    const tree = await openQuiz(frames, { names: ["question", "answer", "button", "other"] });

    assert.equal(all(tree.frame("question"), ".dfe-quiz-copy-btn").length, 1);
    for (const frame of [tree.top, tree.frame("other"), tree.frame("answer"), tree.frame("button")]) {
        assert.equal(all(frame, ".dfe-quiz-copy-btn").length, 0);
    }
});

// ---- QUIZ-002 ----

const groups = (tree) => all(tree.frame("button"), ".dfe-quiz-export-controls");
const exportButtons = (tree) => [
    tree.frame("button").document.querySelector(".dfe-quiz-copy-all-btn"),
    tree.frame("button").document.querySelector(".dfe-quiz-export-all-btn"),
];
const labels = (tree) => exportButtons(tree).map((button) => button.textContent);
const disabled = (tree) => exportButtons(tree).map((button) => button.getAttribute("aria-disabled"));
const exportMessage = (tree) => groups(tree)[0].querySelector(".dfe-message");

function watchPageButtons(tree) {
    const pressed = [];
    tree.frame("button").window.setpage = (number) => pressed.push(number);
    return pressed;
}

test("QUIZ-002: one group before the page buttons with its label, also when run twice", async () => {
    const tree = await openQuiz();
    tree.load("button", [EXPORT]);
    await tree.flush();

    assert.equal(groups(tree).length, 1);
    const [group] = groups(tree);
    assert.equal(group.getAttribute("aria-label"), "Deffica: 問題のコピーと出力");
    assert.equal(group.nextElementSibling.localName, "table");
    assert.deepEqual(labels(tree), ["全てコピー", "全て出力"]);
    assert.deepEqual(disabled(tree), [null, null]);
});

test("QUIZ-002: the first press arms for 6 s and presses no page button", async () => {
    const tree = await openQuiz();
    const pressed = watchPageButtons(tree);
    const [, exportAll] = exportButtons(tree);

    exportAll.click();
    await tree.flush();

    assert.deepEqual(labels(tree), ["全てコピー", "もう一度押して開始"]);
    assert.equal(exportMessage(tree).textContent, "3問を最初から順番に表示して集めます。");
    await tree.advance(5999);
    assert.deepEqual(labels(tree), ["全てコピー", "もう一度押して開始"]);
    await tree.advance(1);
    assert.deepEqual(labels(tree), ["全てコピー", "全て出力"]);
    assert.equal(exportMessage(tree).hidden, true);
    assert.deepEqual(pressed, []);
});

test("QUIZ-002: arming one button disarms the other", async () => {
    const tree = await openQuiz();
    const pressed = watchPageButtons(tree);
    const [copyAll, exportAll] = exportButtons(tree);

    exportAll.click();
    await tree.flush();
    copyAll.click();
    await tree.flush();

    assert.deepEqual(labels(tree), ["もう一度押して開始", "全て出力"]);
    assert.deepEqual(pressed, []);
});

test("QUIZ-002: without a controller both buttons are disabled with 準備しています, and a press does nothing", async () => {
    const tree = await openQuiz(quizFrames(), { page: "other.php" });
    const pressed = watchPageButtons(tree);
    const check = () => {
        assert.deepEqual(disabled(tree), ["true", "true"]);
        assert.deepEqual(
            exportButtons(tree).map((button) => button.title),
            ["準備しています", "準備しています"],
        );
        assert.deepEqual(labels(tree), ["全てコピー", "全て出力"]);
        assert.equal(exportMessage(tree).hidden, true);
    };
    check();

    for (const button of exportButtons(tree)) button.click();
    await tree.flush();

    check();
    assert.deepEqual(pressed, []);
});

test("QUIZ-002: a ready message without the marker changes nothing", async () => {
    const tree = await openQuiz(quizFrames(), { page: "other.php" });
    // A controller that can be found but has not announced itself yet.
    tree.top.window.__dfeQuizExportController = {
        registerButtonFrame() {},
        syncUI: () =>
            tree.frame("button").window.__dfeQuizExportUI.render({
                phase: "idle",
                mode: "file",
                current: 0,
                total: 0,
                collected: 0,
            }),
    };
    const ready = async (data, origin = ORIGIN) => {
        tree.frame("button").deliver({ data, origin, source: tree.top.window });
        await tree.flush();
    };
    const marked = { source: "__deffica_eclass", type: "quiz-export-controller-ready" };

    await ready({ type: "quiz-export-controller-ready" });
    await ready(marked, "https://example.com");
    assert.deepEqual(disabled(tree), ["true", "true"]);

    await ready(marked);
    assert.deepEqual(disabled(tree), [null, null]);
});

test("ECORE-005: a marked quiz-export-ui-ready shows the state on the button frame without a reply", async () => {
    const tree = quizTree([wrapper("layout", quizFrames())]);
    const phases = [];
    tree.frame("button").window.__dfeQuizExportUI = {
        render: (view) => phases.push(view.phase),
        showMessage() {},
    };
    load(tree.top, [...SHARED, CONTROLLER]);
    await tree.flush();
    const ready = async (data) => {
        tree.top.deliver({ data, origin: ORIGIN, source: tree.frame("button").window });
        await tree.flush();
    };
    const posted = tree.top.posts.length;

    await ready({ type: "quiz-export-ui-ready" });
    assert.deepEqual(phases, []);

    await ready({ source: "__deffica_eclass", type: "quiz-export-ui-ready" });
    assert.deepEqual(phases, ["idle"]);
    assert.equal(tree.top.posts.length, posted);
});

// The coexistence gate is asynchronous, so either of the two frames may start first.
test("QUIZ-002: the buttons enable whichever of the two frames starts first", async () => {
    const controller = (tree) => load(tree.top, [...SHARED, CONTROLLER]);
    const buttons = (tree) => tree.load("button", [...SHARED, EXPORT]);
    for (const [first, second, ready] of [
        [controller, buttons, { from: "button", to: "", type: "quiz-export-ui-ready" }],
        [buttons, controller, { from: "", to: "button", type: "quiz-export-controller-ready" }],
    ]) {
        const tree = quizTree();
        first(tree);
        await tree.flush();
        second(tree);
        await tree.flush();

        assert.deepEqual(disabled(tree), [null, null], `${ready.from || "top"} started second`);
        const post = tree.top.posts.find(({ data }) => data.type === ready.type);
        assert.deepEqual(post, {
            from: ready.from,
            to: ready.to,
            data: { source: "__deffica_eclass", type: ready.type },
            targetOrigin: ORIGIN,
            delivered: true,
        });
    }
});

// ---- QUIZ-003, QUIZ-004 ----

const prompt = (number) => `<div class="question"><p>〇〇の問${number}</p></div>`;
const TEXTAREA = "<textarea></textarea>";
const block = (number, ...lines) => [`Q${number}. 〇〇の問${number}`, ...lines, ""].join("\n");
const choices = (number) => block(number, "1 〇〇は△△である", "2 〇〇は□□である");
const COLLECTED = [choices(1), choices(2), choices(3)].join("\n");

/**
 * A quiz whose page buttons make the question and answer frames load that question.
 * @param {{showing?: number, answers?: string[], search?: string, stuck?: number, onPress?: (number: number) => void}}
 *   [options] stuck: the question for which the question frame is not loaded again
 */
async function openRun({ showing = 1, answers = [ANSWER, ANSWER, ANSWER], search = "", stuck, onPress } = {}) {
    const frames = [
        questionFrame(prompt(showing)),
        answerFrame(answers[showing - 1]),
        { ...buttonFrame(pageButtons(answers.length, showing)), url: `dqstn_button.php${search}` },
    ];
    const tree = await openQuiz(frames, { names: ["button"] });
    const pressed = [];
    const button = tree.frame("button");
    button.window.setpage = (number) => {
        pressed.push(number);
        all(button, 'input[name="page_num"]').forEach((input, index) => {
            input.disabled = index + 1 === number;
        });
        onPress?.(number);
        if (number !== stuck) tree.frame("question").navigate(prompt(number));
        tree.frame("answer").navigate(answers[number - 1]);
    };
    return { tree, pressed, button };
}

// Two presses start a run; every question then settles for 150 ms.
async function run(tree, mode) {
    const button = exportButtons(tree)[mode === "copy" ? 0 : 1];
    button.click();
    await tree.flush();
    button.click();
    await tree.flush();
    await tree.advance(1000);
}

const saved = (tree) => tree.top.objectUrls.created.map(({ blob }) => blob.content);
const progress = (tree) => groups(tree)[0].querySelector(".dfe-progress");

test("QUIZ-003: from question 2 the run presses 1, 2, 3, 1 and collects in order", async () => {
    const { tree, pressed } = await openRun({ showing: 2 });

    await run(tree, "file");

    assert.deepEqual(pressed, [1, 2, 3, 1]);
    assert.deepEqual(saved(tree), [COLLECTED]);
    assert.equal(tree.frame("question").document.querySelector(".question").textContent, "〇〇の問1");
});

test("QUIZ-003: progress shows and the other button is disabled while running", async () => {
    let during = null;
    const { tree } = await openRun({
        onPress(number) {
            if (number !== 3) return;
            const [copyAll, exportAll] = exportButtons(tree);
            during = {
                hidden: progress(tree).hidden,
                text: progress(tree).querySelector(".dfe-progress__text").textContent,
                percent: progress(tree).querySelector(".dfe-progress__track").getAttribute("aria-valuenow"),
                busy: exportAll.getAttribute("aria-busy"),
                disabled: copyAll.getAttribute("aria-disabled"),
            };
        },
    });
    assert.equal(progress(tree).hidden, true);

    await run(tree, "file");

    assert.deepEqual(during, {
        hidden: false,
        text: "問題を集めています 2/3",
        percent: "67",
        busy: "true",
        disabled: "true",
    });
    assert.equal(progress(tree).hidden, true);
});

test("QUIZ-003: a frame that never reloads fails after 30 s and saves nothing", async () => {
    const { tree, pressed, button } = await openRun({ stuck: 3 });
    await run(tree, "file");

    await tree.advance(28000);
    assert.equal(exportMessage(tree).hidden, true);
    await tree.advance(2000);

    assert.equal(exportMessage(tree).textContent, "問題の収集に失敗しました。もう一度お試しください。");
    assert.equal(exportMessage(tree).getAttribute("data-dfe-tone"), "error");
    assert.deepEqual(pressed, [2, 3]);
    assert.deepEqual(saved(tree), []);
    assert.deepEqual(button.linkClicks, []);
});

test("QUIZ-003: a textarea-only answer reads [Text area answer field detected]", async () => {
    const { tree } = await openRun({ answers: [ANSWER, TEXTAREA, ANSWER] });

    await run(tree, "file");

    const expected = [choices(1), block(2, "[Text area answer field detected]"), choices(3)].join("\n");
    assert.deepEqual(saved(tree), [expected]);
});

test("QUIZ-003: a press during a run does nothing and starts no second run", async () => {
    const { tree, pressed, button } = await openRun();
    const [copyAll, exportAll] = exportButtons(tree);
    exportAll.click();
    await tree.flush();
    exportAll.click();
    await tree.flush();

    // The run now waits for question 1 to settle.
    copyAll.click();
    await tree.flush();
    copyAll.click();
    await tree.flush();

    assert.equal(exportMessage(tree).hidden, true);
    assert.deepEqual(labels(tree), ["全てコピー", "全て出力"]);
    await tree.advance(1000);
    assert.deepEqual(pressed, [2, 3, 1]);
    assert.deepEqual(saved(tree), [COLLECTED]);
    assert.deepEqual(button.clipboard.writes, []);
});

test("QUIZ-003: the quiz scripts call no fetch, XMLHttpRequest, sendMessage or submit", () => {
    // Everything the quiz pages load for these features, apart from the coexistence reader.
    for (const file of SCRIPTS.slice(1)) {
        const source = fs.readFileSync(path.join(__dirname, "..", "extension", file), "utf8");
        assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|sendMessage|\bsubmit\s*\(|requestSubmit/, file);
    }
});

// The controller keeps these to itself, so the test adds one line that hands them out.
async function loadExportHelpers() {
    const source = fs.readFileSync(path.join(__dirname, "..", "extension", CONTROLLER), "utf8");
    const exposed = source.replace(
        /\n\s*window\[CONTROLLER_KEY\] = \{/,
        "\n    window.__quizExportTest = { collectQuestionData, formatQuestionsText, getCompletionMessage };$&",
    );
    assert.notEqual(exposed, source);
    const page = createPage("", { url: `${ORIGIN}/webclass/qstn_frame.php` });
    load(page, ["base/coex-reader.js", "eclass/utils/quiz-text.js"]);
    vm.runInContext(exposed, page.window);
    await page.flush();
    return { ...page.window.__quizExportTest, state: page.window.__dfeQuizExportController.getState() };
}

test("QUIZ-004: the written text matches the example character for character", async () => {
    const { collectQuestionData, formatQuestionsText } = await loadExportHelpers();
    const items = [ANSWER, TEXTAREA].map((answer, index) =>
        collectQuestionData(index + 1, createPage(prompt(index + 1)).document, createPage(answer).document),
    );

    assert.equal(
        formatQuestionsText(items),
        "Q1. 〇〇の問1\n1 〇〇は△△である\n2 〇〇は□□である\n\nQ2. 〇〇の問2\n[Text area answer field detected]\n",
    );
});

test("QUIZ-004: copy all writes to the button frame and reports the count", async () => {
    const { tree, button } = await openRun();

    await run(tree, "copy");

    assert.deepEqual(button.clipboard.writes, [COLLECTED]);
    assert.deepEqual(tree.top.clipboard.writes, []);
    assert.equal(exportMessage(tree).textContent, "3問をコピーしました");
    assert.equal(exportMessage(tree).getAttribute("data-dfe-tone"), "success");
    const [copyAll] = exportButtons(tree);
    assert.equal(copyAll.getAttribute("data-dfe-state"), "success");

    await tree.advance(3000);
    assert.equal(copyAll.getAttribute("data-dfe-state"), null);
    assert.equal(copyAll.getAttribute("aria-busy"), null);
    assert.deepEqual(disabled(tree), [null, null]);
});

test("QUIZ-004: when both copy methods fail, コピーする retries without recollecting", async () => {
    const { tree, pressed, button } = await openRun();
    button.clipboard.failure = "NotAllowedError";
    button.commands.result = false;
    const waiting = () => {
        assert.deepEqual(labels(tree), ["コピーする", "全て出力"]);
        assert.deepEqual(pressed, [2, 3, 1]);
    };

    await run(tree, "copy");

    waiting();
    assert.equal(exportMessage(tree).textContent, "問題を集めました。もう一度「全てコピー」を押すとコピーします");
    assert.deepEqual(button.commands.calls, [{ command: "copy", text: COLLECTED }]);
    assert.equal(button.document.querySelector("textarea"), null);

    const [copyAll] = exportButtons(tree);
    copyAll.click();
    await tree.flush();
    waiting();
    assert.equal(
        exportMessage(tree).textContent,
        "クリップボードにコピーできませんでした。タブを表示した状態でもう一度お試しください。",
    );

    button.clipboard.failure = null;
    button.clipboard.writes.length = 0;
    copyAll.click();
    await tree.flush();

    assert.deepEqual(button.clipboard.writes, [COLLECTED]);
    assert.equal(exportMessage(tree).textContent, "3問をコピーしました");
    assert.deepEqual(labels(tree), ["全てコピー", "全て出力"]);
    assert.deepEqual(pressed, [2, 3, 1]);
});

test("QUIZ-004: the file takes contents_name, or quiz_export.txt", async () => {
    for (const [search, filename] of [
        ["?contents_name=%E3%80%87%E3%80%87%E5%B0%8F%E3%83%86%E3%82%B9%E3%83%88", "〇〇小テスト.txt"],
        ["", "quiz_export.txt"],
    ]) {
        const { tree, button } = await openRun({ search });

        await run(tree, "file");

        const [created] = tree.top.objectUrls.created;
        assert.deepEqual(button.linkClicks, [{ href: created.url, download: filename, target: "", connected: true }]);
        assert.equal(created.blob.type, "text/plain;charset=utf-8");
        assert.deepEqual(tree.top.objectUrls.revoked, [created.url]);
        assert.equal(button.document.querySelector("a"), null);
        assert.equal(exportMessage(tree).textContent, "3問をファイルに保存しました");
    }
});

// The controller never takes a preparing answer frame as shown, so a run cannot produce this.
test("QUIZ-004: an unreadable answer is named in the message and in the line", async () => {
    const { collectQuestionData, formatQuestionsText, getCompletionMessage, state } = await loadExportHelpers();
    const items = [ANSWER, "", ANSWER].map((answer, index) =>
        collectQuestionData(index + 1, createPage(prompt(index + 1)).document, createPage(answer).document),
    );
    Object.assign(state, { mode: "file", exportData: items, warnings: items.flatMap((item) => [...item.warnings]) });

    assert.deepEqual(structuredClone(getCompletionMessage()), {
        tone: "info",
        text: "3問をファイルに保存しました。1問は回答欄を読み取れませんでした",
    });
    assert.equal(
        formatQuestionsText(items),
        [choices(1), block(2, "[Answer frame was not ready]"), choices(3)].join("\n"),
    );
});
