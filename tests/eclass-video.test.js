const assert = require("node:assert/strict");
const test = require("node:test");
const { FakeEvent, createFrames, load } = require("./eclass-dom");

const ORIGIN = "https://eclass.doshisha.ac.jp";
const MARK = "__deffica_eclass";
const CHAPTER = "webclass_chapter";
const CONTENT = "webclass_content";
const SETTINGS_KEY = "deffica:eclass:settings";
const FILES = ["base/coex-reader.js", "eclass/utils/settings.js", "eclass/textbook-video-autoplay.js"];
const NOTICE = "ブラウザの自動再生制限により、ミュートで再生しています。音声はプレーヤーで戻してください。";

// The table of contents of the chapter frame, section 1 selected. Sections in noButton have no button.
const tocRow = (page, noButton) =>
    `<tr data-page="${page}"${page === 1 ? ' class="bkkhaki"' : ""}><td>` +
    (noButton.includes(page) ? "" : `<input type="button" value="${page}" onclick="gopage(${page})" />`) +
    "</td></tr>";
const toc = (noButton = []) =>
    `<table id="TOCLayout"><tbody>${[1, 2, 3].map((page) => tocRow(page, noButton)).join("")}</tbody></table>`;
// The paragraph tells "right after the last video" apart from "at the end of the page".
const videos = (count, attributes = "") => `${`<video${attributes}></video>`.repeat(count)}<p></p>`;

const chapterSpec = (noButton) => ({ name: CHAPTER, url: "txtbk_show_chapter.php", html: toc(noButton) });
const contentSpec = (count) => ({ name: CONTENT, url: "txtbk_show_text.php", html: videos(count) });
const textbookTree = (frames, settings = {}) =>
    createFrames(
        { url: `${ORIGIN}/webclass/txtbk_frame.php`, html: "", frames },
        { storage: { [SETTINGS_KEY]: settings } },
    );

// e-class highlights the row of the section it shows.
function selectPage(tree, page) {
    const { document } = tree.frame(CHAPTER);
    document.querySelector("#TOCLayout tr.bkkhaki").classList.remove("bkkhaki");
    document.querySelector(`#TOCLayout tr[data-page="${page}"]`).classList.add("bkkhaki");
}

// Records the sections e-class's own gopage() is asked for.
function stubGopage(tree) {
    const pages = [];
    tree.frame(CHAPTER).window.gopage = (page) => {
        pages.push(page);
        selectPage(tree, page);
    };
    return pages;
}

async function openTextbook({ settings, videoCount = 2, noButton, extraFrames = [] } = {}) {
    const tree = textbookTree([chapterSpec(noButton), contentSpec(videoCount), ...extraFrames], settings);
    const pages = stubGopage(tree);
    tree.load(CHAPTER, FILES);
    tree.load(CONTENT, FILES);
    await tree.flush();
    return { tree, pages };
}

const videosOf = (tree) => Array.from(tree.frame(CONTENT).document.querySelectorAll("video"));
const playCounts = (tree) => videosOf(tree).map((video) => video.playCalls.length);
const mutedStates = (tree) => videosOf(tree).map((video) => video.muted);
const noticesOf = (tree) => Array.from(tree.frame(CONTENT).document.querySelectorAll(".dfe-video-notice"));
const posted = (tree, type) => tree.top.posts.filter((post) => post.data.type === type);
const sent = (tree, type) => posted(tree, type).map((post) => post.data.muted);

// The metadata of the first video arrives, which is when the content frame reports itself.
async function makeReady(tree) {
    const [first] = videosOf(tree);
    first.readyState = 1;
    first.dispatchEvent(new FakeEvent("loadedmetadata"));
    await tree.flush();
}

// The content frame loads another section, and its content scripts run again.
async function showSection(tree, videoCount, attributes) {
    tree.frame(CONTENT).navigate(videos(videoCount, attributes));
    tree.load(CONTENT, FILES);
    await tree.flush();
}

async function end(tree, index) {
    videosOf(tree)[index].dispatchEvent(new FakeEvent("ended"));
    await tree.flush();
}

