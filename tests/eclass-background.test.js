const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const { createPage, load } = require("./eclass-dom");

const ECLASS = "https://eclass.doshisha.ac.jp";
const DUET_REASON = "DUET の URL のため、保存もプレビューもしませんでした。";
const UNREADABLE_REASON = "URL を読み取れなかったため、保存もプレビューもしませんでした。";
const WORKER_TYPES = ["eclass:downloadDirect", "eclass:downloadWithDialog", "eclass:previewFile"];
const ECLASS_TYPES = [...WORKER_TYPES, "eclass:darkModeSettingChanged", "eclass:scheduleSettingsChanged"];

// Values made inside the vm context have that context's prototypes.
const plain = (value) => JSON.parse(JSON.stringify(value));

function createBackgroundContext(fetchImplementation = async () => ({ ok: true, status: 200, text: async () => "" })) {
    const context = {
        URL,
        DefficaEclass: {
            settings: {
                async getSetting() {
                    return false;
                },
            },
        },
        chrome: {
            downloads: {
                download() {},
            },
            runtime: {
                lastError: null,
            },
            tabs: {
                create() {},
            },
        },
        console,
        fetch: fetchImplementation,
    };
    vm.createContext(context);
    const run = (file, source = fs.readFileSync(file, "utf8")) => vm.runInContext(source, context);
    run("extension/base/router.js");
    run("extension/eclass/utils/duet-guard.js");
    // The worker keeps its functions inside a closure, so the ones under test are taken out as it loads.
    const source = fs.readFileSync("extension/eclass/background.js", "utf8");
    const exposed = source.replace(
        /\}\)\(\);\s*$/,
        "Object.assign(globalThis, { extractFileUrlFromHtml, resolveActualFileUrl, buildPreviewUrl, isStreamManifestUrl, sanitizeDownloadFilename });\n})();",
    );
    run("extension/eclass/background.js", exposed);
    // Messages reach the worker the way they do in Chrome: through the router.
    context.messageListener = context.DefficaRouter.dispatch;
    return context;
}

// A worker whose outgoing calls are all recorded. `page` is the HTML that every fetch answers with.
function createWorker({ page = "", status = 200, fetchError, downloadError, tabError, debug = false } = {}) {
    const calls = { fetch: [], download: [], tabs: [], logs: [] };
    const context = createBackgroundContext(async (url, options) => {
        calls.fetch.push({ url, options: plain(options) });
        if (fetchError) throw new TypeError(fetchError);
        return { ok: status >= 200 && status < 300, status, text: async () => page };
    });
    const log = (...args) => calls.logs.push(args);
    context.console = { log, warn: log, error: log };
    context.DefficaEclass.settings.getSetting = async () => debug;
    // chrome.runtime.lastError holds a message only while the callback of the failed call runs.
    const answer = (callback, error, value) => {
        context.chrome.runtime.lastError = error ? { message: error } : null;
        callback(error ? undefined : value);
        context.chrome.runtime.lastError = null;
    };
    context.chrome.downloads.download = (options, callback) => {
        calls.download.push(plain(options));
        answer(callback, downloadError, 11);
    };
    context.chrome.tabs.create = (options, callback) => {
        calls.tabs.push(plain(options));
        answer(callback, tabError, { id: 21 });
    };
    // Every one of the three types replies asynchronously (ECORE-004), so the listener must return true.
    const send = async (message, sender = {}) => {
        let respond;
        const response = new Promise((resolve) => {
            respond = resolve;
        });
        assert.equal(
            context.messageListener(message, sender, (value) => respond(plain(value))),
            true,
        );
        return response;
    };
    return { context, calls, send };
}

const assertNothingSent = (calls, label) => {
    assert.deepEqual([calls.fetch, calls.download, calls.tabs], [[], [], []], label);
};

function extract(context, html, sourceUrl = "https://eclass.doshisha.ac.jp/webclass/loadit.php?id=1") {
    context.fixtureHtml = html;
    context.fixtureSourceUrl = sourceUrl;
    return vm.runInContext("extractFileUrlFromHtml(fixtureHtml, fixtureSourceUrl)", context);
}

