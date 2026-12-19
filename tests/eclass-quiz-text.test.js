const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

function loadQuizText() {
    const context = {};
    context.window = context;
    vm.createContext(context);
    vm.runInContext(fs.readFileSync("extension/eclass/utils/quiz-text.js", "utf8"), context);
    return context.DefficaEclass.quizText;
}

function createDocument(element) {
    return {
        querySelector(selector) {
            return selector.includes(".question") ? element : null;
        },
    };
}

// e-class prompts are written as one <p> per line; a wrapped sentence continues in the next <p>.
function createPrompt(lines, { rendered = true } = {}) {
    const paragraphs = lines.map((line) => (rendered ? { innerText: line, textContent: line } : { textContent: line }));
    return createDocument({
        textContent: lines.join(""),
        querySelectorAll: (selector) => (selector === "p" ? paragraphs : []),
    });
}

test("QUIZ-001: reads every paragraph as one line each", () => {
    const { getQuestionText } = loadQuizText();
    const lines = [
        "〇〇の確認テスト",
        "問１　次の文の 〇〇 にあてはまる語を選びなさい。",
        "　　　なお、△△と□□は別のものとします。",
        "※選べるのは1つだけです。",
    ];

    assert.equal(getQuestionText(createPrompt(lines)), lines.join("\n"));
});

test("QUIZ-001: keeps full-width indentation and a single blank line for empty paragraphs", () => {
    const { getQuestionText } = loadQuizText();
    const lines = ["図の 〇〇 を見てください。", "　△△の例を1つ挙げなさい。", "", "", "書き方は自由です。"];

    assert.equal(
        getQuestionText(createPrompt(lines)),
        "図の 〇〇 を見てください。\n　△△の例を1つ挙げなさい。\n\n書き方は自由です。",
    );
});

test("QUIZ-001: uses textContent when the frame is not rendered", () => {
    const { getQuestionText } = loadQuizText();

    assert.equal(getQuestionText(createPrompt(["Line 1", "Line 2"], { rendered: false })), "Line 1\nLine 2");
});

test("QUIZ-001: falls back to the whole element when there are no paragraphs", () => {
    const { getQuestionText } = loadQuizText();

    assert.equal(
        getQuestionText(createDocument({ innerText: "  Question 1\r\n\r\n\r\nDetails  " })),
        "Question 1\n\nDetails",
    );
    assert.equal(getQuestionText(createDocument({ textContent: "  Question 1  " })), "Question 1");
    assert.equal(getQuestionText({ querySelector: () => null }), "");
});