async function play(tree, video) {
    await video.play();
    await tree.flush();
}

// The user's own control of the player.
async function setMuted(tree, video, muted) {
    video.muted = muted;
    await tree.flush();
}

async function changeSettings(tree, settings) {
    await tree.top.chrome.storage.local.set({ [SETTINGS_KEY]: settings });
    await tree.flush();
}

// A player that the page adds to the content frame after document_end.
async function addVideo(tree) {
    const { document } = tree.frame(CONTENT);
    const video = document.createElement("video");
    document.body.append(video);
    await tree.flush();
    return video;
}

// ---- VIDEO-005 ----

test("VIDEO-005: the next video on the page plays, then the next section, then nothing", async () => {
    const { tree, pages } = await openTextbook({ settings: { enableVideoAutoAdvance: true } });
    await makeReady(tree);
    // No section was moved to, so the first report starts nothing.
    assert.deepEqual(playCounts(tree), [0, 0]);

    await end(tree, 0);
    assert.deepEqual(playCounts(tree), [0, 1]);
    assert.deepEqual(pages, []);

    await end(tree, 1);
    assert.deepEqual(pages, [2]);
    await showSection(tree, 1);
    await makeReady(tree);
    assert.deepEqual(playCounts(tree), [1]);

    await end(tree, 0);
    assert.deepEqual(pages, [2, 3]);
    await showSection(tree, 1);
    await makeReady(tree);
    assert.deepEqual(playCounts(tree), [1]);

    await end(tree, 0);
    assert.deepEqual(pages, [2, 3]);
    assert.deepEqual(playCounts(tree), [1]);

    // ECORE-005: marked, sent to the page's own origin, and it arrives.
    assert.deepEqual(posted(tree, "videoPlay")[0], {
        from: CHAPTER,
        to: CONTENT,
        data: { source: MARK, type: "videoPlay", index: 1 },
        targetOrigin: ORIGIN,
        delivered: true,
    });
    for (const post of tree.top.posts) {
        assert.equal(post.data.source, MARK);
        assert.equal(post.targetOrigin, ORIGIN);
        assert.equal(post.delivered, true);
    }

    // A next section without a button is left alone.
    const bare = await openTextbook({ settings: { enableVideoAutoAdvance: true }, videoCount: 1, noButton: [2] });
    await makeReady(bare.tree);
    await end(bare.tree, 0);
    assert.deepEqual(bare.pages, []);
    assert.equal(posted(bare.tree, "videoPlay").length, 0);
});

test("VIDEO-005: a video whose metadata is already loaded is reported at once", async () => {
    const tree = textbookTree([chapterSpec(), contentSpec(1)], { enableVideoAutoAdvance: true });
    tree.load(CHAPTER, FILES);
    videosOf(tree)[0].readyState = 1;
    tree.load(CONTENT, FILES);
    await tree.flush();
    assert.equal(posted(tree, "videoReady").length, 1);
});

test("VIDEO-005: with auto advance off nothing plays", async () => {
    const { tree, pages } = await openTextbook();
    await makeReady(tree);
    await end(tree, 0);
    await end(tree, 1);
    // The chapter frame did hear both endings.
    assert.equal(posted(tree, "videoEnded").filter((post) => post.delivered).length, 2);
    assert.deepEqual(playCounts(tree), [0, 0]);
    assert.deepEqual(pages, []);

    // Turned on, it works from the next video that ends.
    await changeSettings(tree, { enableVideoAutoAdvance: true });
    await end(tree, 1);
    assert.deepEqual(pages, [2]);

    // Turned off, the section waiting to play is forgotten.
    await changeSettings(tree, { enableVideoAutoAdvance: false });
    await changeSettings(tree, { enableVideoAutoAdvance: true });
    await showSection(tree, 1);
    await makeReady(tree);
    assert.deepEqual(playCounts(tree), [0]);
});

