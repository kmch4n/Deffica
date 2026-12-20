const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const FIXTURE_DIR = path.join("tests", "fixtures", "hls");

// The parts in the order the chapter frame loads them; the guard comes before the converter (VIDEO-008).
function runScripts(context, { guard = true } = {}) {
    [
        "extension/vendor/mux.js/mux-mp4.min.js",
        ...(guard ? ["extension/eclass/utils/duet-guard.js"] : []),
        "extension/eclass/utils/hls-mp4.js",
    ].forEach((file) => vm.runInContext(fs.readFileSync(file, "utf8"), context));
}

function loadHlsMp4() {
    const context = { URL, Blob, console, setTimeout };
    context.window = context;
    context.self = context;
    context.globalThis = context;
    vm.createContext(context);
    runScripts(context);
    return { hlsMp4: context.DefficaEclass.hlsMp4, muxjs: context.muxjs };
}

function loadFixtureSection(hlsMp4, name) {
    const manifestUrl = `https://eclass.example/${name}/index.m3u8`;
    const playlist = hlsMp4.parsePlaylist(
        fs.readFileSync(path.join(FIXTURE_DIR, name, "index.m3u8"), "utf8"),
        manifestUrl,
    );
    return {
        segments: playlist.segments.map(
            (segment) => new Uint8Array(fs.readFileSync(path.join(FIXTURE_DIR, name, segment.url.split("/").pop()))),
        ),
        duration: playlist.duration,
    };
}

function readBoxes(bytes) {
    const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const boxes = [];
    const containers = new Set(["moov", "trak", "mdia", "moof", "traf"]);
    (function walk(start, end) {
        let offset = start;
        while (offset + 8 <= end) {
            const size = buffer.readUInt32BE(offset);
            const type = buffer.toString("ascii", offset + 4, offset + 8);
            boxes.push({ type, offset, buffer });
            if (containers.has(type)) walk(offset + 8, offset + size);
            offset += size;
        }
    })(0, buffer.length);
    return boxes;
}

function concat(parts) {
    return new Uint8Array(Buffer.concat(parts.map((part) => Buffer.from(part))));
}

function sampleEntryType(mp4) {
    // The avcC box sits 86 bytes into the visual sample entry; read the entry's own type.
    // (A plain search would hit the "avc1" brand in ftyp.)
    const text = Buffer.from(mp4).toString("latin1");
    const avcCType = text.indexOf("avcC");
    return avcCType < 0 ? null : text.slice(avcCType - 86, avcCType - 82);
}

/**
 * Presentation intervals of every fragment of one track, in seconds (tfdt + trun durations).
 */
function trackIntervals(boxes, trackId) {
    const tkhdIndex = boxes.findIndex(
        (box) => box.type === "tkhd" && box.buffer.readUInt32BE(box.offset + 20) === trackId,
    );
    const mdhd = boxes.slice(tkhdIndex).find((box) => box.type === "mdhd");
    const timescale = mdhd.buffer.readUInt32BE(mdhd.offset + 20);
    const intervals = [];
    boxes.forEach((box, index) => {
        if (box.type !== "tfhd" || box.buffer.readUInt32BE(box.offset + 12) !== trackId) return;
        const tfdt = boxes.slice(index).find((candidate) => candidate.type === "tfdt");
        const trun = boxes.slice(index).find((candidate) => candidate.type === "trun");
        const start =
            tfdt.buffer[tfdt.offset + 8] === 1
                ? Number(tfdt.buffer.readBigUInt64BE(tfdt.offset + 12))
                : tfdt.buffer.readUInt32BE(tfdt.offset + 12);
        const flags = trun.buffer.readUIntBE(trun.offset + 9, 3);
        assert.ok(flags & 0x100, "mux.js writes per-sample durations");
        let field = trun.offset + 16 + (flags & 0x1 ? 4 : 0) + (flags & 0x4 ? 4 : 0);
        const stride = [0x100, 0x200, 0x400, 0x800].filter((flag) => flags & flag).length * 4;
        let end = start;
        for (let i = 0; i < trun.buffer.readUInt32BE(trun.offset + 12); i++, field += stride)
            end += trun.buffer.readUInt32BE(field);
        intervals.push({ start: start / timescale, end: end / timescale });
    });
    return intervals;
}

function movieDurationSeconds(boxes) {
    const mvhd = boxes.find((box) => box.type === "mvhd");
    return mvhd.buffer.readUInt32BE(mvhd.offset + 24) / mvhd.buffer.readUInt32BE(mvhd.offset + 20);
}

