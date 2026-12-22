const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { createPage, load } = require("./eclass-dom");

// The stream fixtures show generated test patterns ("a" to "g") or plain black; nothing comes from e-class.
// "h" (1920x1080, 48 kHz stereo) and "i" (1920x1200, 32 kHz mono) are one black, silent second each, made in
// their own directory with:
//   ffmpeg -f lavfi -i color=black:size=1920x1080:rate=5 -f lavfi -i anullsrc=r=48000:cl=stereo -t 1
//     -c:v libx264 -preset veryslow -crf 40 -bf 0 -pix_fmt yuv420p -c:a aac -b:a 32k
//     -f hls -hls_time 10 -hls_playlist_type vod -hls_segment_filename seg%d.ts index.m3u8
//   and for "i": size=1920x1200 and anullsrc=r=32000:cl=mono.
const FIXTURE_DIR = path.join(__dirname, "fixtures", "hls");

const SETTINGS_KEY = "deffica:eclass:settings";
const ORIGIN = "https://eclass.doshisha.ac.jp";
const CHAPTER_URL = `${ORIGIN}/webclass/txtbk_show_chapter.php`;
const CONTENTS = "/webclass/data/course01/";
const BASE = `${ORIGIN}${CONTENTS}`;
// The order the chapter frame loads them in, with the guard before the converter.
const SCRIPTS = [
    "base/coex-reader.js",
    "eclass/utils/settings.js",
    "eclass/utils/icons.js",
    "eclass/utils/controls.js",
    "eclass/textbook-panel.js",
    "vendor/mux.js/mux-mp4.min.js",
    "eclass/utils/duet-guard.js",
    "eclass/utils/hls-mp4.js",
    "eclass/textbook-video-download.js",
    "eclass/textbook-chapter-buttons.js",
];
const TITLES = ["〇〇の概要", "〇〇の基礎"];
const SAVED = "保存しました: 〇〇の概要.mp4";
const FAILED = "動画を保存できませんでした。";
const BUSY = "別の動画を保存しています。完了してから再度お試しください。";

// One row and one text_urls entry per section.
function chapterHtml({ files, titles, contentsUrl }) {
    const rows = files.map(
        (file, index) =>
            `<tr${index === 0 ? ' class="bkkhaki"' : ""} data-page="${index + 1}"><td>第${index + 1}節</td><td></td>` +
            `<td>${titles[index] ? `<span>${titles[index]}</span>` : ""}</td><td></td></tr>`,
    );
    const textUrls = Object.fromEntries(files.map((file, index) => [index + 1, `loadit.php?file=${file}`]));
    const data = JSON.stringify({ contents_url: contentsUrl, text_urls: textUrls });
    return (
        `<div><table id="TOCLayout"><tbody>${rows.join("")}</tbody></table></div>` +
        `<script id="json-data" type="application/json">${data}</script>`
    );
}

// A playlist or segment of a fixture, named by the last two parts of the URL; "video" stands for fixture "a".
function fixture(url) {
    const [directory, file] = new URL(url).pathname.split("/").slice(-2);
    return { body: fs.readFileSync(path.join(FIXTURE_DIR, directory === "video" ? "a" : directory, file)) };
}

/**
 * The chapter frame with every part loaded.
 * @param {{files?: string[], titles?: string[], contentsUrl?: string, settings?: object}} [options]
 */
async function chapter({ files = ["video/index.m3u8"], titles = TITLES, contentsUrl = CONTENTS, settings = {} } = {}) {
    const page = createPage(chapterHtml({ files, titles, contentsUrl }), { url: CHAPTER_URL });
    page.storage.items[SETTINGS_KEY] = settings;
    page.network.respond = fixture;
    load(page, SCRIPTS);
    await page.flush();
    return page;
}

const panel = (page) => page.document.getElementById("dfe-textbook-panel");
const part = (page, role) => panel(page).querySelector(`[data-dfe-role="${role}"]`);
const panelButton = (page, label) =>
    [...part(page, "current").querySelectorAll("button")].find((button) => button.textContent === label);
const mergeButtons = (page) => [...page.document.querySelectorAll("#dfe-video-merge-download")];
const progressText = (page) => part(page, "progress").querySelector(".dfe-progress__text").textContent;
const fetched = (page) => page.network.calls.map((call) => call.url);
const downloads = (page) => page.linkClicks.map((click) => click.download);

// The role and the text of the panel's message, or null while there is none.
function messageOf(page) {
    const message = part(page, "message");
    return message.hidden ? null : [message.getAttribute("role"), message.textContent];
}

async function press(page, label) {
    panelButton(page, label).click();
    await page.flush();
}