test("VIDEO-005: NotAllowedError mutes, retries and shows one notice until unmuted", async () => {
    const { tree } = await openTextbook({ settings: { enableVideoAutoAdvance: true } });
    await makeReady(tree);
    const [, second] = videosOf(tree);
    const content = tree.frame(CONTENT);
    const warnings = () => content.logs.filter(([level]) => level === "warn").length;

    // The page pausing first is not an error; any other failure only reaches the console.
    second.failPlayOnce("AbortError");
    await end(tree, 0);
    assert.equal(warnings(), 0);
    second.failPlayOnce("NotSupportedError");
    await end(tree, 0);
    assert.equal(warnings(), 1);
    assert.deepEqual(second.playCalls, [{ muted: false }, { muted: false }]);
    assert.equal(second.muted, false);
    assert.equal(noticesOf(tree).length, 0);

    second.failPlayOnce("NotAllowedError");
    await end(tree, 0);
    assert.deepEqual(second.playCalls.slice(2), [{ muted: false }, { muted: true }]);
    assert.equal(second.muted, true);
    assert.equal(noticesOf(tree).length, 1);
    const [notice] = noticesOf(tree);
    assert.equal(second.nextElementSibling, notice);
    assert.equal(notice.id, "dfe-video-muted-notice");
    assert.equal(notice.getAttribute("role"), "status");
    assert.equal(notice.textContent, NOTICE);
    // The script's own mute is not the user's choice.
    assert.deepEqual(sent(tree, "videoMuteState"), []);

    second.failPlayOnce("NotAllowedError");
    await end(tree, 0);
    assert.equal(noticesOf(tree).length, 1);

    await setMuted(tree, second, false);
    assert.equal(noticesOf(tree).length, 0);
});

test("VIDEO-005: a marked message from another frame is ignored, and so is an unmarked one", async () => {
    const { tree, pages } = await openTextbook({
        settings: { enableVideoAutoAdvance: true },
        extraFrames: [{ name: "webclass_other", html: "" }],
    });
    await makeReady(tree);
    const chapter = tree.frame(CHAPTER);
    const content = tree.frame(CONTENT);
    const other = tree.frame("webclass_other");

    // Every way a message can fail the checks, then the same message passing them.
    const rejected = (from, data) => [
        { data: { source: MARK, ...data }, origin: ORIGIN, source: other.window },
        { data, origin: ORIGIN, source: from.window },
        { data: { source: "better-eclass", ...data }, origin: ORIGIN, source: from.window },
        { data: { source: MARK, ...data }, origin: "https://example.com", source: from.window },
        { data: null, origin: ORIGIN, source: from.window },
    ];
    const accepted = (from, data) => ({ data: { source: MARK, ...data }, origin: ORIGIN, source: from.window });

    const ended = { type: "videoEnded", index: 0, count: 2 };
    rejected(content, ended).forEach((message) => chapter.deliver(message));
    await tree.flush();
    assert.equal(posted(tree, "videoPlay").length, 0);
    assert.deepEqual(playCounts(tree), [0, 0]);
    assert.deepEqual(pages, []);
    chapter.deliver(accepted(content, ended));
    await tree.flush();
    assert.deepEqual(playCounts(tree), [0, 1]);

    const playFirst = { type: "videoPlay", index: 0 };
    const muteSync = { type: "videoMuteSync", muted: true };
    rejected(chapter, playFirst).forEach((message) => content.deliver(message));
    rejected(chapter, muteSync).forEach((message) => content.deliver(message));
    await tree.flush();
    assert.deepEqual(playCounts(tree), [0, 1]);
    assert.deepEqual(mutedStates(tree), [false, false]);
    content.deliver(accepted(chapter, playFirst));
    await tree.flush();
    assert.deepEqual(playCounts(tree), [1, 1]);
    content.deliver(accepted(chapter, muteSync));
    await tree.flush();
    // Both videos have started, so the accepted sync shows only on a new one.
    assert.equal((await addVideo(tree)).muted, false);
    const late = videosOf(tree)[2];
    await play(tree, late);
    assert.equal(late.muted, true);

    // A forged mute state is not remembered for the next section.
    const state = { type: "videoMuteState", muted: true };
    rejected(content, state).forEach((message) => chapter.deliver(message));
    await showSection(tree, 1);
    await makeReady(tree);
    assert.deepEqual(sent(tree, "videoMuteSync"), []);
    chapter.deliver(accepted(content, state));
    await showSection(tree, 1);
    await makeReady(tree);
    assert.deepEqual(sent(tree, "videoMuteSync"), [true]);
});