/**
 * Assert that two merged sections join without overlap and with at most a short gap.
 */
function assertSeamlessJoin(boxes) {
    const video = trackIntervals(boxes, 1);
    const audio = trackIntervals(boxes, 2);
    assert.equal(video.length, 2);
    assert.equal(audio.length, 2);
    // Video: the second section starts where the first ends (allowing a frame-sized delay).
    assert.ok(video[1].start >= video[0].end - 1e-6, "video sections must not overlap");
    assert.ok(video[1].start - video[0].end < 0.2, "video gap at the join must stay short");
    // Audio: never plays twice at once.
    assert.ok(audio[1].start >= audio[0].end - 1e-3, "audio sections must not overlap");
    assert.ok(audio[1].start - audio[0].end < 0.2, "audio gap at the join must stay short");
    // The header length covers the last sample of either track.
    assert.ok(Math.abs(movieDurationSeconds(boxes) - Math.max(video[1].end, audio[1].end)) < 0.01);
}

test("VIDEO-002: parses segment URLs and durations relative to the playlist", () => {
    const { hlsMp4 } = loadHlsMp4();
    const playlist = hlsMp4.parsePlaylist(
        "#EXTM3U\n#EXTINF:2.5,\nseg0.ts\n#EXTINF:1.5,\nsub/seg1.ts\n#EXT-X-ENDLIST\n",
        "https://eclass.example/data/course/video/index.m3u8",
    );

    assert.equal(playlist.segments.length, 2);
    assert.equal(playlist.segments[1].url, "https://eclass.example/data/course/video/sub/seg1.ts");
    assert.equal(playlist.duration, 4);
    assert.equal(playlist.encrypted, false);
    assert.equal(playlist.isMaster, false);
});

test("VIDEO-003: detects encrypted playlists but ignores METHOD=NONE", () => {
    const { hlsMp4 } = loadHlsMp4();
    const base = "https://eclass.example/v/index.m3u8";

    assert.equal(
        hlsMp4.parsePlaylist('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="k"\n#EXTINF:1,\na.ts\n', base).encrypted,
        true,
    );
    assert.equal(hlsMp4.parsePlaylist("#EXTM3U\n#EXT-X-KEY:METHOD=NONE\n#EXTINF:1,\na.ts\n", base).encrypted, false);
});

test("VIDEO-002: picks the highest-bandwidth variant from a master playlist", () => {
    const { hlsMp4 } = loadHlsMp4();
    const master = [
        "#EXTM3U",
        "#EXT-X-STREAM-INF:BANDWIDTH=300000",
        "low/index.m3u8",
        "#EXT-X-STREAM-INF:BANDWIDTH=900000",
        "high/index.m3u8",
    ].join("\n");

    assert.equal(hlsMp4.parsePlaylist(master, "https://eclass.example/v/master.m3u8").isMaster, true);
    assert.equal(
        hlsMp4.pickBestVariant(master, "https://eclass.example/v/master.m3u8"),
        "https://eclass.example/v/high/index.m3u8",
    );
});

test("VIDEO-002: builds safe MP4 filenames", () => {
    const { hlsMp4 } = loadHlsMp4();

    assert.equal(hlsMp4.toMp4Filename("2-1-〇〇学1-1-1再掲"), "2-1-〇〇学1-1-1再掲.mp4");
    assert.equal(hlsMp4.toMp4Filename("講義/第２回:資料　前半.m3u8"), "講義_第２回_資料 前半.mp4");
    assert.equal(hlsMp4.toMp4Filename(""), "video.mp4");
});

test("VIDEO-002: converts a single TS stream into an MP4 with a known duration", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const mp4 = concat(hlsMp4.transmuxSections([loadFixtureSection(hlsMp4, "a")], muxjs));
    const boxes = readBoxes(mp4);

    assert.deepEqual(
        boxes
            .filter((box) => ["ftyp", "moov", "moof", "mdat"].includes(box.type))
            .map((box) => box.type)
            .slice(0, 2),
        ["ftyp", "moov"],
    );
    const [video] = trackIntervals(boxes, 1);
    const [audio] = trackIntervals(boxes, 2);
    assert.equal(video.end - video.start, 2);
    assert.ok(Math.abs(movieDurationSeconds(boxes) - Math.max(video.end, audio.end)) < 0.01);
});

