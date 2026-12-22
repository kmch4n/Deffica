const assert = require("node:assert/strict");
const test = require("node:test");
const { createFrames, createPage, load } = require("./eclass-dom");

const COEX_KEY = "deffica:base:coex";
const SETTINGS_KEY = "deffica:eclass:settings";
const PINS_KEY = "deffica:eclass:ui:pinnedCourses";
const COURSE_URL = "https://eclass.doshisha.ac.jp/webclass/course.php/101/login?acs_=x";
// The parts only define functions, so every feature script gets all of them.
const PARTS = [
    "base/coex-reader.js",
    "eclass/utils/settings.js",
    "eclass/utils/icons.js",
    "eclass/utils/material-icons.js",
    "eclass/utils/ui-state.js",
    "eclass/utils/expand-transition.js",
    "eclass/utils/notices.js",
];

// One page that holds what each of the ten scripts of this unit acts on.
const PAGE =
    '<div id="UserTopInfo"></div>' +
    '<h4>表示する学期</h4><div id="filter">2026</div>' +
    '<div class="col-sm-3"><div class="side-block-outer"></div></div>' +
    '<div class="col-sm-4 col-md-3"><h3 class="page-header">タイムライン</h3><div></div></div>' +
    '<table id="schedule-table"><thead><tr><th>月曜日</th><th>土曜日</th></tr></thead><tbody>' +
    `<tr data-class_order="1"><td><a href="${COURSE_URL}">〇〇演習-ab</a>` +
    '<span class="course-contents-info">締切が近い課題があります。</span></td><td></td></tr>' +
    "</tbody></table>" +
    '<ul class="cm-sideNav_folders"><li><a href="javascript:switchQuestion(\'#s1\')">第1回</a></li></ul>' +
    '<section class="panel-default" id="s1"><div class="list-group-item"><h4><a href="/x">教材A</a></h4></div></section>' +
    '<p style="background-color: white">white</p>' +
    '<div><button type="button" onclick="scrollGoTop()">Top</button></div>' +
    '<div class="ft-footer_message">Powered by WebClass</div>';

// Each feature script and what it adds to the page above when it runs.
const FEATURES = {
    "eclass/dark-mode.js": "#dfe-dark-mode",
    "eclass/footer-branding.js": ".dfe-footer-link",
    "eclass/eclass-top-button.js": ".dfe-eclass-top-button",
    "eclass/course-toc-sidebar.js": "#dfe-toc-sidebar",
    "eclass/course-timeline-toggle.js": ".dfe-heading-toggle",
    "eclass/collapsible-sections.js": ".dfe-collapsible-header",
    "eclass/schedule-customizer.js": 'th[style*="display: none"]',
    "eclass/pinned-courses.js": "#dfe-pinned-courses",
    "eclass/deadline-list.js": "#dfe-deadline-list",
    "eclass/deadline-highlight.js": ".dfe-deadline-chip",
};

// The functions and accessors a page's own code may call: those of the window, the document, an element and the
// media elements. Returns a check that lists the ones that were replaced, removed or, except on the window
// (where the parts add their globals), added.
function watchFunctions(page) {
    const read = () => {
        const found = new Map();
        const collect = (label, start) => {
            for (let object = start, depth = 0; object && object !== Object.prototype; depth++) {
                for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(object))) {
                    const { value, get, set } = descriptor;
                    if (typeof value === "function") found.set(`${label}.${name} (${depth})`, [value]);
                    else if (get || set) found.set(`${label}.${name} (${depth})`, [get, set]);
                }
                object = label === "window" ? null : Object.getPrototypeOf(object);
            }
        };
        collect("window", page.window);
        collect("document", page.document);
        collect("documentElement", page.document.documentElement);
        collect("video", page.window.HTMLVideoElement.prototype);
        return found;
    };
    const before = read();
    return () => {
        const after = read();
        const changed = [...before].filter(([name, parts]) =>
            parts.some((part, index) => part !== after.get(name)?.[index]),
        );
        const added = [...after].filter(([name]) => !before.has(name) && !name.startsWith("window."));
        return [...changed, ...added].map(([name]) => name);
    };
}