// What e-class does when the reader moves to another section; the panel is rebuilt 100 ms later.
async function moveTo(page, number) {
    const rows = [...page.document.querySelectorAll("#TOCLayout tr[data-page]")];
    rows.forEach((row) => row.classList.remove("bkkhaki"));
    rows[number - 1].classList.add("bkkhaki");
    await page.advance(100);
}

// The length in the movie header of a saved MP4.
async function movieSeconds(blob) {
    const bytes = Buffer.from(await blob.arrayBuffer());
    const mvhd = bytes.indexOf("mvhd") - 4;
    return bytes.readUInt32BE(mvhd + 24) / bytes.readUInt32BE(mvhd + 20);
}

function addMaterialTitle(page, text) {
    const element = page.document.createElement("div");
    element.setAttribute("id", "WsTitle");
    element.textContent = text;
    page.document.body.append(element);
}

test("VIDEO-002: save clicks a link named after the section and reports it", async () => {
    const page = await chapter();
    const progress = [];
    page.network.respond = (url) => {
        if (url.endsWith(".ts")) progress.push(progressText(page));
        return fixture(url);
    };
    const button = panelButton(page, "保存");

    await press(page, "保存");

    assert.deepEqual(
        page.linkClicks.map(({ download, href, connected }) => [download, href, connected]),
        [["〇〇の概要.mp4", page.objectUrls.created[0].url, true]],
    );
    assert.equal(page.objectUrls.created[0].blob.type, "video/mp4");
    assert.deepEqual(messageOf(page), ["status", SAVED]);
    assert.equal(progress[0], "動画を取得しています 0%");
    assert.equal(part(page, "progress").hidden, true);
    assert.equal(button.dataset.dfeState, "success");
    assert.equal(button.hasAttribute("aria-busy"), false);
    assert.deepEqual(page.picker.calls, []);

    await page.advance(5000);
    assert.equal(messageOf(page), null);
    assert.deepEqual(page.objectUrls.revoked, []);
    await page.advance(55000);
    assert.deepEqual(page.objectUrls.revoked, [page.objectUrls.created[0].url]);
});

test("VIDEO-002: the highest bandwidth variant is used, fetched as D2 says", async () => {
    const page = await chapter();
    const master = [
        "#EXTM3U",
        "#EXT-X-STREAM-INF:BANDWIDTH=800000",
        "low/index.m3u8",
        "#EXT-X-STREAM-INF:BANDWIDTH=2000000",
        "a/index.m3u8",
    ].join("\n");
    page.network.respond = (url) => (url === `${BASE}video/index.m3u8` ? { body: master } : fixture(url));

    await press(page, "保存");

    assert.deepEqual(downloads(page), ["〇〇の概要.mp4"]);
    // D2: the master is read twice, as BetterE-class does. The other variant is never read.
    assert.deepEqual(fetched(page), [
        `${BASE}video/index.m3u8`,
        `${BASE}video/index.m3u8`,
        `${BASE}video/a/index.m3u8`,
        `${BASE}video/a/seg0.ts`,
        `${BASE}video/a/seg1.ts`,
    ]);
    // Credentials are included and redirects are left to their default.
    page.network.calls.forEach((call) => assert.deepEqual(call.options, { credentials: "include" }));
});

test("VIDEO-002: a segment is retried twice, then fails with HTTP 500; an HTML body fails", async () => {
    const attempts = (page) => fetched(page).filter((url) => url.endsWith("seg1.ts")).length;
    const failSegment = async (failures, response) => {
        const page = await chapter();
        let left = failures;
        page.network.respond = (url) => (url.endsWith("seg1.ts") && left-- > 0 ? response : fixture(url));
        const button = panelButton(page, "保存");
        await press(page, "保存");
        return { page, button };
    };

    const retried = await failSegment(2, { status: 500 });
    assert.equal(attempts(retried.page), 3);
    assert.deepEqual(downloads(retried.page), ["〇〇の概要.mp4"]);

    const failed = await failSegment(3, { status: 500 });
    assert.equal(attempts(failed.page), 3);
    assert.deepEqual(downloads(failed.page), []);
    assert.deepEqual(messageOf(failed.page), ["alert", `${FAILED}HTTP 500`]);
    assert.equal(failed.button.dataset.dfeState, "error");
    assert.equal(part(failed.page, "progress").hidden, true);

    const login = await failSegment(3, { body: "<html><body>login</body></html>".padEnd(376, " ") });
    assert.deepEqual(downloads(login.page), []);
    assert.deepEqual(messageOf(login.page), [
        "alert",
        `${FAILED}動画データではない応答を受け取りました（ログインが切れた可能性があります）`,
    ]);
});