test("FILE-011: resolves relative attachment URLs against the intermediate page", () => {
    const context = createBackgroundContext();
    const result = extract(
        context,
        '<a href="../data/course/report.pdf?download=1" target="_blank">Report</a>',
        "https://eclass.doshisha.ac.jp/webclass/tools/loadit.php?id=1",
    );

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/webclass/data/course/report.pdf?download=1");
    assert.equal(result.reason, "target=_blank+extension");
});

test("FILE-011: decodes HTML entities in download links", () => {
    const context = createBackgroundContext();
    const result = extract(context, '<a href="download.php?file=report.pdf&amp;token=abc">Report</a>');

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/webclass/download.php?file=report.pdf&token=abc");
    assert.equal(result.reason, "download.php");
});

test("FILE-011: recognizes supported office attachment formats", () => {
    const context = createBackgroundContext();
    const result = extract(context, '<a href="files/grades.xlsx">Grades</a>');

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/webclass/files/grades.xlsx");
    assert.equal(result.reason, "extension");
});

test("FILE-011: reports why an intermediate page has no attachment candidates", () => {
    const context = createBackgroundContext();
    const result = extract(context, "<html><body>Login required</body></html>");

    assert.equal(result.url, null);
    assert.equal(result.reason, "no-anchors");
    assert.equal(result.candidateCount, 0);
});

test("FILE-011: reads unquoted href and target attributes", () => {
    const context = createBackgroundContext();
    const result = extract(context, "<a href=../data/course/notes.pdf target=_blank>Notes</a>");

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/data/course/notes.pdf");
    assert.equal(result.reason, "target=_blank+extension");
});

test("FILE-011: decodes numeric apostrophe entities in links", () => {
    const context = createBackgroundContext();
    const result = extract(context, '<a href="download.php?file=it&#39;s&#x26;.pdf&amp;t=1">File</a>');

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/webclass/download.php?file=it%27s&.pdf&t=1");
});

test("FILE-011: extracts files embedded without anchors", () => {
    const context = createBackgroundContext();
    const result = extract(
        context,
        '<img src="/webclass/images/icon.gif"><iframe src="/webclass/data/course/1/slides.pptx"></iframe>',
    );

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/webclass/data/course/1/slides.pptx");
    assert.equal(result.reason, "embedded");
    assert.equal(result.candidateCount, 1);
});

test("FILE-011: reads the data attribute of object elements", () => {
    const context = createBackgroundContext();
    const result = extract(
        context,
        "<object data='/webclass/data/course/1/report.pdf' type='application/pdf'></object>",
    );

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/webclass/data/course/1/report.pdf");
    assert.equal(result.reason, "embedded");
});

test("FILE-011: ignores embedded resources outside course data", () => {
    const context = createBackgroundContext();
    const result = extract(
        context,
        '<iframe src="/webclass/images/banner.png"></iframe><embed src="https://example.test/data/x.pdf"><iframe src="https://example.test/webclass/download.php?f=1"></iframe>',
    );

    assert.equal(result.url, null);
    assert.equal(result.reason, "no-matching-extension");
});

test("FILE-011: prefers anchors over embedded resources", () => {
    const context = createBackgroundContext();
    const result = extract(
        context,
        '<embed src="/webclass/data/course/1/preview.pdf"><a href="download.php?file=report.pdf">Report</a>',
    );

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/webclass/download.php?file=report.pdf");
    assert.equal(result.reason, "download.php");
});

test("FILE-011: accepts course data links with extensions outside the allowlist", () => {
    const context = createBackgroundContext();
    const result = extract(
        context,
        '<a href="index.php">Back</a><a href="/webclass/data/course/1/main.py">main.py</a>',
    );

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/webclass/data/course/1/main.py");
    assert.equal(result.reason, "course-data");
});