test("COEX-003: the check for replaced functions sees a replacement", () => {
    const replacements = {
        "window.open (0)": (page) => (page.window.open = () => null),
        "window.postMessage (0)": (page) => delete page.window.postMessage,
        "document.createElement (0)": (page) => (page.document.createElement = () => null),
        "video.play (1)": (page) => (page.window.HTMLMediaElement.prototype.play = () => null),
    };
    for (const [name, replace] of Object.entries(replacements)) {
        const page = createPage("");
        const replaced = watchFunctions(page);
        assert.deepEqual(replaced(), []);
        replace(page);
        assert.deepEqual(replaced(), [name]);
    }
});

async function run(script, betterEclass, { readyState = "complete" } = {}) {
    const page = createPage(PAGE);
    Object.assign(page.storage.items, {
        [COEX_KEY]: { betterDuet: "absent", betterEclass },
        [SETTINGS_KEY]: { enableDarkMode: true, hideSaturday: true },
        [PINS_KEY]: [{ name: "〇〇演習-ab", url: COURSE_URL }],
    });
    page.document.readyState = readyState;
    page.fetches = [];
    page.window.fetch = async (...args) => page.fetches.push(args);
    page.changes = [];
    // Kept as short strings: a failing comparison of the nodes themselves would take minutes to print.
    const watcher = new page.window.MutationObserver((records) =>
        page.changes.push(...records.map((r) => `${r.type} ${r.target.localName} ${r.attributeName ?? ""}`)),
    );
    watcher.observe(page.document.documentElement, { childList: true, subtree: true, attributes: true });
    page.replaced = watchFunctions(page);
    load(page, [...PARTS, script]);
    // Past every delay of these scripts, including the once-a-minute ones.
    await page.advance(61000);
    return page;
}

// Listeners and observers that are still registered, without the one that watches the page for this test.
function registered(page) {
    const nodes = [page.document, ...page.document.querySelectorAll("*")];
    const count = (lists) => Array.from(lists).reduce((sum, list) => sum + list.length, 0);
    return {
        messages: page.messages.listeners.length,
        storage: page.chrome.storage.onChanged.listeners.length,
        window: count(page.windowListeners.values()),
        nodes: nodes.reduce((sum, node) => sum + count(node.listeners.values()), 0),
        observers: page.document.observers.size - 1,
    };
}

const NONE = { messages: 0, storage: 0, window: 0, nodes: 0, observers: 0 };

test("COEX-003: with BetterE-class enabled no 5a script touches the page, storage or listeners", async () => {
    assert.equal(Object.keys(FEATURES).length, 10);
    for (const script of Object.keys(FEATURES)) {
        // While loading, a script that skipped the gate would leave a DOMContentLoaded listener behind.
        for (const readyState of ["complete", "loading"]) {
            const page = await run(script, "enabled", { readyState });
            const label = `${script} (${readyState})`;

            assert.deepEqual(page.changes, [], label);
            assert.deepEqual(registered(page), NONE, label);
            assert.deepEqual(page.storage.sets, [], label);
            assert.deepEqual(page.storage.removes, [], label);
            assert.deepEqual(page.storage.gets, [COEX_KEY], label);
            assert.deepEqual(page.pageStorage.calls, [], label);
            assert.deepEqual(page.fetches, [], label);
            assert.deepEqual(page.replaced(), [], label);
        }
    }
});

test("COEX-003: the banner leaves only the click listener of its close control behind", async () => {
    for (const readyState of ["complete", "loading"]) {
        const page = await run("eclass/notice.js", "enabled", { readyState });

        assert.deepEqual(registered(page), { ...NONE, nodes: 1 }, readyState);
        const { listeners } = page.document.querySelector("#dfe-notice button");
        assert.deepEqual([...listeners.keys()], ["click"], readyState);
        assert.deepEqual(page.replaced(), [], readyState);
        assert.deepEqual(page.storage.sets, [], readyState);
        assert.deepEqual(page.storage.gets, [COEX_KEY], readyState);
        assert.deepEqual(page.fetches, [], readyState);
    }
    // And nothing at all when it shows no banner.
    for (const state of ["absent", "unknown"]) {
        const page = await run("eclass/notice.js", state);
        assert.deepEqual(registered(page), NONE, state);
        assert.deepEqual(page.changes, [], state);
    }
});

test("COEX-003: with unknown the e-class features run", async () => {
    for (const [script, added] of Object.entries(FEATURES)) {
        const page = await run(script, "unknown");

        assert.ok(page.document.querySelector(added), script);
        assert.ok(page.changes.length > 0, script);
    }
});