test("VIDEO-002: save-as opens the picker before any fetch, and cancel fetches nothing", async () => {
    const page = await chapter();
    const open = page.window.showSaveFilePicker;
    const fetchedAtPicker = [];
    page.window.showSaveFilePicker = (options) => {
        fetchedAtPicker.push(page.network.calls.length);
        return open(options);
    };

    panelButton(page, "保存先").click();
    // Chrome only opens the picker with the click's user activation: it is called before the click returns.
    assert.deepEqual(fetchedAtPicker, [0]);
    await page.flush();

    assert.deepEqual(page.picker.calls, [
        { suggestedName: "〇〇の概要.mp4", types: [{ description: "MP4 動画", accept: { "video/mp4": [".mp4"] } }] },
    ]);
    assert.deepEqual(
        page.picker.writes.map((blob) => blob.type),
        ["video/mp4"],
    );
    assert.equal(page.picker.closed, 1);
    assert.deepEqual(downloads(page), []);
    assert.deepEqual(messageOf(page), ["status", SAVED]);

    const cancelled = await chapter();
    cancelled.picker.failure = "AbortError";
    const button = panelButton(cancelled, "保存先");
    await press(cancelled, "保存先");

    assert.equal(cancelled.picker.calls.length, 1);
    assert.deepEqual(fetched(cancelled), []);
    assert.deepEqual(downloads(cancelled), []);
    assert.equal(messageOf(cancelled), null);
    assert.equal(button.hasAttribute("aria-busy"), false);

    // Q-VIDEO-2: a browser without the picker saves through a link.
    const without = await chapter();
    without.window.showSaveFilePicker = undefined;
    await press(without, "保存先");
    assert.deepEqual(downloads(without), ["〇〇の概要.mp4"]);
});

test("VIDEO-002: a second save during a save is refused without a fetch", async () => {
    const page = await chapter({ files: ["video/index.m3u8", "b/index.m3u8"] });
    let release = null;
    page.network.respond = (url) =>
        url === `${BASE}video/seg0.ts`
            ? new Promise((resolve) => {
                  release = () => resolve(fixture(url));
              })
            : fixture(url);
    await press(page, "保存");
    const before = fetched(page);

    // The busy button ignores the click.
    assert.equal(panelButton(page, "保存").getAttribute("aria-busy"), "true");
    await press(page, "保存");
    assert.equal(messageOf(page), null);

    await press(page, "保存先");
    assert.deepEqual(messageOf(page), ["alert", BUSY]);
    assert.deepEqual(page.picker.calls, []);

    // The next section has a new button, which is not busy.
    await moveTo(page, 2);
    page.window.DefficaEclass.textbookPanel.clearMessage();
    await press(page, "保存");
    assert.deepEqual(messageOf(page), ["alert", BUSY]);
    assert.deepEqual(fetched(page), before);

    release();
    await page.flush();
    assert.deepEqual(downloads(page), ["〇〇の概要.mp4"]);
});

test("VIDEO-002: the next save clears the old error, a cancelled picker keeps it", async () => {
    const page = await chapter();
    page.network.respond = () => ({ status: 500 });
    const error = ["alert", `${FAILED}HTTP 500`];
    await press(page, "保存");
    assert.deepEqual(messageOf(page), error);

    const send = page.window.fetch;
    const shown = [];
    page.window.fetch = (...args) => {
        shown.push(messageOf(page));
        return send(...args);
    };
    await press(page, "保存");
    assert.deepEqual(shown, [null]);
    assert.deepEqual(messageOf(page), error);

    page.picker.failure = "AbortError";
    await press(page, "保存先");
    assert.deepEqual(messageOf(page), error);
    assert.equal(shown.length, 1);
});

test("VIDEO-002: file name examples", async () => {
    const page = await chapter({ titles: [] });
    const { toMp4Filename } = page.window.DefficaEclass.hlsMp4;

    assert.equal(toMp4Filename("第1回: 〇〇?"), "第1回_ 〇〇_.mp4");
    assert.equal(toMp4Filename("〇〇.m3u8"), "〇〇.mp4");
    assert.equal(toMp4Filename(""), "video.mp4");

    // A section whose row has no title is named after its number.
    await press(page, "保存");
    assert.deepEqual(downloads(page), ["section-1.mp4"]);
});

const TWO = ["a/index.m3u8", "b/index.m3u8"];
const MERGE_ON = { enableVideoMergeDownload: true };