test("FILE-011: does not fall back to course data pages, scripts, or stream manifests", () => {
    const context = createBackgroundContext();
    const result = extract(
        context,
        '<a href="/webclass/data/course/1/index.html">Page</a><a href="/webclass/data/course/1/app.js">Script</a><a href="/webclass/data/course/1/master.m3u8">Stream</a>',
    );

    assert.equal(result.url, null);
    assert.equal(result.candidateCount, 3);
});

test("FILE-011: skips non-navigational and invalid hrefs without throwing", () => {
    const context = createBackgroundContext();
    const result = extract(
        context,
        '<a href="javascript:void(0)">x</a><a href="#top">y</a><a href="mailto:a@b.test">z</a><a href="http://[bad">w</a><a href="files/a.pdf">a</a>',
    );

    assert.equal(result.url, "https://eclass.doshisha.ac.jp/webclass/files/a.pdf");
    assert.equal(result.candidateCount, 1);
});

test("FILE-010: rejects unsuccessful intermediate-page responses", async () => {
    const context = createBackgroundContext(async () => ({
        ok: false,
        status: 403,
        text: async () => "Forbidden",
    }));
    context.fixtureSourceUrl = "https://eclass.doshisha.ac.jp/webclass/loadit.php?id=1";

    await assert.rejects(
        vm.runInContext("resolveActualFileUrl(fixtureSourceUrl)", context),
        /Failed to resolve file URL \(HTTP 403\)/,
    );
});

test("FILE-010: adds the preview marker before URL fragments", () => {
    const context = createBackgroundContext();
    context.fixtureUrl = "https://eclass.doshisha.ac.jp/webclass/files/report.pdf?download=1#page=2";

    const result = vm.runInContext("buildPreviewUrl(fixtureUrl)", context);

    assert.equal(result, "https://eclass.doshisha.ac.jp/webclass/files/report.pdf?download=1&_preview=1#page=2");
});

test("FILE-010: does not add preview markers to external URLs", () => {
    const context = createBackgroundContext();
    context.fixtureUrl = "https://example.test/report.pdf";

    assert.equal(vm.runInContext("buildPreviewUrl(fixtureUrl)", context), context.fixtureUrl);
});

test("FILE-012: rules 1 and 2 are the only e-class rules and rule 2 matches _preview=1", () => {
    const rules = JSON.parse(fs.readFileSync("extension/eclass/rules.json", "utf8"));

    assert.deepEqual(
        rules.map((rule) => rule.id),
        [1, 2],
    );
    assert.deepEqual(rules[1], {
        id: 2,
        priority: 1,
        action: { type: "modifyHeaders", responseHeaders: [{ header: "Content-Disposition", operation: "remove" }] },
        condition: {
            urlFilter: "||eclass.doshisha.ac.jp/*_preview=1*",
            resourceTypes: ["main_frame", "sub_frame"],
        },
    });
});

test("FILE-010: recognizes stream manifests in paths and encoded query values", () => {
    const context = createBackgroundContext();
    context.pathManifest = "https://eclass.doshisha.ac.jp/video/MASTER.M3U8?token=abc#play";
    context.queryManifest = "https://eclass.doshisha.ac.jp/webclass/file_down.php?file=video%2Fmaster.m3u8";
    context.videoFile = "https://eclass.doshisha.ac.jp/video/lecture.mp4?token=abc";

    assert.equal(vm.runInContext("isStreamManifestUrl(pathManifest)", context), true);
    assert.equal(vm.runInContext("isStreamManifestUrl(queryManifest)", context), true);
    assert.equal(vm.runInContext("isStreamManifestUrl(videoFile)", context), false);
});

test("FILE-010: does not start a guarded download for a stream manifest", () => {
    const context = createBackgroundContext();
    let downloadStarted = false;
    let response = null;
    context.chrome.downloads.download = () => {
        downloadStarted = true;
    };

    const asynchronous = context.messageListener(
        {
            type: "eclass:downloadDirect",
            url: "https://eclass.doshisha.ac.jp/video/master.m3u8",
            filename: "master.m3u8",
            rejectStreamManifest: true,
        },
        {},
        (value) => {
            response = value;
        },
    );

    assert.equal(asynchronous, true);
    assert.equal(response.streamOnly, true);
    assert.equal(downloadStarted, false);
});