test("VIDEO-005: videoReady later than 30 s after the move plays nothing", async () => {
    const { tree, pages } = await openTextbook({ settings: { enableVideoAutoAdvance: true }, videoCount: 1 });
    await makeReady(tree);

    // Just in time, it plays.
    await end(tree, 0);
    assert.deepEqual(pages, [2]);
    await tree.advance(29999);
    await showSection(tree, 1);
    await makeReady(tree);
    assert.deepEqual(playCounts(tree), [1]);

    await end(tree, 0);
    assert.deepEqual(pages, [2, 3]);
    await tree.advance(30001);
    await showSection(tree, 1);
    await makeReady(tree);
    assert.deepEqual(playCounts(tree), [0]);

    // Nor does it play when the user has gone to another section before the report.
    const moved = await openTextbook({ settings: { enableVideoAutoAdvance: true }, videoCount: 1 });
    await makeReady(moved.tree);
    await end(moved.tree, 0);
    assert.deepEqual(moved.pages, [2]);
    selectPage(moved.tree, 3);
    await showSection(moved.tree, 1);
    await makeReady(moved.tree);
    assert.deepEqual(playCounts(moved.tree), [0]);
});

test("VIDEO-005: a player inserted after document_end is watched for about 10 s", async () => {
    const early = await openTextbook({ settings: { enableVideoAutoAdvance: true }, videoCount: 0 });
    await early.tree.advance(9999);
    await addVideo(early.tree);
    await makeReady(early.tree);
    assert.equal(posted(early.tree, "videoReady").length, 1);
    await end(early.tree, 0);
    assert.deepEqual(early.pages, [2]);

    const late = await openTextbook({ settings: { enableVideoAutoAdvance: true }, videoCount: 0 });
    await late.tree.advance(10000);
    await addVideo(late.tree);
    await makeReady(late.tree);
    await end(late.tree, 0);
    assert.equal(late.tree.top.posts.length, 0);
    assert.deepEqual(late.pages, []);
});

test("ECORE-005: the video frames find each other two levels down, past frames that throw", async () => {
    const tree = textbookTree(
        [
            { name: "broken_name", html: "" },
            { name: "left", html: "", frames: [chapterSpec()] },
            { name: "right", html: "", frames: [contentSpec(2)] },
            { name: "broken_frames", html: "" },
        ],
        { enableVideoAutoAdvance: true },
    );
    for (const [name, property] of [
        ["broken_name", "name"],
        ["broken_frames", "frames"],
    ]) {
        Object.defineProperty(tree.frame(name).window, property, {
            get() {
                throw new Error("cross-origin");
            },
        });
    }
    tree.load(CHAPTER, FILES);
    tree.load(CONTENT, FILES);
    await tree.flush();
    await makeReady(tree);
    await end(tree, 0);
    assert.deepEqual(playCounts(tree), [0, 1]);

    // Without the other frame nothing is sent, and a message without a sender is not trusted.
    const alone = textbookTree([contentSpec(2)], { enableVideoAutoAdvance: true });
    alone.load(CONTENT, FILES);
    await alone.flush();
    await makeReady(alone);
    await end(alone, 0);
    assert.equal(alone.top.posts.length, 0);
    alone.frame(CONTENT).deliver({ data: { source: MARK, type: "videoPlay", index: 0 }, origin: ORIGIN });
    await alone.flush();
    assert.deepEqual(playCounts(alone), [0, 0]);

    const chapterOnly = textbookTree([chapterSpec()], { enableVideoAutoAdvance: true });
    const pages = stubGopage(chapterOnly);
    chapterOnly.load(CHAPTER, FILES);
    await chapterOnly.flush();
    chapterOnly
        .frame(CHAPTER)
        .deliver({ data: { source: MARK, type: "videoEnded", index: 0, count: 1 }, origin: ORIGIN });
    await chapterOnly.flush();
    assert.deepEqual(pages, []);
});