test("VIDEO-004: places merged sections back-to-back with increasing fragment numbers", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const sections = [loadFixtureSection(hlsMp4, "a"), loadFixtureSection(hlsMp4, "b")];
    const boxes = readBoxes(concat(hlsMp4.transmuxSections(sections, muxjs)));

    const sequences = boxes.filter((box) => box.type === "mfhd").map((box) => box.buffer.readUInt32BE(box.offset + 12));
    assert.deepEqual(
        sequences,
        sequences.map((_, index) => index + 1),
    );
    assertSeamlessJoin(boxes);
});

test("VIDEO-004: merges videos whose H.264 profile and stream PIDs differ", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    // Fixture "c" is Main profile with audio/video PIDs swapped, like some e-class uploads.
    const sections = [loadFixtureSection(hlsMp4, "a"), loadFixtureSection(hlsMp4, "c")];
    const mp4 = concat(hlsMp4.transmuxSections(sections, muxjs));
    const boxes = readBoxes(mp4);

    assert.equal(sampleEntryType(mp4), "avc3");
    assert.deepEqual(
        boxes
            .filter((box) => box.type === "tkhd")
            .map((box) => box.buffer.readUInt32BE(box.offset + 20))
            .sort(),
        [1, 2],
    );
    assertSeamlessJoin(boxes);
});

test("VIDEO-004: keeps avc1 when every video shares the same parameter sets", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const mp4 = concat(
        hlsMp4.transmuxSections([loadFixtureSection(hlsMp4, "a"), loadFixtureSection(hlsMp4, "b")], muxjs),
    );

    assert.equal(sampleEntryType(mp4), "avc1");
});

test("VIDEO-004: refuses to merge videos with different resolutions and names both sizes", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const sections = [
        { ...loadFixtureSection(hlsMp4, "a"), label: "第1節 〇〇の概要" },
        { ...loadFixtureSection(hlsMp4, "d"), label: "第2節 〇〇の基礎" },
    ];

    assert.throws(() => hlsMp4.transmuxSections(sections, muxjs), {
        message:
            "動画ごとに画面の大きさが異なるため結合できません（第1節 〇〇の概要は160×90、第2節 〇〇の基礎は128×72）。保存ボタンで1本ずつ保存してください",
    });
});

test("VIDEO-004: falls back to numbered names when sections have no titles", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const sections = [loadFixtureSection(hlsMp4, "a"), loadFixtureSection(hlsMp4, "d")];

    assert.throws(() => hlsMp4.transmuxSections(sections, muxjs), /1本目の動画は160×90、2本目の動画は128×72/);
});

test("VIDEO-004: names the section without audio when only one has it", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const sections = [loadFixtureSection(hlsMp4, "a"), { ...loadFixtureSection(hlsMp4, "g"), label: "第2節" }];

    assert.throws(
        () => hlsMp4.transmuxSections(sections, muxjs),
        /音声の有無が異なるため結合できません（第2節には音声がありません）/,
    );
});

test("VIDEO-004: groups each section's values when size and audio both differ", () => {
    const { hlsMp4 } = loadHlsMp4();
    const describe = (size, audio) => ({
        tracks: [
            { handler: "vide", signature: `video:${size}`, format: size },
            { handler: "soun", signature: `audio:${audio}`, format: audio },
        ],
    });

    assert.equal(
        hlsMp4.describeMismatch(
            { name: "第1節「〇〇の概要」", description: describe("1920×1080", "48kHz・ステレオ") },
            { name: "第2節「〇〇の基礎」", description: describe("1920×1200", "32kHz・モノラル") },
        ),
        "動画ごとに画面の大きさと音声の形式が異なるため結合できません（第1節「〇〇の概要」は1920×1080・48kHz・ステレオ、第2節「〇〇の基礎」は1920×1200・32kHz・モノラル）。保存ボタンで1本ずつ保存してください",
    );
});

test("VIDEO-004: describes a differing audio format by rate and channels", () => {
    const { hlsMp4 } = loadHlsMp4();
    const describe = (audio) => ({
        tracks: [
            { handler: "vide", signature: "video:1920x1080", format: "1920×1080" },
            { handler: "soun", signature: `audio:${audio}`, format: audio },
        ],
    });

    assert.equal(
        hlsMp4.describeMismatch(
            { name: "第1節", description: describe("48kHz・ステレオ") },
            { name: "第2節", description: describe("44.1kHz・モノラル") },
        ),
        "動画ごとに音声の形式が異なるため結合できません（第1節は48kHz・ステレオ、第2節は44.1kHz・モノラル）。保存ボタンで1本ずつ保存してください",
    );
});