function sanitize(context, name) {
    context.fixtureName = name;
    return vm.runInContext("sanitizeDownloadFilename(fixtureName)", context);
}

test("ECORE-006: replaces characters that chrome.downloads rejects in file names", () => {
    const context = createBackgroundContext();

    assert.equal(sanitize(context, 'a/b\\c:d*e?f"g<h>i|j.pdf'), "a_b_c_d_e_f_g_h_i_j.pdf");
    assert.equal(sanitize(context, "tab\tname\u0001.pdf"), "tab_name_.pdf");
    assert.equal(sanitize(context, "100%達成.pdf"), "100%達成.pdf");
});

test("ECORE-006: trims leading and trailing dots and spaces", () => {
    const context = createBackgroundContext();

    assert.equal(sanitize(context, "  report.pdf. "), "report.pdf");
    assert.equal(sanitize(context, ".."), undefined);
    assert.equal(sanitize(context, "   "), undefined);
    assert.equal(sanitize(context, undefined), undefined);
});

test("ECORE-006: prefixes reserved Windows device names", () => {
    const context = createBackgroundContext();

    assert.equal(sanitize(context, "CON.tar.gz"), "_CON.tar.gz");
    assert.equal(sanitize(context, "nul.txt"), "_nul.txt");
    assert.equal(sanitize(context, "lpt1"), "_lpt1");
    assert.equal(sanitize(context, "console.pdf"), "console.pdf");
});

test("ECORE-006: shortens long file names while keeping the extension", () => {
    const context = createBackgroundContext();
    const result = sanitize(context, `${"資料".repeat(150)}.pptx`);

    assert.equal(result.length, 200);
    assert.ok(result.endsWith("資料.pptx") || result.endsWith("資.pptx"));
});

test("ECORE-006: passes a sanitized file name to chrome.downloads and omits empty names", () => {
    const context = createBackgroundContext();
    const calls = [];
    context.chrome.downloads.download = (options, callback) => {
        calls.push(options);
        callback(1);
    };
    const send = (filename) =>
        context.messageListener(
            {
                type: "eclass:downloadDirect",
                url: "https://eclass.doshisha.ac.jp/webclass/data/course/1/a.pdf",
                filename,
            },
            {},
            () => {},
        );

    send("Q1: intro?.pdf");
    send("...");

    assert.equal(calls[0].filename, "Q1_ intro_.pdf");
    assert.equal("filename" in calls[1], false);
});

test("FILE-010: a direct file is saved without a fetch, with saveAs for downloadWithDialog", async () => {
    const url = `${ECLASS}/webclass/data/course01/sample.pdf`;

    for (const [type, saveAs] of [
        ["eclass:downloadDirect", false],
        ["eclass:downloadWithDialog", true],
    ]) {
        const { calls, send } = createWorker();

        assert.deepEqual(await send({ type, url, filename: "sample.pdf" }), { success: true, downloadId: 11 });
        assert.deepEqual(calls.download, [{ url, saveAs, filename: "sample.pdf" }]);
        assert.deepEqual(calls.fetch, []);
    }
});

test("FILE-010: an intermediate page is fetched once with credentials and the found file is saved", async () => {
    const page = '<a href="/webclass/data/course01/sample.pdf" target="_blank">sample</a>';

    for (const script of ["loadit.php", "file_down.php"]) {
        const url = `${ECLASS}/webclass/${script}?file=sample.pdf`;
        const { calls, send } = createWorker({ page });

        const response = await send({ type: "eclass:downloadDirect", url, filename: "sample.pdf" });

        assert.deepEqual(response, { success: true, downloadId: 11 });
        assert.deepEqual(calls.fetch, [{ url, options: { credentials: "include" } }]);
        assert.deepEqual(calls.download, [
            { url: `${ECLASS}/webclass/data/course01/sample.pdf`, saveAs: false, filename: "sample.pdf" },
        ]);
    }
});

