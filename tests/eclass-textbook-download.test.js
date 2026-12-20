const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

// The script waits for the coexistence result, so the helpers appear only after that.
function loadDownloadHelpers() {
    let expose;
    const helpers = new Promise((resolve) => {
        expose = resolve;
    });
    const source = fs.readFileSync("extension/eclass/textbook-chapter-buttons.js", "utf8");
    const exposedSource = source.replace(
        /\}\)\(\);\s*$/,
        "window.__expose({ isStreamManifestUrl, selectDownloadTarget, getDownloadFilename });\n})();",
    );
    const context = {
        URL,
        Array,
        __expose: expose,
        DefficaCoexReader: {
            readCoex: async () => ({ betterDuet: "absent", betterEclass: "absent" }),
        },
        DefficaEclass: {
            settings: {
                getSettings() {
                    return new Promise(() => {});
                },
                onSettingsChanged() {},
            },
        },
        chrome: {
            storage: {
                sync: {
                    get() {},
                },
                onChanged: {
                    addListener() {},
                },
            },
        },
        console,
        window: null,
    };
    context.window = context;
    context.location = {
        href: "https://eclass.doshisha.ac.jp/webclass/txtbk_show_chapter.php",
        origin: "https://eclass.doshisha.ac.jp",
    };
    context.addEventListener = () => {};
    vm.createContext(context);
    vm.runInContext(exposedSource, context);
    return helpers;
}

test("FILE-007: prefers a downloadable file over a higher-priority stream manifest", async () => {
    const helpers = await loadDownloadHelpers();
    const result = helpers.selectDownloadTarget({
        fileDownloadUrl: "https://eclass.doshisha.ac.jp/webclass/file_down.php?file=master.m3u8",
        fileUrl: "https://eclass.doshisha.ac.jp/webclass/data/course/lecture.mp4",
    });

    assert.equal(result.selected.source, "fileUrl");
    assert.equal(result.selected.url, "https://eclass.doshisha.ac.jp/webclass/data/course/lecture.mp4");
    assert.equal(result.streamOnly, false);
});

test("FILE-007: reports stream-only content when every candidate is an m3u8 manifest", async () => {
    const helpers = await loadDownloadHelpers();
    const result = helpers.selectDownloadTarget({
        fileDownloadUrl: "https://eclass.doshisha.ac.jp/webclass/file_down.php?file=MASTER.M3U8",
        fileUrl: "https://eclass.doshisha.ac.jp/video/master.m3u8?token=abc#play",
    });

    assert.equal(result.selected, null);
    assert.equal(result.streamOnly, true);
});

test("FILE-007: keeps file names that contain a literal percent sign", async () => {
    const helpers = await loadDownloadHelpers();
    const url = `https://eclass.doshisha.ac.jp/webclass/file_down.php?file_name=${encodeURIComponent("100%達成.pdf")}`;

    assert.equal(helpers.getDownloadFilename({}, { source: "fileDownloadUrl", url }), "100%達成.pdf");
});

test("FILE-007: still decodes file names that arrive double-encoded", async () => {
    const helpers = await loadDownloadHelpers();
    const url = `https://eclass.doshisha.ac.jp/webclass/file_down.php?file_name=${encodeURIComponent(encodeURIComponent("資料.pdf"))}`;

    assert.equal(helpers.getDownloadFilename({}, { source: "fileDownloadUrl", url }), "資料.pdf");
});
