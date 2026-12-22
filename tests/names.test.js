"use strict";

// Scans extension/ for the names Deffica gives to its storage keys (BASE-002) and to what it adds to pages (BASE-003).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createPage, load } = require("./eclass-dom");

const extensionDir = path.join(__dirname, "..", "extension");
const files = fs
    .readdirSync(extensionDir, { recursive: true })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /\.(js|css|html|json)$/.test(file) && !/^(vendor|_metadata)\//.test(file));
const read = (file) => fs.readFileSync(path.join(extensionDir, file), "utf8");
const filesOf = (folder, extension) => files.filter((file) => file.startsWith(folder) && file.endsWith(extension));

test("BASE-003: no name of BetterDuet or BetterE-class is left in extension/", () => {
    assert.ok(files.length >= 50, "the extension files are there");
    // bd-, bec-, betterEclass- start class names and IDs; --bd- and --bec- variables; data-bd- attributes.
    const OLD_NAME = /(?<![A-Za-z0-9])(?:bd|bec)-|betterEclass[-_]/;
    for (const sample of ['"bd-notice"', ".bec-panel", "var(--bec-ink)", "data-bd-link", "betterEclass-top"]) {
        assert.match(sample, OLD_NAME);
    }
    for (const file of files) {
        assert.doesNotMatch(read(file), OLD_NAME, file);
    }
});

// The e-class classes that Deffica's own elements may also carry (Q-TOP-1).
const HOST_CLASSES = [
    ...["side-block-outer", "side-block", "side-block-title", "side-block-content"],
    ...["page-header", "btn", "btn-default", "btn-sm"],
];

test("BASE-003: the scripts give only prefixed classes, IDs and data- attributes", () => {
    const SETS = [
        /\.(?:className|id)\s*=\s*(["'`])(.*?)\1/g,
        /\.classList\.(?:add|toggle)\(\s*(["'`])(.*?)\1/g,
        /\.setAttribute\(\s*(["'`])(data-.*?)\1/g,
        /\bclassName:\s*(["'`])(.*?)\1/g,
    ];
    for (const [folder, prefix, allowed] of [
        ["duet/", "dfd-", ["deffica-landing"]],
        ["eclass/", "dfe-", HOST_CLASSES],
    ]) {
        let found = 0;
        for (const file of filesOf(folder, ".js")) {
            const source = read(file);
            for (const [, , value] of SETS.flatMap((pattern) => [...source.matchAll(pattern)])) {
                // Only the fixed part of a template is a name that can be read here.
                const fixed = value.replace(/\$\{[^}]*(?:\}|$)/g, "");
                for (const name of fixed.split(/\s+/).filter(Boolean)) {
                    found++;
                    const own = name.replace(/^data-/, "");
                    assert.ok(own.startsWith(prefix) || allowed.includes(name), `${file}: ${name}`);
                }
            }
            for (const [, property] of source.matchAll(/\.dataset\.(\w+)/g)) {
                assert.ok(property.startsWith(prefix.slice(0, 3)), `${file}: dataset.${property}`);
            }
        }
        assert.ok(found >= 5, folder);
    }
});

test("BASE-003: every CSS variable the page styles define or use has the prefix of its service", () => {
    for (const [folder, prefix] of [
        ["duet/", "--dfd-"],
        ["eclass/", "--dfe-"],
    ]) {
        const names = [...filesOf(folder, ".css"), ...filesOf(folder, ".js")].flatMap((file) =>
            [...read(file).matchAll(/(?<![\w-])--[a-zA-Z][\w-]*/g)].map(([name]) => [file, name]),
        );
        assert.ok(names.length > 10, folder);
        for (const [file, name] of names) {
            assert.ok(name.startsWith(prefix), `${file}: ${name}`);
        }
    }
});

test("BASE-002: every storage key has the form deffica:<service>:<key> or deffica:base:<key>", () => {
    // A service only names its own keys and the ones of the base.
    const OWN = { duet: ["duet", "base"], eclass: ["eclass", "base"], base: ["base"], popup: ["base"] };
    let found = 0;
    for (const file of files.filter((name) => name.endsWith(".js"))) {
        for (const [, name] of read(file).matchAll(/["'`](deffica:[^"'`]*)["'`]/g)) {
            found++;
            assert.match(name, /^deffica:(duet|eclass|base):./, file);
            assert.ok(OWN[file.split("/")[0]].includes(name.split(":")[1]), `${file}: ${name}`);
        }
    }
    assert.ok(found >= 10);
});

test("BASE-002: no literal key without the prefix, no storage.sync and no key of the original extensions", () => {
    for (const file of files.filter((name) => name.endsWith(".js"))) {
        const source = read(file);
        assert.doesNotMatch(source, /storage\??\.(sync|managed)\b/, file);
        assert.doesNotMatch(source, /betterEclass_ui_|betterEclassPinnedCourses|betterEclassCollapsedSections/, file);
        // Keys reach a storage call through a constant, so a literal here would be an unprefixed one.
        assert.doesNotMatch(
            source,
            /(?:storage\.(?:local|session)|localStorage|sessionStorage)\.(?:get|set|remove|getItem|setItem|removeItem)\(\s*(?:\[\s*)?["'`]/,
            file,
        );
    }
});

test("BASE-002: values that BetterE-class stored are neither used nor changed on the top page", async () => {
    const course = "https://eclass.doshisha.ac.jp/webclass/course.php/101/login";
    const pins = JSON.stringify([{ name: "〇〇演習-ab", url: course }]);
    const page = createPage(
        '<div class="col-sm-3"><div class="side-block-outer"></div></div>' +
            `<table id="schedule-table"><tbody><tr><td><a href="${course}">〇〇演習-ab</a></td></tr></tbody></table>`,
    );
    page.pageStorage.items.betterEclassPinnedCourses = pins;
    page.storage.items.enableDarkMode = true;
    load(page, [
        ...["base/coex-reader.js", "eclass/utils/settings.js", "eclass/utils/icons.js", "eclass/utils/ui-state.js"],
        ...["eclass/dark-mode.js", "eclass/pinned-courses.js"],
    ]);
    await page.advance(6000);

    assert.ok(page.document.querySelector(".dfe-pin-button"), "the pinned courses script ran");
    assert.equal(page.document.querySelector(".dfe-is-pinned"), null);
    assert.equal(page.document.documentElement.classList.contains("dfe-dark"), false);
    assert.equal(page.pageStorage.items.betterEclassPinnedCourses, pins);
    assert.equal(page.storage.items.enableDarkMode, true);
});
