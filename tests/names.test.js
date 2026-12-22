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

// The literals inside a piece of code. A template keeps only its fixed parts.
const literalsIn = (code) =>
    [...code.matchAll(/(["'`])(.*?)\1/gs)].map(([, , text]) => text.replace(/\$\{[^}]*(?:\}|$)/g, ""));

// Every class, ID and data- attribute that a script writes as a literal, in the forms the scripts use:
// assignments, classList, setAttribute, the options and the helpers that take a class name, and the constants.
function namesIn(source) {
    const code = source.replace(/^\s*\/\/.*$/gm, "");
    // What each pattern captures holds the names, and nothing else, as literals.
    const FORMS = [
        /\.(?:className|id)\s*=\s*(["'`].*?["'`]);/g,
        /\.(?:className|id)\s*=[^=;]*\|\|\s*(["'`].*?["'`]);/g,
        /\bclassName:\s*(["'`][^"'`]*["'`])/g,
        /\.classList\.(?:add|replace)\(([^()]*)\)/g,
        /\.classList\.toggle\(\s*(["'`][^"'`]*["'`])/g,
        /\.setAttribute\(\s*["'`](?:class|id)["'`],\s*(["'`][^"'`]*["'`])/g,
        /\.(?:setAttribute|toggleAttribute)\(\s*(["'`]data-[^"'`]*["'`])/g,
        /["'`]?(["'`]data-[\w-]+["'`])\s*:/g,
        /(?<!\.)\b(?:createElement|createIcon)\(\s*["'`][^"'`]*["'`],\s*(["'`][^"'`]*["'`])/g,
        /\bcreateParagraph\(\s*(["'`][^"'`]*["'`])/g,
        /\bcreateMaterialLink\(\s*[^,()]+,\s*(["'`][^"'`]*["'`])/g,
        /\bconst (?!GUARD_RULESET_ID)(?:[A-Z_]+_)?(?:ID|CLASS|CLASSES) = (["'`\[][^;]*);/g,
    ];
    const names = FORMS.flatMap((form) => [...code.matchAll(form)])
        .flatMap(([, captured]) => literalsIn(captured))
        .flatMap((text) => text.split(/\s+/))
        // A template inside a template leaves its closing brace behind; the inner name is not seen.
        .filter((name) => /\w/.test(name));
    const properties = [...code.matchAll(/\.dataset\.(\w+)/g)].map(
        ([, property]) => `data-${property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
    );
    return [...names, ...properties];
}

test("BASE-003: the name scan sees every form the scripts use", () => {
    for (const code of [
        'element.className = "foo";',
        "element.className = `foo ${other}`;",
        'element.id = element.id || "foo";',
        'icons.create("pin", { size: 14, className: "foo" })',
        'element.classList.add("dfe-a", "foo");',
        'element.classList.toggle("foo", on);',
        'svg.setAttribute("class", "foo");',
        'createElement("div", "dfe-a foo", text)',
        'createElement(\n    "div",\n    "foo",\n)',
        'createIcon("lock", "foo")',
        'createParagraph("foo", text)',
        'createMaterialLink(material, "foo", go)',
        'const PANEL_ID = "foo";',
        'const CHIP_CLASSES = ["dfe-a", "foo"];',
    ]) {
        assert.ok(namesIn(code).includes("foo"), code);
    }
    for (const code of [
        'element.setAttribute("data-foo", "1");',
        'createElement("p", "dfe-a", { "data-foo": "1" })',
        'element.dataset.foo = "1";',
    ]) {
        assert.ok(namesIn(code).includes("data-foo"), code);
    }
    // A tag name is not a name Deffica gives.
    assert.deepEqual(namesIn('document.createElement("div")'), []);
});

test("BASE-003: the scripts give only prefixed classes, IDs and data- attributes", () => {
    for (const [folder, prefix, allowed, least] of [
        ["duet/", "dfd-", ["deffica-landing"], 15],
        ["eclass/", "dfe-", HOST_CLASSES, 120],
    ]) {
        const names = filesOf(folder, ".js").flatMap((file) => namesIn(read(file)).map((name) => [file, name]));
        assert.ok(names.length >= least, `${folder}: ${names.length} names`);
        for (const [file, name] of names) {
            assert.ok(name.replace(/^data-/, "").startsWith(prefix) || allowed.includes(name), `${file}: ${name}`);
        }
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

// The keys of every storage call in a script: { literal } for a key written in the call, { name } for a constant.
function storageKeysIn(source) {
    const CALL =
        /(?:storage\.(?:local|session)|\barea|\b(?:local|session)Storage)\??\.(?:get|set|remove|getItem|setItem|removeItem)\(\s*(\{[^{}]*\}|\[[^\][]*\]|[^,()]*)/g;
    const keyOf = (text) => {
        const [, literal] = text.match(/^["'`]([^"'`]*)/) || [];
        return literal === undefined ? { name: text.match(/^[\w.]+/)?.[0] } : { literal };
    };
    return [...source.matchAll(CALL)].flatMap(([, argument]) => {
        const entries = argument
            .replace(/^[{[]|[}\]]$/g, "")
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean);
        if (!argument.startsWith("{")) return entries.map(keyOf);
        // In an object only [KEY] refers to a constant; foo: and "foo": are the keys themselves.
        return entries.map((entry) =>
            entry.startsWith("[") ? keyOf(entry.slice(1).trim()) : { literal: entry.match(/^["'`]?([^"'`:]*)/)[1] },
        );
    });
}

test("BASE-002: the storage scan sees literal keys in every form of call", () => {
    for (const code of [
        "chrome.storage.local.set({ foo: 1 })",
        'chrome.storage.local.set({ "foo": 1 })',
        "chrome.storage.local.set({ [KEY]: 1, foo: 2 })",
        "chrome.storage.local.set({ foo })",
        'chrome.storage.session.get("foo")',
        'chrome.storage.local.get(["foo"])',
        'area.set({\n    foo: "x",\n})',
        'localStorage.setItem("foo", value)',
    ]) {
        assert.ok(
            storageKeysIn(code).some((key) => key.literal === "foo"),
            code,
        );
    }
    assert.deepEqual(storageKeysIn("chrome.storage.local.set({ [PREFIX + key]: value })"), [{ name: "PREFIX" }]);
    assert.deepEqual(storageKeysIn("chrome.storage.local.get(Coex.COEX_KEY)"), [{ name: "Coex.COEX_KEY" }]);
});

test("BASE-002: no unprefixed key, no storage.sync and no key of the original extensions", () => {
    const scripts = files.filter((name) => name.endsWith(".js"));
    const constantsOf = (source) => [...source.matchAll(/\bconst (\w+) =\s*(["'`])(.*?)\2;/g)];
    let resolved = 0;
    for (const file of scripts) {
        const source = read(file);
        assert.doesNotMatch(source, /storage\??\.(sync|managed)\b/, file);
        assert.doesNotMatch(source, /betterEclass_ui_|betterEclassPinnedCourses|betterEclassCollapsedSections/, file);
        for (const { literal, name } of storageKeysIn(source)) {
            assert.equal(literal, undefined, file);
            if (!name) continue;
            // KEY is a constant of this file; Module.KEY is one of another file. A parameter has no value here.
            const constant = name.split(".").pop();
            const sources = name.includes(".") ? scripts.map(read) : [source];
            const values = sources.flatMap(constantsOf).filter(([, declared]) => declared === constant);
            for (const [, , , value] of values) {
                resolved++;
                assert.match(value, /^deffica:(duet|eclass|base):/, `${file}: ${name}`);
            }
        }
        // The sessionStorage keys of DUET reach the storage call through a parameter.
        for (const [, declared, , value] of constantsOf(source)) {
            if (/^KEY_/.test(declared)) assert.match(value, /^deffica:duet:/, `${file}: ${declared}`);
        }
    }
    assert.ok(resolved >= 10, `${resolved} keys`);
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
