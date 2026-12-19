"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../extension/duet/core.js");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createPage, load } = require("./eclass-dom");

const extensionDir = path.join(__dirname, "..", "extension");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(extensionDir, file), "utf8"));
const manifest = readJson("manifest.json");
const contentScripts = manifest.content_scripts ?? [];
const rulesets = manifest.declarative_net_request.rule_resources;

const sorted = (list) => [...list].sort();
const ruleIds = (rulesetId) => {
    const resource = rulesets.find((r) => r.id === rulesetId);
    return sorted(readJson(resource.path).map((rule) => rule.id));
};

test("CORE-008: manifest_version is 3", () => {
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.name, "Deffica");
    assert.equal(manifest.version, "0.1.0");
});

test("BASE-005: permissions are exactly the five", () => {
    assert.deepEqual(
        sorted(manifest.permissions),
        sorted(["storage", "declarativeNetRequest", "downloads", "clipboardWrite", "management"]),
    );
});

test("BASE-005: host permissions are exactly the two services", () => {
    assert.deepEqual(
        sorted(manifest.host_permissions),
        sorted(["*://eclass.doshisha.ac.jp/*", "*://duet.doshisha.ac.jp/*"]),
    );
});

test("BASE-005, CORE-009: minimum Chrome is 111", () => {
    assert.equal(manifest.minimum_chrome_version, "111");
});