test("VIDEO-004: rejects merging when no converter is available", () => {
    const { hlsMp4 } = loadHlsMp4();

    assert.throws(() => hlsMp4.transmuxSections([], null), /動画変換ライブラリ/);
});

test("VIDEO-002: treats an HTML login page as an invalid segment", () => {
    const { hlsMp4 } = loadHlsMp4();
    const html = new TextEncoder().encode("<!DOCTYPE html><html><body>login</body></html>".padEnd(400, " "));
    const ts = new Uint8Array(fs.readFileSync(path.join(FIXTURE_DIR, "a", "seg0.ts")));

    assert.equal(hlsMp4.isTransportStream(html), false);
    assert.equal(hlsMp4.isTransportStream(ts), true);
});

test("VIDEO-003: reads the declared streams from the PMT", () => {
    const { hlsMp4 } = loadHlsMp4();
    const read = (name) => JSON.parse(JSON.stringify(hlsMp4.probeTsStreams(loadFixtureSection(hlsMp4, name).segments)));

    assert.deepEqual(read("a"), { found: true, video: true, audio: true, videoPid: 256, unsupported: [] });
    assert.deepEqual(read("c"), { found: true, video: true, audio: true, videoPid: 257, unsupported: [] });
    assert.deepEqual(read("g"), { found: true, video: true, audio: false, videoPid: 256, unsupported: [] });
    assert.deepEqual(read("e"), { found: true, video: true, audio: false, videoPid: 256, unsupported: ["音声: MP3"] });
});

test("VIDEO-003: stops before saving a video whose audio codec cannot be converted", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();

    assert.throws(() => hlsMp4.transmuxSections([loadFixtureSection(hlsMp4, "e")], muxjs), /未対応の形式（音声: MP3）/);
});

test("VIDEO-003: stops when audio ends partway through a video", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();

    assert.throws(() => hlsMp4.transmuxSections([loadFixtureSection(hlsMp4, "f")], muxjs), /音声の長さ.*一致しません/);
});

test("VIDEO-004: names the section whose audio is missing when merging", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const sections = [loadFixtureSection(hlsMp4, "a"), loadFixtureSection(hlsMp4, "f")];

    assert.throws(() => hlsMp4.transmuxSections(sections, muxjs), /^Error: 2本目の動画の音声/);
});

test("VIDEO-003: stops when a segment is missing from the downloaded data", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const section = loadFixtureSection(hlsMp4, "a");
    section.segments = section.segments.slice(0, 1);

    assert.throws(() => hlsMp4.transmuxSections([section], muxjs), /長さ.*一致しません/);
});

test("VIDEO-003: saves a video that has no audio track at all", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const boxes = readBoxes(concat(hlsMp4.transmuxSections([loadFixtureSection(hlsMp4, "g")], muxjs)));

    assert.deepEqual(
        boxes
            .filter((box) => box.type === "hdlr")
            .map((box) => box.buffer.toString("ascii", box.offset + 16, box.offset + 20)),
        ["vide"],
    );
});

/**
 * Load hls-mp4.js with fetch() served from the fixture directory, so the whole
 * download pipeline (playlist -> segments -> conversion -> checks) runs end to end.
 * @param {(url: URL) => {status?: number, body: string|Buffer}|null} [override]
 * @param {{fetched?: string[], guard?: boolean}} [options] fetched: receives every URL that fetch is asked for
 */
function loadHlsMp4WithFixtureFetch(override, { fetched = [], guard } = {}) {
    const context = { URL, Blob, console, setTimeout, Promise, Uint8Array };
    context.window = context;
    context.self = context;
    context.globalThis = context;
    context.location = {
        href: "https://eclass.example/webclass/txtbk_show_chapter.php",
        origin: "https://eclass.example",
    };
    context.fetch = async (input) => {
        fetched.push(String(input));
        const url = new URL(input);
        const custom = override && override(url);
        const { status = 200, body } = custom || {
            body: fs.readFileSync(path.join(FIXTURE_DIR, ...url.pathname.split("/").filter(Boolean))),
        };
        const bytes = typeof body === "string" ? Buffer.from(body, "utf8") : body;
        return {
            ok: status >= 200 && status < 300,
            status,
            text: async () => bytes.toString("utf8"),
            arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
        };
    };
    vm.createContext(context);
    runScripts(context, { guard });
    return context.DefficaEclass.hlsMp4;
}