test("FILE-010: HTTP 500 and a page without a link return their messages", async () => {
    const url = `${ECLASS}/webclass/loadit.php?file=sample.pdf`;

    for (const [type, notFound] of [
        ["eclass:downloadDirect", "ファイルのダウンロードリンクが見つかりませんでした。"],
        ["eclass:downloadWithDialog", "ファイルのダウンロードリンクが見つかりませんでした。"],
        ["eclass:previewFile", "ファイルのプレビューリンクが見つかりませんでした。"],
    ]) {
        const failed = createWorker({ status: 500 });
        const empty = createWorker({ page: "<p>〇〇</p>" });

        assert.deepEqual(await failed.send({ type, url }), { error: "Failed to resolve file URL (HTTP 500)" });
        assert.deepEqual(await empty.send({ type, url }), { error: notFound });
        for (const { calls } of [failed, empty]) {
            assert.deepEqual([calls.download, calls.tabs], [[], []], type);
        }
    }
});

test("FILE-010: rejectStreamManifest returns streamOnly for an m3u8", async () => {
    const direct = `${ECLASS}/webclass/data/course01/index.m3u8`;
    const intermediate = `${ECLASS}/webclass/loadit.php?file=a`;
    const page = '<a href="download.php?file=course01%2Findex.m3u8">stream</a>';

    for (const url of [direct, intermediate]) {
        const rejecting = createWorker({ page });
        const saving = createWorker({ page });
        const message = { type: "eclass:downloadDirect", url };

        assert.deepEqual(await rejecting.send({ ...message, rejectStreamManifest: true }), { streamOnly: true });
        assert.deepEqual(rejecting.calls.download, [], url);
        assert.deepEqual(await saving.send(message), { success: true, downloadId: 11 });
        assert.equal(saving.calls.download.length, 1, url);
    }
});

test("FILE-010: the preview tab opens next to the sender with _preview=1", async () => {
    const file = `${ECLASS}/webclass/data/course01/sample.pdf`;
    const direct = createWorker();
    const found = createWorker({ page: '<a href="/webclass/data/course01/sample.pdf" target="_blank"></a>' });

    const response = await direct.send({ type: "eclass:previewFile", url: `${file}?x=1` }, { tab: { index: 3 } });
    await found.send({ type: "eclass:previewFile", url: `${ECLASS}/webclass/loadit.php?file=sample.pdf` });

    assert.deepEqual(response, { success: true, tabId: 21 });
    assert.deepEqual(direct.calls.tabs, [{ url: `${file}?x=1&_preview=1`, active: true, index: 4 }]);
    assert.deepEqual(direct.calls.fetch, []);
    // A sender without a tab gets no index.
    assert.deepEqual(found.calls.tabs, [{ url: `${file}?_preview=1`, active: true }]);
    assert.equal(found.calls.fetch.length, 1);
    assert.deepEqual([...direct.calls.download, ...found.calls.download], []);
});

test("FILE-011: each priority step picks its candidate", () => {
    const context = createBackgroundContext();
    const source = `${ECLASS}/webclass/loadit.php?file=a`;
    const cases = [
        ['<a href="data/x.txt"></a><a href="/webclass/download.php?id=1"></a>', "/webclass/download.php?id=1"],
        ['<a href="a.pdf"></a><a href="b.pdf" target="_BLANK"></a>', "/webclass/b.pdf"],
        ["<a href='c.docx?x=1&amp;y=2'>", "/webclass/c.docx?x=1&y=2"],
        ['<iframe src="/webclass/data/course01/sample.pdf"></iframe>', "/webclass/data/course01/sample.pdf"],
        ['<iframe src="https://example.com/data/sample.pdf"></iframe>', null],
        ['<a href="/webclass/data/course01/sample.key"></a>', "/webclass/data/course01/sample.key"],
        ['<a href="#"></a><a href="javascript:void(0)"></a><a href="/webclass/data/x.php"></a>', null],
    ];

    for (const [html, path] of cases) {
        assert.equal(extract(context, html, source).url, path && `${ECLASS}${path}`, html);
    }
});