test("BASE-005: every content script match is on the two hosts", () => {
    for (const match of contentScripts.flatMap((cs) => cs.matches)) {
        assert.match(match, /^(\*|https?):\/\/(eclass|duet)\.doshisha\.ac\.jp\//);
    }
});

test("BASE-004: one enabled ruleset per service", () => {
    assert.deepEqual(sorted(rulesets.map((r) => r.id)), ["duet_guard", "eclass_headers"]);
    for (const resource of rulesets) {
        assert.equal(resource.enabled, true, resource.id);
    }
});

test("BASE-004: rule IDs are kept", () => {
    assert.deepEqual(ruleIds("duet_guard"), [1, 2, 3]);
    assert.deepEqual(ruleIds("eclass_headers"), [1, 2]);
});

test("BASE-005: every referenced file exists", () => {
    const { default_icon: actionIcon, default_popup: popup } = manifest.action;
    const referenced = [
        manifest.background.service_worker,
        ...Object.values(manifest.icons),
        ...Object.values(actionIcon),
        ...rulesets.map((r) => r.path),
        ...contentScripts.flatMap((cs) => [...(cs.js ?? []), ...(cs.css ?? [])]),
        ...(popup ? [popup] : []),
    ];
    for (const file of referenced) {
        assert.ok(fs.existsSync(path.join(extensionDir, file)), file);
    }
});

test("SET-007: the toggled ruleset is in the manifest", () => {
    assert.ok(rulesets.some((r) => r.id === core.GUARD_RULESET_ID));
});

const popupPath = manifest.action.default_popup;
const popupHtml = popupPath ? fs.readFileSync(path.join(extensionDir, popupPath), "utf8") : "";

test("UI-001, SET-001: the toolbar icon opens popup/popup.html, and every file it loads exists", () => {
    assert.equal(popupPath, "popup/popup.html");

    const popupDir = path.dirname(path.join(extensionDir, popupPath));
    for (const [, reference] of popupHtml.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
        const resolved = path.resolve(popupDir, reference);
        assert.ok(resolved.startsWith(extensionDir + path.sep), `${reference} stays inside extension/`);
        assert.ok(fs.existsSync(resolved), reference);
    }
    const scripts = [...popupHtml.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(scripts, ["../base/coex-reader.js", "../eclass/utils/settings.js", "../duet/core.js", "popup.js"]);
});

test("SET-001: the popup has one role=switch checkbox per DUET setting, each inside its label", () => {
    for (const key of Object.keys(core.DEFAULT_SETTINGS)) {
        const label = popupHtml.match(new RegExp(`<label class="setting-row" for="${key}">([\\s\\S]*?)</label>`));
        assert.ok(label, `label for ${key}`);
        const input = label[1].match(new RegExp(`<input\\b[^>]*\\bid="${key}"[^>]*>`));
        assert.ok(input, `input ${key} is inside its label`);
        assert.match(input[0], /type="checkbox"/, key);
        assert.match(input[0], /role="switch"/, key);
    }
});

const eclassRows = contentScripts.filter((cs) => cs.matches.some((match) => match.includes("eclass.doshisha.ac.jp")));

test("ECORE-001: the e-class settings row comes first and runs in every frame at document_start", () => {
    const first = contentScripts[0];
    assert.ok(first, "a first content script row");
    assert.deepEqual(first.matches, ["*://eclass.doshisha.ac.jp/*"]);
    assert.deepEqual(first.js, ["base/coex-reader.js", "eclass/utils/settings.js"]);
    assert.equal(first.run_at, "document_start");
    assert.equal(first.all_frames, true);
    assert.equal("css" in first, false);
    assert.equal("world" in first, false);
    assert.equal(eclassRows[0], first);
});

const DUET_PAGES = "https://duet.doshisha.ac.jp/gakusei/html/*";
const DUET_LANDING = "https://duet.doshisha.ac.jp/deffica-landing*";
const DUET_CSS = ["duet/content/tokens.css", "duet/content/notice.css"];
const duetRows = contentScripts.filter((cs) => cs.matches.some((match) => match.includes("duet.doshisha.ac.jp")));
const duetRow = (match) => duetRows.find((cs) => cs.matches.includes(match) && cs.world === undefined);

test("CORE-004: the early hook runs alone in the MAIN world at document_start", () => {
    assert.equal(duetRows.length, 3);
    const hooks = contentScripts.filter((cs) => cs.world !== undefined);
    assert.deepEqual(hooks, [
        { matches: [DUET_PAGES], js: ["duet/content/early-hook.js"], run_at: "document_start", world: "MAIN" },
    ]);
});

test("CORE-008: the DUET rows load their scripts in order", () => {
    const shared = ["base/coex-reader.js", "duet/core.js", "duet/content/notice.js", "duet/content/nav.js"];
    assert.deepEqual(duetRow(DUET_PAGES), {
        matches: [DUET_PAGES],
        js: [...shared, "duet/content/page.js", "duet/content/links.js"],
        css: DUET_CSS,
        run_at: "document_start",
    });
    assert.deepEqual(duetRow(DUET_LANDING), {
        matches: [DUET_LANDING],
        js: [...shared, "duet/content/landing.js"],
        css: DUET_CSS,
        run_at: "document_start",
    });
});

test("CORE-008: DUET code uses no downloads, management or clipboard API", () => {
    const duetDir = path.join(extensionDir, "duet");
    const files = fs.readdirSync(duetDir, { recursive: true }).filter((file) => file.endsWith(".js"));
    assert.ok(files.length >= 8, "the DUET scripts are there");
    for (const file of files) {
        const source = fs.readFileSync(path.join(duetDir, file), "utf8");
        assert.doesNotMatch(source, /chrome\.(downloads|management)|clipboard|execCommand/i, file);
    }
});

test("COEX-002: every selector of the DUET styles contains dfd- or deffica-landing", () => {
    for (const file of DUET_CSS) {
        const css = fs.readFileSync(path.join(extensionDir, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        const selectors = [...css.matchAll(/([^{}]+)\{/g)]
            .map((match) => match[1].split(";").pop().trim())
            .filter((selector) => !selector.startsWith("@"))
            .flatMap((selector) => selector.split(","));
        assert.ok(selectors.length > 0, file);
        for (const selector of selectors) {
            assert.match(selector, /dfd-|deffica-landing/, `${file}: ${selector.trim()}`);
        }
    }
});

test("COEX-002: the D2 and D3 scripts load in one context each", () => {
    for (const match of [DUET_PAGES, DUET_LANDING]) {
        const sandbox = {
            chrome: {
                storage: {
                    local: { get: async () => ({}) },
                    onChanged: { addListener() {}, removeListener() {} },
                },
            },
            // While the document is loading, page.js and landing.js only register for DOMContentLoaded.
            document: { readyState: "loading", addEventListener() {}, dispatchEvent() {}, documentElement: {} },
            location: { origin: "https://duet.doshisha.ac.jp", search: "" },
            crypto: { randomUUID: () => "nonce" },
            CustomEvent: class {},
            sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
            setTimeout: () => 0,
            clearTimeout() {},
            setInterval: () => 0,
            clearInterval() {},
            addEventListener() {},
            postMessage() {},
        };
        sandbox.window = sandbox;
        const context = vm.createContext(sandbox);
        for (const file of duetRow(match).js) {
            vm.runInContext(fs.readFileSync(path.join(extensionDir, file), "utf8"), context, { filename: file });
        }
        for (const global of ["DefficaCoexReader", "DefficaDuetNav", "DefficaDuetNotice"]) {
            assert.equal(typeof context[global], "object", `${match}: ${global}`);
        }
    }
});

test("COEX-001: the E1 scripts load in one content-script context and the reader waits for a later write", async () => {
    const tick = () => new Promise((resolve) => setImmediate(resolve));
    const FOUND = { betterDuet: "enabled", betterEclass: "absent" };
    const UNKNOWN = { betterDuet: "unknown", betterEclass: "unknown" };

    // A fresh context per run: the scripts, in manifest order, with a fake chrome and fake timers.
    const load = (items = {}) => {
        const pending = new Map();
        let now = 0;
        let nextId = 1;
        const listeners = new Set();
        const sandbox = {
            chrome: {
                storage: {
                    local: {
                        get: async (key) => (key in items ? { [key]: items[key] } : {}),
                        set: async () => {},
                    },
                    onChanged: {
                        addListener: (listener) => listeners.add(listener),
                        removeListener: (listener) => listeners.delete(listener),
                    },
                },
            },
            setTimeout: (callback, ms) => {
                pending.set(nextId, { callback, at: now + ms });
                return nextId++;
            },
            clearTimeout: (id) => pending.delete(id),
        };
        sandbox.window = sandbox;
        const context = vm.createContext(sandbox);
        for (const file of contentScripts[0].js) {
            vm.runInContext(fs.readFileSync(path.join(extensionDir, file), "utf8"), context, { filename: file });
        }
        return {
            context,
            advance: (ms) => {
                now += ms;
                for (const [id, timer] of pending) {
                    if (timer.at <= now) {
                        pending.delete(id);
                        timer.callback();
                    }
                }
            },
            write: (value) => {
                items["deffica:base:coex"] = value;
                listeners.forEach((listener) => listener({ "deffica:base:coex": { newValue: value } }, "local"));
            },
        };
    };
    const startRead = (loaded) => {
        const read = { result: undefined };
        read.promise = loaded.context.DefficaCoexReader.readCoex();
        read.promise.then((value) => {
            read.result = value;
        });
        return read;
    };

    const written = load();
    assert.equal(typeof written.context.DefficaCoexReader.readCoex, "function");
    assert.equal(typeof written.context.DefficaEclass.settings, "object");
    const late = startRead(written);
    await tick();
    written.advance(3000);
    await tick();
    assert.equal(late.result, undefined);
    written.write(FOUND);
    // Objects from the vm context have another Object prototype, so compare them as plain data.
    assert.deepEqual({ ...(await late.promise) }, FOUND);

    const silent = load();
    const none = startRead(silent);
    await tick();
    silent.advance(4999);
    await tick();
    assert.equal(none.result, undefined);
    silent.advance(1);
    assert.deepEqual({ ...(await none.promise) }, UNKNOWN);
});

const ECLASS = "*://eclass.doshisha.ac.jp";
const ECLASS_ALL = [`${ECLASS}/*`];
const ECLASS_COURSE = [`${ECLASS}/webclass/course.php/*`];
const ECLASS_TOP = [`${ECLASS}/webclass/`, `${ECLASS}/webclass/?*`, `${ECLASS}/webclass/index.php*`];
const eclass = (...files) => files.map((file) => `eclass/${file}`);
const row = (matches, run_at, js, css) => ({ matches, js: eclass(...js), ...(css && { css: eclass(...css) }), run_at });

test("PAGE-002: the course page row loads the parts before the features", () => {
    assert.deepEqual(
        eclassRows[1],
        row(
            ECLASS_COURSE,
            "document_end",
            [
                "utils/material-icons.js",
                "utils/icons.js",
                "utils/ui-state.js",
                "utils/expand-transition.js",
                "eclass-top-button.js",
                "course-toc-sidebar.js",
                "course-timeline-toggle.js",
            ],
            ["dfe-tokens.css", "dfe-controls.css", "course-sidebars.css"],
        ),
    );
});

test("LOOK-002: the dark mode, chip and footer rows cover every e-class page", () => {
    assert.deepEqual(eclassRows.slice(2, 5), [
        row(ECLASS_ALL, "document_start", ["deadline-highlight.js"], ["dfe-tokens.css", "deadline-highlight.css"]),
        row(ECLASS_ALL, "document_start", ["dark-mode.js"]),
        row(ECLASS_ALL, "document_end", ["footer-branding.js"]),
    ]);
});

test("TOP-002: the top page rows load in order", () => {
    assert.deepEqual(eclassRows.slice(5), [
        row(ECLASS_TOP, "document_start", ["utils/ui-state.js"]),
        row(ECLASS_TOP, "document_idle", ["schedule-customizer.js"]),
        row(
            ECLASS_TOP,
            "document_idle",
            ["utils/icons.js", "deadline-list.js"],
            ["dfe-tokens.css", "side-widgets.css", "deadline-list.css"],
        ),
        row(
            ECLASS_TOP,
            "document_idle",
            ["utils/icons.js", "utils/expand-transition.js", "collapsible-sections.js"],
            ["dfe-tokens.css", "dfe-controls.css", "collapsible.css"],
        ),
        row(
            ECLASS_TOP,
            "document_idle",
            ["utils/icons.js", "pinned-courses.js"],
            ["dfe-tokens.css", "side-widgets.css", "pinned-courses.css"],
        ),
    ]);
});

const eclassFiles = (extension) =>
    fs.readdirSync(path.join(extensionDir, "eclass"), { recursive: true }).filter((file) => file.endsWith(extension));

test("COEX-003: every selector of the e-class styles contains dfe-", () => {
    const files = eclassFiles(".css");
    assert.ok(files.length >= 8, "the e-class styles are there");
    for (const file of files) {
        const css = fs
            .readFileSync(path.join(extensionDir, "eclass", file), "utf8")
            .replace(/\/\*[\s\S]*?\*\//g, "")
            // from, to and percentages inside @keyframes are not selectors.
            .replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, "");
        const selectors = [...css.matchAll(/([^{}]+)\{/g)]
            .map((match) => match[1].split(";").pop().trim())
            .filter((selector) => !selector.startsWith("@"))
            // Commas inside :is() and :not() do not separate selectors.
            .flatMap((selector) => selector.split(/,(?![^()]*\))/));
        assert.ok(selectors.length > 0, file);
        for (const selector of selectors) {
            assert.match(selector, /dfe-/, `${file}: ${selector.trim()}`);
        }
    }
});

// In a match pattern only "*" is a wildcard; "?" is a plain character.
const matchesUrl = (pattern, url) => {
    const source = pattern
        .split("*")
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*");
    return new RegExp(`^${source.replace(/^\.\*:/, "https?:")}$`).test(url);
};
const RUN_AT = ["document_start", "document_end", "document_idle"];
// The e-class scripts a page receives: by run_at, then by row order (the sort is stable).
const scriptsFor = (url) =>
    eclassRows
        .filter((cs) => cs.matches.some((pattern) => matchesUrl(pattern, url)))
        .sort((a, b) => RUN_AT.indexOf(a.run_at) - RUN_AT.indexOf(b.run_at))
        .flatMap((cs) => cs.js);

test("COEX-003: every script a top page receives runs in one context", async () => {
    const shared = ["base/coex-reader.js", ...eclass("utils/settings.js", "deadline-highlight.js", "dark-mode.js")];
    const course = "https://eclass.doshisha.ac.jp/webclass/course.php/101/";
    const courseLink = `<a href="${course}">〇〇演習-ab</a>`;
    const pages = [
        {
            url: "https://eclass.doshisha.ac.jp/webclass/?acs_=x",
            scripts: [
                ...shared,
                ...eclass("utils/ui-state.js", "footer-branding.js", "schedule-customizer.js"),
                ...eclass("utils/icons.js", "deadline-list.js"),
                ...eclass("utils/icons.js", "utils/expand-transition.js", "collapsible-sections.js"),
                ...eclass("utils/icons.js", "pinned-courses.js"),
            ],
            html:
                '<h4>表示する学期</h4><div></div><div class="col-sm-3"></div>' +
                `<table id="schedule-table"><tbody><tr><td>${courseLink}` +
                '<span class="course-contents-info">締切が近い課題があります。</span></td></tr></tbody></table>',
            added: [".dfe-deadline-chip", "#dfe-deadline-list", ".dfe-collapsible-header", ".dfe-pin-button"],
        },
        {
            url: course,
            scripts: [
                ...shared,
                ...eclass("utils/material-icons.js", "utils/icons.js", "utils/ui-state.js"),
                ...eclass("utils/expand-transition.js", "eclass-top-button.js", "course-toc-sidebar.js"),
                ...eclass("course-timeline-toggle.js", "footer-branding.js"),
            ],
            html:
                '<div class="col-sm-4 col-md-3"><h3 class="page-header">タイムライン</h3><div></div></div>' +
                '<ul class="cm-sideNav_folders"></ul>' +
                '<section class="panel-default"><div class="list-group-item"><h4>教材A</h4></div></section>' +
                '<div><button type="button" onclick="scrollGoTop()">Top</button></div>',
            added: [".dfe-eclass-top-button", "#dfe-toc-sidebar", ".dfe-heading-toggle"],
        },
    ];

    for (const { url, scripts, html, added } of pages) {
        assert.deepEqual(scriptsFor(url), scripts, url);

        const page = createPage(`${html}<div class="ft-footer_message"></div>`, { url });
        page.storage.items["deffica:eclass:settings"] = { enableDarkMode: true };
        load(page, scripts);
        await page.advance(61000);

        for (const selector of ["#dfe-dark-mode", ".dfe-footer-link", ...added]) {
            assert.ok(page.document.querySelector(selector), `${url}: ${selector}`);
        }
        const problems = page.logs.filter(([level]) => level === "error" || level === "warn");
        assert.deepEqual(problems.map(String), [], url);
    }
});

test("DUE-003: no e-class script calls fetch in this unit", () => {
    const files = eclassFiles(".js");
    assert.ok(files.length >= 15, "the e-class scripts are there");
    for (const file of files) {
        const source = fs.readFileSync(path.join(extensionDir, "eclass", file), "utf8");
        assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest/, file);
    }
});