test("VIDEO-004: downloads and merges playlists end to end", async () => {
    const hlsMp4 = loadHlsMp4WithFixtureFetch();
    const phases = [];
    const blob = await hlsMp4.downloadAsMp4(
        ["https://eclass.example/a/index.m3u8", "https://eclass.example/c/index.m3u8"],
        ({ phase, ratio }) => phases.push(`${phase}:${ratio}`),
    );
    const boxes = readBoxes(new Uint8Array(await blob.arrayBuffer()));

    assert.equal(blob.type, "video/mp4");
    assert.ok(phases.includes("fetch:1") && phases.includes("convert:1"));
    assertSeamlessJoin(boxes);
});

test("VIDEO-002: aborts the download when a segment comes back as an HTML page", async () => {
    const hlsMp4 = loadHlsMp4WithFixtureFetch((url) =>
        url.pathname.endsWith("seg1.ts") ? { body: "<!DOCTYPE html><html>login</html>".padEnd(376, " ") } : null,
    );

    await assert.rejects(hlsMp4.downloadAsMp4(["https://eclass.example/a/index.m3u8"]), /ログインが切れた可能性/);
});

test("VIDEO-003: refuses playlists that are still being recorded", async () => {
    const playlist = fs.readFileSync(path.join(FIXTURE_DIR, "a", "index.m3u8"), "utf8").replace("#EXT-X-ENDLIST", "");
    const hlsMp4 = loadHlsMp4WithFixtureFetch((url) =>
        url.pathname.endsWith("index.m3u8") ? { body: playlist } : null,
    );

    await assert.rejects(hlsMp4.downloadAsMp4(["https://eclass.example/a/index.m3u8"]), /配信が完了していない/);
});

test("VIDEO-003: refuses master playlists that carry audio as a separate rendition", async () => {
    const master = [
        "#EXTM3U",
        '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="ja",URI="audio/index.m3u8"',
        '#EXT-X-STREAM-INF:BANDWIDTH=300000,AUDIO="aud"',
        "a/index.m3u8",
    ].join("\n");
    const hlsMp4 = loadHlsMp4WithFixtureFetch((url) =>
        url.pathname.endsWith("master.m3u8") ? { body: master } : null,
    );

    await assert.rejects(hlsMp4.downloadAsMp4(["https://eclass.example/master.m3u8"]), /音声が別配信/);
});

const DUET_REASON = "DUET の URL のため、保存もプレビューもしませんでした。";
const UNREADABLE_REASON = "URL を読み取れなかったため、保存もプレビューもしませんでした。";
const DUET = "https://duet.doshisha.ac.jp/x";
const ECLASS = "https://eclass.doshisha.ac.jp";

// A finished media playlist of the given segment lines.
const mediaPlaylist = (...uris) => `#EXTM3U\n${uris.map((uri) => `#EXTINF:1,\n${uri}\n`).join("")}#EXT-X-ENDLIST\n`;
// A master playlist of [bandwidth, URI] pairs.
const masterPlaylist = (...variants) =>
    `#EXTM3U\n${variants.map(([bandwidth, uri]) => `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth}\n${uri}\n`).join("")}`;

// Run a download of the given playlist URLs, with the bodies that fetch answers per path.
async function downloadRefused(manifestUrls, bodies, reason, options) {
    const fetched = [];
    const hlsMp4 = loadHlsMp4WithFixtureFetch(
        (url) => (bodies[url.pathname] === undefined ? null : { body: bodies[url.pathname] }),
        { ...options, fetched },
    );
    await assert.rejects(hlsMp4.downloadAsMp4(manifestUrls), { message: reason });
    return fetched;
}

test("VIDEO-008: a DUET playlist url is never fetched", async () => {
    assert.deepEqual(await downloadRefused([`${DUET}/index.m3u8`], {}, DUET_REASON), []);
});

test("VIDEO-008: a DUET segment stops the save before any segment is fetched", async () => {
    const playlist = mediaPlaylist("seg0.ts", "seg1.ts", `${DUET}/seg2.ts`);

    assert.deepEqual(await downloadRefused([`${ECLASS}/a/index.m3u8`], { "/a/index.m3u8": playlist }, DUET_REASON), [
        `${ECLASS}/a/index.m3u8`,
    ]);
});