// ---- VIDEO-006 ----

// The acceptance criteria of VIDEO-006, which hold with auto advance on and off.
async function checkCarryOver(settings) {
    const { tree } = await openTextbook({ settings });
    await makeReady(tree);
    const [first, second] = videosOf(tree);
    await play(tree, first);

    await setMuted(tree, first, true);
    assert.deepEqual(posted(tree, "videoMuteState"), [
        {
            from: CONTENT,
            to: CHAPTER,
            data: { source: MARK, type: "videoMuteState", muted: true },
            targetOrigin: ORIGIN,
            delivered: true,
        },
    ]);
    // A volume change that leaves the mute as it was says nothing.
    first.dispatchEvent(new FakeEvent("volumechange"));
    await tree.flush();
    assert.deepEqual(sent(tree, "videoMuteState"), [true]);

    await play(tree, second);
    assert.equal(second.muted, true);
    assert.deepEqual(sent(tree, "videoMuteState"), [true]);

    // The user picks the next section from the table of contents.
    selectPage(tree, 2);
    await showSection(tree, 2);
    assert.deepEqual(mutedStates(tree), [false, false]);
    await makeReady(tree);
    assert.deepEqual(sent(tree, "videoMuteSync"), [true]);
    assert.deepEqual(mutedStates(tree), [true, true]);
    await play(tree, videosOf(tree)[0]);
    assert.deepEqual(videosOf(tree)[0].playCalls, [{ muted: true }]);
    assert.deepEqual(sent(tree, "videoMuteState"), [true]);

    // Unmuting is carried over in the same way.
    await setMuted(tree, videosOf(tree)[0], false);
    assert.deepEqual(sent(tree, "videoMuteState"), [true, false]);
    selectPage(tree, 3);
    // A player the page itself starts muted, so that carrying "unmuted" over changes it.
    await showSection(tree, 1, ' muted=""');
    assert.deepEqual(mutedStates(tree), [true]);
    await makeReady(tree);
    assert.deepEqual(sent(tree, "videoMuteSync"), [true, false]);
    assert.deepEqual(mutedStates(tree), [false]);
    return tree;
}

test("VIDEO-006: a user mute is reported once and carried to the next video and section", async () => {
    await checkCarryOver({ enableVideoAutoAdvance: true });
});

test("VIDEO-006: a mute set by videoMuteSync is not reported", async () => {
    const { tree } = await openTextbook();
    await makeReady(tree);
    await setMuted(tree, videosOf(tree)[0], true);

    await showSection(tree, 2);
    await makeReady(tree);
    assert.deepEqual(mutedStates(tree), [true, true]);
    assert.deepEqual(sent(tree, "videoMuteState"), [true]);
    // The user's next change is still reported.
    await setMuted(tree, videosOf(tree)[0], false);
    assert.deepEqual(sent(tree, "videoMuteState"), [true, false]);

    // Neither is a script mute that nothing was remembered for.
    const always = await openTextbook({ settings: { enableVideoMute: true } });
    await makeReady(always.tree);
    assert.deepEqual(sent(always.tree, "videoMuteSync"), [true]);
    assert.deepEqual(mutedStates(always.tree), [true, true]);
    assert.deepEqual(sent(always.tree, "videoMuteState"), []);
});

test("VIDEO-006: the carry-over works with auto advance off", async () => {
    const tree = await checkCarryOver({ enableVideoAutoAdvance: false });
    assert.equal(posted(tree, "videoPlay").length, 0);
});

// ---- VIDEO-007 ----