test("COEX-003: a dark mode message before the read is done is not applied", async () => {
    const pending = async (enableDarkMode) => {
        const page = createPage(PAGE);
        delete page.storage.items[COEX_KEY];
        page.storage.items[SETTINGS_KEY] = { enableDarkMode };
        load(page, [...PARTS, "eclass/dark-mode.js"]);
        await page.flush();
        return page;
    };
    const isDark = (page) => page.document.documentElement.classList.contains("dfe-dark");
    const message = async (page) => {
        const delivery = page.messages.send({ type: "eclass:darkModeSettingChanged" });
        await page.flush();
        assert.deepEqual(delivery.returned, []);
        assert.equal(isDark(page), false);
    };
    const switchTo = async (page, enableDarkMode) => {
        await page.chrome.storage.local.set({ [SETTINGS_KEY]: { enableDarkMode } });
        await page.flush();
    };
    const finishRead = async (page) => {
        await page.chrome.storage.local.set({ [COEX_KEY]: { betterDuet: "absent", betterEclass: "absent" } });
        await page.flush();
    };

    // Switched off again before the read is done: the message about "on" leaves no trace.
    const off = await pending(true);
    await message(off);
    await switchTo(off, false);
    await finishRead(off);
    assert.equal(isDark(off), false);
    assert.equal(off.document.getElementById("dfe-dark-mode"), null);

    // Switched on before the read is done: the setting read afterwards applies it.
    const on = await pending(false);
    await switchTo(on, true);
    await message(on);
    await finishRead(on);
    assert.equal(isDark(on), true);
});

// The parts only define functions, so every script of unit 5b gets all of them.
const PARTS_5B = [
    "base/coex-reader.js",
    "eclass/utils/settings.js",
    "eclass/utils/icons.js",
    "eclass/utils/controls.js",
    "eclass/utils/quiz-text.js",
    "eclass/utils/duet-guard.js",
];
const WEBCLASS = "https://eclass.doshisha.ac.jp/webclass";

// Each feature script of unit 5b, on a page and in a frame it acts in, and how that page shows that it ran.
const FEATURES_5B = {
    "eclass/content.js": {
        url: `${WEBCLASS}/course.php/101/my-reports`,
        html: '<a id="report" href="sample.pdf">report</a>',
        ran: (page) => page.document.getElementById("report").getAttribute("target") === "_blank",
    },
    "eclass/message-interceptor.js": {
        url: `${WEBCLASS}/messages.php/inbox`,
        html: "",
        ran: (page) => registered(page).nodes > 0,
    },
    "eclass/message-tools.js": {
        url: `${WEBCLASS}/messages.php/inbox`,
        html:
            '<form id="message-form"><input type="checkbox" name="id[]" value="1" />' +
            '<button type="submit" name="downloadmsg">ダウンロード</button></form>',
        ran: (page) => page.document.querySelector(".dfe-mark-all-read") !== null,
    },
    "eclass/attachment-opener.js": {
        url: `${WEBCLASS}/loadit.php?id=1`,
        html: '<a id="attachment" href="sample.pdf" onclick="return filedownload()">資料A</a>',
        ran: (page) => !page.document.getElementById("attachment").hasAttribute("onclick"),
    },
    "eclass/textbook-video-autoplay.js": {
        url: `${WEBCLASS}/txtbk_show_text.php?id=1`,
        name: "webclass_content",
        html: "<video></video>",
        ran: (page) => page.document.querySelector("video[data-dfe-autoplay-bound]") !== null,
    },
    "eclass/quiz-copy-button.js": {
        url: `${WEBCLASS}/dqstn_question.php`,
        name: "question",
        html: '<div class="question"><p>〇〇</p></div>',
        ran: (page) => page.document.querySelector(".dfe-quiz-copy-btn") !== null,
    },
    "eclass/quiz-export-controller.js": {
        url: `${WEBCLASS}/qstn_frame.php`,
        html: "",
        ran: (page) => page.window.__dfeQuizExportController !== undefined,
    },
    "eclass/quiz-export-all.js": {
        url: `${WEBCLASS}/dqstn_button.php`,
        name: "button",
        html: '<table><tbody><tr><td><input type="button" name="page_num" value="1" /></td></tr></tbody></table>',
        ran: (page) => page.document.querySelector(".dfe-quiz-export-controls") !== null,
    },
};