test("VIDEO-008: a DUET variant stops both variants", async () => {
    // The DUET variant has the lower bandwidth, so it would not even be the one chosen.
    const master = masterPlaylist([2000000, `${ECLASS}/a/index.m3u8`], [800000, `${DUET}/low.m3u8`]);

    assert.deepEqual(await downloadRefused([`${ECLASS}/master.m3u8`], { "/master.m3u8": master }, DUET_REASON), [
        `${ECLASS}/master.m3u8`,
    ]);
});

test("VIDEO-008: a DUET segment in the chosen variant stops the save before any segment is fetched", async () => {
    const bodies = {
        "/master.m3u8": masterPlaylist([1, "a/index.m3u8"]),
        "/a/index.m3u8": mediaPlaylist("seg0.ts", "seg1.ts", `${DUET}/seg2.ts`),
    };

    assert.deepEqual(await downloadRefused([`${ECLASS}/master.m3u8`], bodies, DUET_REASON), [
        `${ECLASS}/master.m3u8`,
        `${ECLASS}/master.m3u8`,
        `${ECLASS}/a/index.m3u8`,
    ]);
});

test("VIDEO-008: a DUET variant that only the second read of the master lists is not fetched", async () => {
    // BetterE-class reads the master twice and picks the variant from the second body.
    const bodies = [masterPlaylist([1, "a/index.m3u8"]), masterPlaylist([1, `${DUET}/index.m3u8`])];
    const fetched = [];
    const hlsMp4 = loadHlsMp4WithFixtureFetch(() => ({ body: bodies.shift() }), { fetched });

    await assert.rejects(hlsMp4.downloadAsMp4([`${ECLASS}/master.m3u8`]), { message: DUET_REASON });
    assert.deepEqual(fetched, [`${ECLASS}/master.m3u8`, `${ECLASS}/master.m3u8`]);
});

test("VIDEO-008: a DUET playlist of the second section means no fetch at all", async () => {
    assert.deepEqual(await downloadRefused([`${ECLASS}/a/index.m3u8`, `${DUET}/index.m3u8`], {}, DUET_REASON), []);
});

test("VIDEO-008: an unreadable line in a playlist is refused", async () => {
    const line = "http://[bad]/x.ts";
    assert.deepEqual(
        await downloadRefused(
            [`${ECLASS}/a/index.m3u8`],
            { "/a/index.m3u8": mediaPlaylist("seg0.ts", line) },
            UNREADABLE_REASON,
        ),
        [`${ECLASS}/a/index.m3u8`],
    );
    assert.deepEqual(
        await downloadRefused(
            [`${ECLASS}/master.m3u8`],
            { "/master.m3u8": masterPlaylist([2, "a/index.m3u8"], [1, "http://[bad]/x.m3u8"]) },
            UNREADABLE_REASON,
        ),
        [`${ECLASS}/master.m3u8`],
    );
    // A playlist URL that cannot be read stops the save before the first request.
    assert.deepEqual(await downloadRefused([`${ECLASS}/a/index.m3u8`, "http://["], {}, UNREADABLE_REASON), []);
});

test("VIDEO-008: nothing is fetched while the guard is not loaded", async () => {
    const fetched = [];
    const hlsMp4 = loadHlsMp4WithFixtureFetch(null, { fetched, guard: false });

    await assert.rejects(hlsMp4.downloadAsMp4([`${ECLASS}/a/index.m3u8`]));
    assert.deepEqual(fetched, []);
});

test("VIDEO-008: an all e-class stream is saved", async () => {
    const master = masterPlaylist([1, `${ECLASS}/a/absolute.m3u8`]);
    const playlist = mediaPlaylist(`${ECLASS}/a/seg0.ts`, `${ECLASS}/a/seg1.ts`);
    const fetched = [];
    const hlsMp4 = loadHlsMp4WithFixtureFetch(
        (url) => {
            if (url.pathname === "/master.m3u8") return { body: master };
            return url.pathname === "/a/absolute.m3u8" ? { body: playlist } : null;
        },
        { fetched },
    );

    const blob = await hlsMp4.downloadAsMp4([`${ECLASS}/master.m3u8`]);

    assert.equal(blob.type, "video/mp4");
    assert.ok(blob.size > 0);
    assert.deepEqual(fetched.slice(0, 3), [
        `${ECLASS}/master.m3u8`,
        `${ECLASS}/master.m3u8`,
        `${ECLASS}/a/absolute.m3u8`,
    ]);
    assert.deepEqual(fetched.slice(3).sort(), [`${ECLASS}/a/seg0.ts`, `${ECLASS}/a/seg1.ts`]);
});

