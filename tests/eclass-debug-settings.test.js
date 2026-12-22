const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");

test("ECORE-002: debug consumers update from canonical storage changes", () => {
    const consumers = [
        "extension/eclass/dark-mode.js",
        "extension/eclass/eclass-top-button.js",
        "extension/eclass/attachment-opener.js",
        "extension/eclass/quiz-attachment-buttons.js",
        "extension/eclass/textbook-chapter-buttons.js",
        "extension/eclass/textbook-loadit-extractor.js",
    ];

    consumers.forEach((path) => {
        const source = fs.readFileSync(path, "utf8");
        assert.match(source, /onSettingsChanged/);
        assert.match(source, /changes\.debugMode/);
    });
});

test("ECORE-002: dark mode coalesces repeated mutation scans and exposes debug metrics", () => {
    const source = fs.readFileSync("extension/eclass/dark-mode.js", "utf8");

    assert.match(source, /pendingStyleFixFrame !== null/);
    assert.match(source, /scheduleInlineStyleFix\("mutation"\)/);
    assert.match(source, /Dark mode DOM scan/);
    assert.match(source, /durationMs/);
});