test("ECORE-008: a DUET url or a DUET link on the page reaches no fetch, download or tab", async () => {
    const refused = [
        ["https://duet.doshisha.ac.jp/gakusei/〇〇.pdf", DUET_REASON],
        ["HTTP://DUET.doshisha.ac.jp:8080/x.pdf", DUET_REASON],
        ["https://duet.doshisha.ac.jp./x.pdf", DUET_REASON],
        // It would be read as an intermediate page, so the check has to come before that.
        ["https://duet.doshisha.ac.jp/gakusei/loadit.php?file=x.pdf", DUET_REASON],
        ["https://duet.doshisha.ac.jp/gakusei/index.m3u8", DUET_REASON],
        ["〇〇.pdf", UNREADABLE_REASON],
        ["loadit.php?file=x.pdf", UNREADABLE_REASON],
        [undefined, UNREADABLE_REASON],
    ];
    const links = [
        "https://duet.doshisha.ac.jp/gakusei/〇〇.pdf",
        "HTTPS://DUET.DOSHISHA.AC.JP.:8443/x.pdf",
        "//duet.doshisha.ac.jp/x.pdf",
        "https://duet.doshisha.ac.jp/gakusei/download.php?file=index.m3u8",
    ];

    for (const type of WORKER_TYPES) {
        for (const [url, error] of refused) {
            const { calls, send } = createWorker();
            const label = `${type} ${url}`;

            assert.deepEqual(await send({ type, url, rejectStreamManifest: true }), { error }, label);
            assertNothingSent(calls, label);
        }
        for (const link of links) {
            const { calls, send } = createWorker({ page: `<a href="${link}" target="_blank"></a>` });
            const url = `${ECLASS}/webclass/loadit.php?file=〇〇演習.pdf`;
            const label = `${type} ${link}`;

            const response = await send({ type, url, rejectStreamManifest: true });

            assert.deepEqual(response, { error: DUET_REASON }, label);
            assert.deepEqual(
                calls.fetch.map((call) => call.url),
                [url],
                label,
            );
            assert.deepEqual([calls.download, calls.tabs], [[], []], label);
        }
    }

    const allowed = createWorker();
    await allowed.send({ type: "eclass:downloadDirect", url: `${ECLASS}/webclass/data/〇〇演習.pdf` });
    assert.equal(allowed.calls.download.length, 1);
});

test("ECORE-008: a url that is neither http nor https reaches no fetch, download or tab", async () => {
    const reason = "http と https 以外の URL のため、保存もプレビューもしませんでした。";
    const refused = [
        ["view-source:https://duet.doshisha.ac.jp/x.pdf", reason],
        ['javascript:void("x.pdf")', reason],
        ["data:application/pdf,x", reason],
        ["blob:https://eclass.doshisha.ac.jp/x.pdf", reason],
        // It would be read as an intermediate page, so the check has to come before that.
        [`view-source:${ECLASS}/webclass/loadit.php?file=x.pdf`, reason],
        // A DUET host keeps the DUET text under any scheme.
        ["ftp://duet.doshisha.ac.jp/x.pdf", DUET_REASON],
    ];

    for (const type of WORKER_TYPES) {
        for (const [url, error] of refused) {
            const { calls, send } = createWorker();
            const label = `${type} ${url}`;

            assert.deepEqual(await send({ type, url, rejectStreamManifest: true }), { error }, label);
            assertNothingSent(calls, label);
        }

        // The same for a url picked from the intermediate page; no other link is tried.
        const { calls, send } = createWorker({
            page: '<a href="view-source:https://duet.doshisha.ac.jp/x.pdf" target="_blank"></a><a href="a.pdf"></a>',
        });
        const url = `${ECLASS}/webclass/loadit.php?file=〇〇演習.pdf`;

        assert.deepEqual(await send({ type, url }), { error: reason }, type);
        assert.deepEqual(
            calls.fetch.map((call) => call.url),
            [url],
            type,
        );
        assert.deepEqual([calls.download, calls.tabs], [[], []], type);
    }

    // Plain http and another host are still served.
    const allowed = createWorker();
    await allowed.send({ type: "eclass:downloadDirect", url: "http://example.com/x.pdf" });
    assert.equal(allowed.calls.download.length, 1);
});