// ---- VIDEO-003 -------------------------------------------------------------

const TS_PACKET = 188;
const pidOf = (bytes, packet) => ((bytes[packet + 1] & 0x1f) << 8) | bytes[packet + 2];
const startsUnit = (bytes, packet) => Boolean(bytes[packet + 1] & 0x40);
// Where the payload of a TS packet starts, after the header and the adaptation field.
const payloadOf = (bytes, packet) => (bytes[packet + 3] & 0x20 ? packet + 5 + bytes[packet + 4] : packet + 4);

// The offsets of the packets of one PID in a segment.
function packetsOf(bytes, pid) {
    const offsets = [];
    for (let packet = 0; packet < bytes.byteLength; packet += TS_PACKET) {
        if (pidOf(bytes, packet) === pid) offsets.push(packet);
    }
    return offsets;
}

// The CRC that closes a PSI section (CRC-32/MPEG-2).
function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) {
        crc ^= byte << 24;
        for (let bit = 0; bit < 8; bit++) crc = (crc << 1) ^ (crc & 0x80000000 ? 0x04c11db7 : 0);
    }
    return crc >>> 0;
}

/**
 * Fixture "a" with the stream list of every PMT packet rewritten.
 * @param {(entries: Array<{type: number, pid: number, info: number[]}>) => typeof entries} change
 */
function sectionWithPmt(hlsMp4, change) {
    const section = loadFixtureSection(hlsMp4, "a");
    section.segments.forEach((bytes) => {
        const pat = packetsOf(bytes, 0)[0];
        const entry = payloadOf(bytes, pat) + 1 + 8;
        const pmtPid = ((bytes[entry + 2] & 0x1f) << 8) | bytes[entry + 3];
        packetsOf(bytes, pmtPid).forEach((packet) => {
            const start = payloadOf(bytes, packet) + 1 + bytes[payloadOf(bytes, packet)];
            const sectionEnd = start + 3 + (((bytes[start + 1] & 0x0f) << 8) | bytes[start + 2]) - 4;
            const first = start + 12 + (((bytes[start + 10] & 0x0f) << 8) | bytes[start + 11]);
            const entries = [];
            for (let at = first; at + 5 <= sectionEnd; ) {
                const length = ((bytes[at + 3] & 0x0f) << 8) | bytes[at + 4];
                entries.push({
                    type: bytes[at],
                    pid: ((bytes[at + 1] & 0x1f) << 8) | bytes[at + 2],
                    info: [...bytes.subarray(at + 5, at + 5 + length)],
                });
                at += 5 + length;
            }
            const list = change(entries).flatMap(({ type, pid, info }) => [
                type,
                0xe0 | (pid >> 8),
                pid & 0xff,
                0xf0 | (info.length >> 8),
                info.length & 0xff,
                ...info,
            ]);
            const body = [...bytes.subarray(start, first), ...list];
            const length = body.length - 3 + 4;
            body[1] = 0xb0 | (length >> 8);
            body[2] = length & 0xff;
            const crc = crc32(body);
            body.push(crc >>> 24, (crc >>> 16) & 0xff, (crc >>> 8) & 0xff, crc & 0xff);
            bytes.fill(0xff, start, packet + TS_PACKET);
            bytes.set(body, start);
        });
    });
    return section;
}

const retype = (from, to) => (entries) =>
    entries.map((entry) => (entry.type === from ? { ...entry, type: to } : entry));
const addStream =
    (type, info = []) =>
    (entries) => [...entries, { type, pid: 0x1f0, info }];
const unsupported = (name) => `動画に未対応の形式（${name}）が含まれているため変換できません`;

test("VIDEO-003: HEVC, MP3, AC-3 in a private stream and an unknown type are refused; ID3, SCTE-35 and an undescribed private stream are not", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const convert = (change) => hlsMp4.transmuxSections([sectionWithPmt(hlsMp4, change)], muxjs);

    [
        [retype(0x1b, 0x24), "映像: HEVC"],
        [retype(0x0f, 0x03), "音声: MP3"],
        [addStream(0x06, [0x6a, 0x00]), "音声: AC-3"],
        [addStream(0x05), "不明な形式 0x05"],
    ].forEach(([change, name]) => assert.throws(() => convert(change), { message: unsupported(name) }, name));

    [0x15, 0x86, 0x06].forEach((type) => {
        const boxes = readBoxes(concat(convert(addStream(type))));
        assert.equal(trackIntervals(boxes, 1).length, 1, `0x${type.toString(16)}`);
        assert.equal(trackIntervals(boxes, 2).length, 1, `0x${type.toString(16)}`);
    });
});