test("VIDEO-004: the merge button appears with two video sections, ignores enableDirectDownload and follows its switch live", async () => {
    const page = await chapter({ files: TWO, settings: MERGE_ON });
    const [button] = mergeButtons(page);
    assert.equal(mergeButtons(page).length, 1);
    assert.equal(button.textContent, "全2本を結合して保存");
    assert.equal(button.title, "この教材の動画2本を順番に結合し、1つのMP4として保存します");
    assert.equal(button.classList.contains("dfe-btn--primary"), true);
    assert.equal(part(page, "merge").contains(button), true);

    const one = await chapter({ files: ["a/index.m3u8", "〇〇資料.pdf"], settings: MERGE_ON });
    assert.deepEqual(mergeButtons(one), []);
    const off = await chapter({ files: TWO });
    assert.deepEqual(mergeButtons(off), []);

    const noDownload = await chapter({ files: TWO, settings: { ...MERGE_ON, enableDirectDownload: false } });
    assert.equal(mergeButtons(noDownload).length, 1);

    const set = async (enableVideoMergeDownload) => {
        await page.chrome.storage.local.set({ [SETTINGS_KEY]: { enableVideoMergeDownload } });
        await page.flush();
    };
    await set(false);
    assert.deepEqual(mergeButtons(page), []);
    await set(true);
    assert.equal(mergeButtons(page).length, 1);
});

test("VIDEO-004: two matching sections make one MP4 named after the material", async () => {
    const page = await chapter({ files: TWO, settings: MERGE_ON });
    addMaterialTitle(page, "> 〇〇の教材");
    const progress = [];
    page.network.respond = (url) => {
        if (url.endsWith(".ts")) progress.push(progressText(page));
        return fixture(url);
    };

    mergeButtons(page)[0].click();
    await page.flush();

    assert.deepEqual(downloads(page), ["〇〇の教材.mp4"]);
    assert.deepEqual(messageOf(page), ["status", "保存しました: 〇〇の教材.mp4"]);
    // Q-VIDEO-2: the merged video is never saved through the picker.
    assert.deepEqual(page.picker.calls, []);
    assert.equal(progress[0], "動画2本を取得しています 0%");
    // Every playlist is read before the first segment.
    assert.deepEqual(fetched(page), [
        `${BASE}a/index.m3u8`,
        `${BASE}b/index.m3u8`,
        `${BASE}a/seg0.ts`,
        `${BASE}a/seg1.ts`,
        `${BASE}b/seg0.ts`,
    ]);
    // The video of fixture "a" lasts 2 seconds and that of "b" 1 second.
    assert.ok(Math.abs((await movieSeconds(page.objectUrls.created[0].blob)) - 3) <= 0.5);
});

test("VIDEO-004: different size and audio stop with the mismatch message", async () => {
    const page = await chapter({ files: ["h/index.m3u8", "i/index.m3u8"], settings: MERGE_ON });

    mergeButtons(page)[0].click();
    await page.flush();

    assert.deepEqual(messageOf(page), [
        "alert",
        `${FAILED}動画ごとに画面の大きさと音声の形式が異なるため結合できません（第1節「〇〇の概要」は1920×1080・48kHz・ステレオ、第2節「〇〇の基礎」は1920×1200・32kHz・モノラル）。保存ボタンで1本ずつ保存してください`,
    ]);
    assert.deepEqual(downloads(page), []);
    assert.deepEqual(page.objectUrls.created, []);
});

test("VIDEO-008: the panel shows the reason and nothing is saved", async () => {
    const page = await chapter({ contentsUrl: "https://duet.doshisha.ac.jp/x/" });

    await press(page, "保存");

    assert.deepEqual(messageOf(page), ["alert", `${FAILED}DUET の URL のため、保存もプレビューもしませんでした。`]);
    assert.deepEqual(fetched(page), []);
    assert.deepEqual(downloads(page), []);
});

test("VIDEO-008: an unreadable section url shows its reason and leaves the other sections", async () => {
    // With an empty contents_url each file is the whole address; the second one cannot be parsed.
    const files = [`${CONTENTS}a/index.m3u8`, "http://[bad]/index.m3u8"];
    const page = await chapter({ files, contentsUrl: "", settings: MERGE_ON });
    const unreadable = ["alert", `${FAILED}URL を読み取れなかったため、保存もプレビューもしませんでした。`];
    assert.equal(mergeButtons(page).length, 1);

    await press(page, "保存");
    assert.deepEqual(downloads(page), ["〇〇の概要.mp4"]);
    const before = fetched(page);

    await moveTo(page, 2);
    await press(page, "保存");
    assert.deepEqual(messageOf(page), unreadable);

    page.window.DefficaEclass.textbookPanel.clearMessage();
    mergeButtons(page)[0].click();
    await page.flush();
    assert.deepEqual(messageOf(page), unreadable);

    assert.deepEqual(fetched(page), before);
    assert.deepEqual(downloads(page), ["〇〇の概要.mp4"]);
});
