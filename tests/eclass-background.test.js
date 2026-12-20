const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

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
                onMessage: {
                    addListener(listener) {
                        context.messageListener = listener;
                    },
                },
            },
            storage: {
                local: {
                    get(defaults, callback) {
                        callback(defaults);
                    },
                },
            },
            tabs: {
                create() {},
            },
        },
        console,
        fetch: fetchImplementation,
    };
    vm.createContext(context);
    // The worker keeps its functions inside a closure, so the ones under test are taken out as it loads.
    const source = fs.readFileSync("extension/eclass/background.js", "utf8");
    const exposed = source.replace(
        /\}\)\(\);\s*$/,
        "Object.assign(globalThis, { extractFileUrlFromHtml, resolveActualFileUrl, buildPreviewUrl, isStreamManifestUrl, sanitizeDownloadFilename });\n})();",
    );
    vm.runInContext(exposed, context);
    return context;
}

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

test("FILE-012: preview header rule covers marked e-class URLs without affecting unmarked requests", () => {
    const rules = JSON.parse(fs.readFileSync("extension/eclass/rules.json", "utf8"));
    const previewRule = rules.find((rule) => rule.id === 2);

    assert.equal(previewRule.condition.urlFilter, "||eclass.doshisha.ac.jp/*_preview=1*");
    assert.deepEqual(previewRule.condition.resourceTypes, ["main_frame", "sub_frame"]);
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

    assert.equal(asynchronous, false);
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