async function run5b(script, betterEclass, { readyState = "complete" } = {}) {
    const { url, name, html } = FEATURES_5B[script];
    const storage = { [COEX_KEY]: { betterDuet: "absent", betterEclass } };
    const page = createFrames({ url, name, html }, { storage }).top;
    page.document.readyState = readyState;
    const changes = [];
    const watcher = new page.window.MutationObserver((records) =>
        changes.push(...records.map((r) => `${r.type} ${r.target.localName} ${r.attributeName ?? ""}`)),
    );
    watcher.observe(page.document.documentElement, { childList: true, subtree: true, attributes: true });
    load(page, PARTS_5B);
    const before = Object.keys(page.window);
    const replaced = watchFunctions(page);
    load(page, [script]);
    await page.advance(61000);
    const globals = Object.keys(page.window).filter((key) => !before.includes(key));
    return { page, changes, globals, replaced: replaced() };
}

test("COEX-003: with BetterE-class enabled no 5b script touches the page, storage or listeners", async () => {
    assert.equal(Object.keys(FEATURES_5B).length, 8);
    for (const script of Object.keys(FEATURES_5B)) {
        for (const readyState of ["complete", "loading"]) {
            const { page, changes, globals, replaced } = await run5b(script, "enabled", { readyState });
            const label = `${script} (${readyState})`;

            assert.deepEqual(changes, [], label);
            assert.deepEqual(registered(page), NONE, label);
            assert.deepEqual(globals, [], label);
            assert.deepEqual(replaced, [], label);
            assert.deepEqual(page.storage.sets, [], label);
            assert.deepEqual(page.storage.removes, [], label);
            assert.deepEqual(page.storage.gets, [COEX_KEY], label);
            assert.deepEqual(page.pageStorage.calls, [], label);
            assert.deepEqual(page.posts, [], label);
            assert.deepEqual(page.opened, [], label);
            assert.deepEqual(page.logs, [], label);
        }
    }
});

// Without this, the test above would also pass on pages that the scripts never act on.
test("COEX-003: with unknown the 5b features run on the same pages", async () => {
    for (const [script, { ran }] of Object.entries(FEATURES_5B)) {
        const { page } = await run5b(script, "unknown");

        assert.ok(ran(page), script);
    }
});

// The parts only define functions, so every script of unit 5c gets all of them.
const PARTS_5C = [...PARTS_5B, "eclass/textbook-panel.js"];

// The chapter list of a textbook: one section with an attachment, and two video sections.
const CHAPTER = {
    url: `${WEBCLASS}/txtbk_show_chapter.php`,
    name: "webclass_chapter",
    html:
        '<div><table id="TOCLayout"><tbody><tr class="bkkhaki" data-page="1"><td>第1節</td>' +
        '<td><a href="file_down.php?file_name=a.pdf">資料A</a></td></tr></tbody></table></div>' +
        '<script id="json-data" type="application/json">{"contents_url":"/webclass/data/",' +
        '"text_urls":{"1":"loadit.php?file=a.m3u8","2":"loadit.php?file=b.m3u8"}}</script>',
};

// Each feature script of unit 5c, the frames it acts in, the frames it is loaded into, and how they show that
// it ran.
const FEATURES_5C = {
    "eclass/textbook-chapter-buttons.js": {
        frames: [CHAPTER],
        targets: ["webclass_chapter"],
        ran: (tree) => tree.frame("webclass_chapter").document.querySelector(".dfe-attachment-btns") !== null,
    },
    "eclass/textbook-loadit-extractor.js": {
        frames: [
            CHAPTER,
            {
                url: `${WEBCLASS}/loadit.php?file=a.pdf`,
                name: "webclass_content",
                html: '<a href="a.pdf" target="_blank">別ウィンドウ</a>',
            },
        ],
        targets: ["webclass_content"],
        ran: (tree) => tree.top.posts.some((post) => post.to === "webclass_chapter" && post.data.type === "pdfUrl"),
    },
    "eclass/textbook-video-download.js": {
        frames: [CHAPTER],
        targets: ["webclass_chapter"],
        settings: { enableVideoMergeDownload: true },
        ran: (tree) => tree.frame("webclass_chapter").document.getElementById("dfe-video-merge-download") !== null,
    },
    "eclass/quiz-attachment-buttons.js": {
        frames: [
            {
                url: `${WEBCLASS}/dqstn_answer.php`,
                name: "answer",
                html: '<p><a href="file_down.php?file_name=a.pdf" target="download">a.pdf</a></p>',
            },
            { url: `${WEBCLASS}/dqstn_button.php`, name: "button", html: "" },
        ],
        targets: ["answer"],
        ran: (tree) => tree.frame("answer").document.querySelector(".dfe-attachment-btns") !== null,
    },
    // The save parts: a PDF link sent from the question frame to the button frame, and a loadit.php link.
    "eclass/attachment-opener.js": {
        frames: [
            {
                url: `${WEBCLASS}/dqstn_button.php`,
                name: "button",
                html: '<table align="CENTER"><tbody><tr><td>Q.1</td></tr></tbody></table>',
            },
            {
                url: `${WEBCLASS}/loadit.php?file=a.pdf`,
                name: "question",
                html: '<p><a href="a.pdf" target="_blank">a</a></p><p><a href="loadit.php?file=b.pdf">資料B</a></p>',
            },
        ],
        targets: ["button", "question"],
        ran: (tree) =>
            tree.frame("button").document.querySelector(".dfe-quiz-download-btns") !== null &&
            tree.frame("question").document.querySelector(".dfe-download-btns") !== null,
    },
};