test("VIDEO-003: each playlist check fails with its message and fetches no segment", async () => {
    const segment = "#EXTINF:1,\nseg0.ts\n";
    const end = "#EXT-X-ENDLIST\n";
    const audioRendition = '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",URI="audio.m3u8"\n';
    const rows = [
        [
            `#EXTM3U\n${audioRendition}${masterPlaylist([1, "a/index.m3u8"])}`,
            "音声が別配信になっている動画には対応していません",
        ],
        ["#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\n", "再生可能な動画が見つかりませんでした"],
        [`#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="k"\n${segment}${end}`, "暗号化された動画のため変換できません"],
        [`#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n${segment}${end}`, "この形式の動画（fMP4）には対応していません"],
        [`#EXTM3U\n#EXT-X-BYTERANGE:188@0\n${segment}${end}`, "この形式の動画（バイト範囲指定）には対応していません"],
        [
            `#EXTM3U\n${segment}#EXT-X-DISCONTINUITY\n${segment}${end}`,
            "途中で区切りのある動画（DISCONTINUITY）には対応していません",
        ],
        [`#EXTM3U\n${segment}`, "配信が完了していない動画のため保存できません"],
        [`#EXTM3U\n${end}`, "動画のセグメントが見つかりませんでした"],
    ];

    for (const [playlist, message] of rows) {
        const fetched = await downloadRefused([`${ECLASS}/index.m3u8`], { "/index.m3u8": playlist }, message);
        assert.ok(fetched.length > 0 && fetched.every((url) => url.endsWith(".m3u8")), message);
    }
});

// Fill the elementary data of these video frames (by position in the segment) with 0xff. The TS headers and
// the PES headers, so the timestamps, stay: the converter no longer finds a picture in them.
function blankVideoFrames(bytes, videoPid, frames) {
    let frame = -1;
    packetsOf(bytes, videoPid).forEach((packet) => {
        let from = payloadOf(bytes, packet);
        if (startsUnit(bytes, packet)) {
            frame += 1;
            from += 9 + bytes[from + 8]; // PES header
        }
        if (frames.includes(frame)) bytes.fill(0xff, from, packet + TS_PACKET);
    });
}

test("VIDEO-003: damaged video frames are reported as a gap", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const section = loadFixtureSection(hlsMp4, "a");
    // 10 frames a second with a key frame first in each segment: three of the others, in the middle.
    blankVideoFrames(section.segments[0], 256, [4, 5, 6]);
    let parts = null;

    assert.throws(
        () => {
            parts = hlsMp4.transmuxSections([section], muxjs);
        },
        {
            message:
                "動画の映像に途切れ（0.4秒）が見つかりました。データの一部が欠けている可能性があるため保存を中止しました",
        },
    );
    assert.equal(parts, null);
});

test("VIDEO-003: audio shorter than video is reported", async () => {
    // The audio of fixture "f" stops more than a second before its 2 second video ends. Its EXTINF values are
    // integers, so the check against the playlist is skipped and the video is compared with the audio.
    const hlsMp4 = loadHlsMp4WithFixtureFetch();

    await assert.rejects(hlsMp4.downloadAsMp4([`${ECLASS}/f/index.m3u8`]), {
        message:
            /^動画の映像（\d+\.\d秒）と音声（\d+\.\d秒）の長さが一致しません。どちらかの一部が欠けている可能性があるため保存を中止しました$/,
    });
});

test("VIDEO-003: the movie duration is the later end", () => {
    const { hlsMp4, muxjs } = loadHlsMp4();
    const boxes = readBoxes(concat(hlsMp4.transmuxSections([loadFixtureSection(hlsMp4, "a")], muxjs)));
    const [video] = trackIntervals(boxes, 1);
    const [audio] = trackIntervals(boxes, 2);

    // The audio of fixture "a" ends later than its video by more than the allowed difference.
    assert.ok(audio.end - video.end > 0.1);
    assert.ok(Math.abs(movieDurationSeconds(boxes) - audio.end) <= 0.1);
});