test("VIDEO-007: with always-mute on, videos start muted, also after an unmuted choice", async () => {
    const { tree } = await openTextbook({ settings: { enableVideoAutoAdvance: true, enableVideoMute: true } });
    // Before the content frame has even reported itself.
    assert.deepEqual(mutedStates(tree), [true, true]);
    assert.deepEqual(playCounts(tree), [0, 0]);
    await makeReady(tree);
    assert.deepEqual(sent(tree, "videoMuteSync"), [true]);

    const [first] = videosOf(tree);
    await play(tree, first);
    await setMuted(tree, first, false);
    assert.deepEqual(sent(tree, "videoMuteState"), [false]);
    // In the same section, the setting still wins over that choice.
    const late = await addVideo(tree);
    await play(tree, late);
    assert.equal(late.muted, true);

    selectPage(tree, 2);
    await showSection(tree, 1);
    assert.deepEqual(mutedStates(tree), [true]);
    await makeReady(tree);
    assert.deepEqual(sent(tree, "videoMuteSync"), [true, true]);
    assert.deepEqual(mutedStates(tree), [true]);
    assert.deepEqual(sent(tree, "videoMuteState"), [false]);
});

test("VIDEO-007: turning the switch on leaves a playing video as it is", async () => {
    const { tree } = await openTextbook();
    await makeReady(tree);
    const [first, second] = videosOf(tree);
    await play(tree, first);

    await changeSettings(tree, { enableVideoMute: true });
    assert.equal(first.muted, false);
    assert.equal(second.muted, true);
    assert.deepEqual(sent(tree, "videoMuteState"), []);

    // Turned off again on the open page, a video that arrives now is not muted.
    await changeSettings(tree, { enableVideoMute: false });
    const added = await addVideo(tree);
    await play(tree, added);
    assert.equal(added.muted, false);
    await changeSettings(tree, { enableVideoMute: true });

    await showSection(tree, 1);
    await makeReady(tree);
    assert.deepEqual(sent(tree, "videoMuteSync"), [true]);
    assert.deepEqual(mutedStates(tree), [true]);

    // Turned off, the next videos follow the remembered choice again; there is none here.
    await changeSettings(tree, { enableVideoMute: false });
    await showSection(tree, 1);
    await makeReady(tree);
    assert.deepEqual(sent(tree, "videoMuteSync"), [true]);
    assert.deepEqual(mutedStates(tree), [false]);
});

test("VIDEO-007: a video the user unmutes stays unmuted, and the next one starts muted", async () => {
    const { tree } = await openTextbook({ settings: { enableVideoAutoAdvance: true, enableVideoMute: true } });
    await makeReady(tree);
    const [first, second] = videosOf(tree);
    await play(tree, first);
    await setMuted(tree, first, false);

    // Playing again, toggling the setting and a videoPlay all leave it alone.
    first.pause();
    await play(tree, first);
    await changeSettings(tree, { enableVideoAutoAdvance: true, enableVideoMute: false });
    await changeSettings(tree, { enableVideoAutoAdvance: true, enableVideoMute: true });
    first.pause();
    tree.frame(CONTENT).deliver({
        data: { source: MARK, type: "videoPlay", index: 0 },
        origin: ORIGIN,
        source: tree.frame(CHAPTER).window,
    });
    await tree.flush();
    assert.deepEqual(first.playCalls.at(-1), { muted: false });
    assert.equal(first.muted, false);

    await end(tree, 0);
    assert.deepEqual(second.playCalls, [{ muted: true }]);
    assert.equal(first.muted, false);
});

test("VIDEO-007: with auto advance off, a video the user starts is muted", async () => {
    const { tree } = await openTextbook({ settings: { enableVideoMute: true } });
    await makeReady(tree);
    const [first, second] = videosOf(tree);
    await play(tree, first);
    assert.deepEqual(first.playCalls, [{ muted: true }]);

    // A player that arrives later is muted when the user starts it.
    const late = await addVideo(tree);
    assert.equal(late.muted, false);
    await play(tree, late);
    assert.equal(late.muted, true);

    await end(tree, 0);
    assert.equal(second.playCalls.length, 0);
    assert.equal(posted(tree, "videoPlay").length, 0);
});