test("ECORE-006: the file name examples", async () => {
    const context = createBackgroundContext();
    const cases = [
        ["〇〇演習: 第1回?.pdf", "〇〇演習_ 第1回_.pdf"],
        ["  .資料.pdf. ", "資料.pdf"],
        ["第1回\t資料\n.pdf", "第1回_資料_.pdf"],
        ["〇〇   演習.pdf", "〇〇 演習.pdf"],
        ["CON.txt", "_CON.txt"],
        ["com1", "_com1"],
        ["console.txt", "console.txt"],
        [`${"a".repeat(246)}.pdf`, `${"a".repeat(196)}.pdf`],
        ["...", undefined],
        [null, undefined],
        [1, undefined],
    ];

    for (const [name, expected] of cases) {
        assert.equal(sanitize(context, name), expected, String(name));
    }

    const url = `${ECLASS}/webclass/data/〇〇演習.pdf`;
    const { calls, send } = createWorker();
    await send({ type: "eclass:downloadDirect", url, filename: "〇〇演習: 第1回?.pdf" });
    await send({ type: "eclass:downloadDirect", url, filename: "..." });
    assert.deepEqual(calls.download, [
        { url, saveAs: false, filename: "〇〇演習_ 第1回_.pdf" },
        { url, saveAs: false },
    ]);
});

test("FILE-011: a DUET candidate is refused without picking the e-class link after it", async () => {
    const page =
        '<a href="https://duet.doshisha.ac.jp/gakusei/sample.pdf" target="_blank"></a>' +
        '<a href="/webclass/data/course01/sample.pdf"></a>';

    for (const type of WORKER_TYPES) {
        const { calls, send } = createWorker({ page });

        const response = await send({ type, url: `${ECLASS}/webclass/loadit.php?file=sample.pdf` });

        assert.deepEqual(response, { error: DUET_REASON }, type);
        assert.equal(calls.fetch.length, 1, type);
        assert.deepEqual([calls.download, calls.tabs], [[], []], type);
    }
});

test("FILE-010: a refused download and a failed fetch return their error", async () => {
    const file = `${ECLASS}/webclass/data/course01/sample.pdf`;
    const intermediate = `${ECLASS}/webclass/loadit.php?file=sample.pdf`;
    const refused = createWorker({ downloadError: "Invalid filename" });
    const untabbed = createWorker({ tabError: "Tabs cannot be edited right now." });

    assert.deepEqual(await refused.send({ type: "eclass:downloadDirect", url: file }), { error: "Invalid filename" });
    assert.deepEqual(await untabbed.send({ type: "eclass:previewFile", url: file }), {
        error: "Tabs cannot be edited right now.",
    });
    for (const type of WORKER_TYPES) {
        const offline = createWorker({ fetchError: "Failed to fetch" });

        assert.deepEqual(await offline.send({ type, url: intermediate }), { error: "Failed to fetch" }, type);
        assert.deepEqual([offline.calls.download, offline.calls.tabs], [[], []], type);
    }
});

test("FILE-010: the debug log of a failure has no HTML", async () => {
    const url = `${ECLASS}/webclass/loadit.php?file=sample.pdf`;
    const page = "<p>page-body-marker</p>";
    const debugging = createWorker({ page, debug: true });
    const quiet = createWorker({ page });

    await debugging.send({ type: "eclass:downloadDirect", url });
    await quiet.send({ type: "eclass:downloadDirect", url });

    assert.deepEqual(plain(debugging.calls.logs), [
        [
            "[Deffica] File URL extraction failed",
            { sourceUrl: url, htmlLength: page.length, candidateCount: 0, reason: "no-anchors" },
        ],
    ]);
    assert.deepEqual(quiet.calls.logs, []);
});