// The globals of a frame, with what the extension's namespace holds.
const globalsOf = (page) => [
    ...Object.keys(page.window),
    ...Object.keys(page.window.DefficaEclass).map((key) => `DefficaEclass.${key}`),
];

async function run5c(script, betterEclass, { readyState = "complete" } = {}) {
    const { frames, targets, settings = {} } = FEATURES_5C[script];
    const storage = { [COEX_KEY]: { betterDuet: "absent", betterEclass }, [SETTINGS_KEY]: settings };
    const tree = createFrames({ html: "", frames }, { storage });
    // A script may act on another frame than its own, so every frame is watched.
    const pages = [tree.top, ...frames.map(({ name }) => tree.frame(name))];
    const changes = [];
    pages.forEach((page) => {
        const watcher = new page.window.MutationObserver((records) =>
            changes.push(...records.map((r) => `${r.type} ${r.target.localName} ${r.attributeName ?? ""}`)),
        );
        watcher.observe(page.document.documentElement, { childList: true, subtree: true, attributes: true });
    });
    const replaced = pages.map(watchFunctions);
    const loaded = targets.map((name) => tree.frame(name));
    const added = loaded.map((page) => {
        page.document.readyState = readyState;
        load(page, PARTS_5C);
        const before = globalsOf(page);
        load(page, [script]);
        return () => globalsOf(page).filter((key) => !before.includes(key));
    });
    await tree.advance(61000);
    return {
        tree,
        pages,
        loaded,
        changes,
        globals: added.flatMap((read) => read()),
        replaced: replaced.flatMap((list) => list()),
    };
}

test("COEX-003: with BetterE-class enabled no 5c script touches the page, storage or listeners", async () => {
    assert.equal(Object.keys(FEATURES_5C).length, 5);
    for (const script of Object.keys(FEATURES_5C)) {
        for (const readyState of ["complete", "loading"]) {
            const { tree, pages, loaded, changes, globals, replaced } = await run5c(script, "enabled", { readyState });
            const label = `${script} (${readyState})`;

            assert.deepEqual(changes, [], label);
            pages.forEach((page) => assert.deepEqual(registered(page), NONE, label));
            assert.deepEqual(globals, [], label);
            assert.deepEqual(replaced, [], label);
            assert.deepEqual(tree.top.storage.sets, [], label);
            assert.deepEqual(tree.top.storage.removes, [], label);
            assert.deepEqual(
                tree.top.storage.gets,
                loaded.map(() => COEX_KEY),
                label,
            );
            assert.deepEqual(tree.top.pageStorage.calls, [], label);
            assert.deepEqual(tree.top.posts, [], label);
            loaded.forEach((page) => {
                assert.deepEqual(page.opened, [], label);
                assert.deepEqual(page.logs, [], label);
                assert.deepEqual(page.network.calls, [], label);
                assert.deepEqual(page.runtime.sent, [], label);
                assert.deepEqual(page.picker.calls, [], label);
            });
        }
    }
});

// Without this, the test above would also pass on pages that the scripts never act on.
test("COEX-003: with unknown the 5c features run on the same pages", async () => {
    for (const [script, { ran }] of Object.entries(FEATURES_5C)) {
        const { tree } = await run5c(script, "unknown");

        assert.ok(ran(tree), script);
    }
});