test("BASE-001: eclass types reach only the e-class handler, and no other service worker or popup file adds an onMessage listener", () => {
    const { context, calls } = createWorker();
    const duet = [];
    context.DefficaRouter.register("duet", ["duet:ping"], (message) => duet.push(message.type));
    const url = `${ECLASS}/webclass/data/course01/sample.pdf`;
    const dispatch = (type) => context.messageListener({ type, url }, {}, () => {});

    for (const type of WORKER_TYPES) {
        assert.equal(dispatch(type), true, type);
    }
    for (const type of ["downloadDirect", "previewFile", ...ECLASS_TYPES.slice(WORKER_TYPES.length)]) {
        assert.equal(dispatch(type), false, type);
    }
    assert.deepEqual([calls.download.length, calls.tabs.length], [2, 1]);
    assert.deepEqual(duet, []);

    const worker = fs.readFileSync("extension/background.js", "utf8");
    const imported = [...worker.match(/importScripts\(([^)]*)\)/)[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    assert.ok(imported.includes("eclass/background.js"));
    const popup = fs
        .readdirSync("extension/popup", { recursive: true })
        .filter((file) => file.endsWith(".js"))
        .map((file) => `popup/${file}`);
    // A port's own onMessage (the DUET keep-alive) is not the runtime message channel.
    const listeners = ["background.js", ...imported, ...popup].filter((file) =>
        /(?<!port\.)onMessage\.addListener/.test(fs.readFileSync(`extension/${file}`, "utf8")),
    );
    assert.deepEqual(listeners, ["base/router.js"]);
});

test("ECORE-004: every sendMessage type in eclass/ and popup/ is one of the five eclass types", () => {
    const files = ["extension/eclass", "extension/popup"].flatMap((dir) =>
        fs
            .readdirSync(dir, { recursive: true })
            .filter((file) => file.endsWith(".js"))
            .map((file) => `${dir}/${file}`),
    );
    const named = new Set();

    for (const file of files) {
        const source = fs.readFileSync(file, "utf8");
        const after = (match) => source.slice(match.index + match[0].length);

        for (const [, type] of source.matchAll(/["'`](eclass:[^"'`]*)["'`]/g)) named.add(type);
        assert.doesNotMatch(
            source,
            /["'`](downloadDirect|downloadWithDialog|previewFile|darkModeSettingChanged|scheduleSettingsChanged)["'`]/,
            file,
        );
        // A message is written in place, gets its `type` from a helper, or is popup's pass-through.
        for (const match of source.matchAll(/sendMessage\w*\(/g)) {
            assert.match(after(match), /^\s*(?:(?:tab\.id|tabId),\s*)?(?:\{\s*type(?:,|:\s*"eclass:)|message\b)/, file);
        }
        // The helpers that take the type as an argument get it written in place.
        for (const match of source.matchAll(/(?<!function )\brequest(?:Background|Download)\(/g)) {
            assert.match(after(match), /^\s*"eclass:/, file);
        }
    }

    assert.deepEqual([...named].sort(), [...ECLASS_TYPES].sort());
});

test("ECORE-004: the dark mode script ignores the unprefixed type", async () => {
    const settings = { enableDarkMode: true };
    const page = createPage("<p>〇〇</p>");
    page.storage.items["deffica:eclass:settings"] = { enableDarkMode: false };
    load(page, ["base/coex-reader.js", "eclass/utils/settings.js", "eclass/dark-mode.js"]);
    await page.flush();
    page.storage.items["deffica:eclass:settings"] = settings;
    const isDark = () => page.document.documentElement.classList.contains("dfe-dark");
    const receive = async (type) => {
        page.messages.send({ type, settings });
        await page.flush();
    };

    await receive("darkModeSettingChanged");
    assert.equal(isDark(), false);

    await receive("eclass:darkModeSettingChanged");
    assert.equal(isDark(), true);
});
