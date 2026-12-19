const assert = require("node:assert/strict");
const test = require("node:test");
const { FakeEvent, createPage, load } = require("./eclass-dom");

const SETTINGS_KEY = "deffica:eclass:settings";
const PINS_KEY = "deffica:eclass:ui:pinnedCourses";
const SECTIONS_KEY = "deffica:eclass:ui:collapsedSections";
const COEX_KEY = "deffica:base:coex";

async function topPage(html, files, { items = {}, prepare, delay } = {}) {
    const page = createPage(html);
    Object.assign(page.storage.items, items);
    if (prepare) prepare(page);
    load(page, files);
    await page.advance(delay);
    return page;
}

const all = (root, selector) => Array.from(root.querySelectorAll(selector));
const byId = (page, id) => page.document.getElementById(id);
const has = (element, name) => element.classList.contains(name);
const readsOriginalKeys = (page) => page.storage.gets.some((keys) => JSON.stringify(keys).includes("betterEclass"));

// ---- TOP-002 ----------------------------------------------------------------

const DAYS = ["", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"];
const PERIODS = [1, 2, 3, 4, 5, 6, 7];
const TIMETABLE =
    '<table id="schedule-table"><thead><tr>' +
    DAYS.map((day) => `<th>${day}</th>`).join("") +
    "</tr></thead><tbody>" +
    PERIODS.map(
        (period) => `<tr data-class_order="${period}">` + DAYS.map((_, i) => `<td>c${i}</td>`).join("") + "</tr>",
    ).join("") +
    "</tbody></table>";
const SCHEDULE_FILES = ["base/coex-reader.js", "eclass/utils/settings.js", "eclass/schedule-customizer.js"];

const schedulePage = (settings) =>
    topPage(TIMETABLE, SCHEDULE_FILES, { items: { [SETTINGS_KEY]: settings }, delay: 100 });

// What is hidden now: the header texts, the column numbers of hidden cells and the periods of hidden rows.
function hidden(page) {
    const none = (element) => element.style.display === "none";
    const rows = all(page.document, "tbody tr");
    return {
        headers: all(page.document, "th")
            .filter(none)
            .map((th) => th.textContent),
        cells: rows.map((row) => all(row, "td").flatMap((cell, i) => (none(cell) ? [i] : []))),
        periods: rows.filter(none).map((row) => row.getAttribute("data-class_order")),
    };
}

const NOTHING = { headers: [], cells: PERIODS.map(() => []), periods: [] };
const SATURDAY = { headers: ["土曜日"], cells: PERIODS.map(() => [6]), periods: [] };
const LATE = { headers: [], cells: PERIODS.map(() => []), periods: ["6", "7"] };

async function sendSchedule(page, settings, type = "eclass:scheduleSettingsChanged") {
    const delivery = page.messages.send({ type, settings });
    await page.flush();
    return delivery;
}

test("TOP-002: hideSaturday hides the Saturday column", async () => {
    const page = await schedulePage({ hideSaturday: true });

    assert.deepEqual(hidden(page), SATURDAY);
});

test("TOP-002: hide67thPeriod hides periods 6 and 7", async () => {
    const page = await schedulePage({ hide67thPeriod: true });

    assert.deepEqual(hidden(page), LATE);
});

test("TOP-002: the prefixed message applies both values without reload", async () => {
    const page = await schedulePage({});
    assert.deepEqual(hidden(page), NOTHING);

    const first = await sendSchedule(page, { hideSaturday: true, hide67thPeriod: false });
    assert.deepEqual(hidden(page), SATURDAY);
    await sendSchedule(page, { hideSaturday: false, hide67thPeriod: true });

    assert.deepEqual(hidden(page), LATE);
    assert.equal(page.window.location.reloads, 0);
    assert.deepEqual(first.returned, [undefined]);
    assert.deepEqual(first.responses, []);
});

test("TOP-002: an unprefixed scheduleSettingsChanged is ignored", async () => {
    const page = await schedulePage({});
    assert.equal(page.messages.listeners.length, 1);

    await sendSchedule(page, { hideSaturday: true }, "scheduleSettingsChanged");

    assert.deepEqual(hidden(page), NOTHING);
});

// ---- TOP-003, TOP-004, TOP-005 ----------------------------------------------

const courseUrl = (id) => `https://eclass.doshisha.ac.jp/webclass/course.php/${id}/login?acs_=x`;
const COURSES =
    '<div class="col-sm-9">' +
    `<table id="schedule-table"><tbody><tr><td id="cell"><a href="${courseUrl(101)}">» △〇〇演習-ab</a></td></tr></tbody></table>` +
    `<ul class="courseTree"><li><a href="${courseUrl(101)}">〇〇演習-ab</a></li></ul>` +
    "</div>" +
    '<div class="col-sm-3" id="side"><div id="plugin-links"><div class="side-block-outer">枠</div></div></div>';
const PIN_FILES = [
    "base/coex-reader.js",
    "eclass/utils/icons.js",
    "eclass/utils/ui-state.js",
    "eclass/pinned-courses.js",
];
const TWO_PINS = [
    { name: "△〇〇演習-ab(2026-春学期)", url: courseUrl(101) },
    { name: "〇〇概論", url: "javascript:alert(1)" },
];

const pinPage = (saved, html = COURSES) =>
    topPage(html, PIN_FILES, { items: saved === undefined ? {} : { [PINS_KEY]: saved }, delay: 100 });
const pinButtons = (page) => all(page.document, ".dfe-pin-button");
const pinned = (page) => byId(page, "dfe-pinned-courses");
const unpinButtons = (page) => all(page.document, "#dfe-pinned-courses .dfe-side-widget-action");

async function press(page, button) {
    const event = new FakeEvent("click");
    button.dispatchEvent(event);
    await page.flush();
    return event;
}

function assertPinState(page, isPinned) {
    const buttons = pinButtons(page);
    assert.equal(buttons.length, 2);
    for (const button of buttons) {
        assert.equal(button.getAttribute("aria-pressed"), String(isPinned));
        assert.equal(button.title, isPinned ? "ピン留めを解除" : "ピン留めする");
        assert.equal(has(button, "dfe-is-pinned"), isPinned);
    }
}

test("TOP-003: each course link gets one unpressed pin button, also when run twice", async () => {
    const page = await pinPage();

    load(page, ["eclass/pinned-courses.js"]);
    await page.advance(100);

    assertPinState(page, false);
    const links = all(page.document, "#schedule-table a, .courseTree a");
    assert.equal(links.length, 2);
    for (const link of links) {
        const button = link.nextElementSibling.querySelector(".dfe-pin-button");
        assert.equal(button.type, "button");
        assert.equal(button.dataset.dfeCourseUrl, courseUrl(101));
        assert.equal(has(link.parentElement, "dfe-course-item"), true);
    }
    assert.equal(pinButtons(page)[0].getAttribute("aria-label"), "△〇〇演習-ab をピン留め");
});

test("TOP-003: pinning does not follow the link, marks both buttons and stores the name and URL", async () => {
    const page = await pinPage();
    let bubbled = 0;
    byId(page, "cell").addEventListener("click", () => (bubbled += 1));

    const event = await press(page, pinButtons(page)[0]);

    assert.equal(event.defaultPrevented, true);
    assert.equal(bubbled, 0);
    assertPinState(page, true);
    assert.deepEqual(page.storage.items[PINS_KEY], [{ name: "〇〇演習-ab", url: courseUrl(101) }]);
});

test("TOP-003: pressing again unpresses both and stores an empty list", async () => {
    const page = await pinPage();

    await press(page, pinButtons(page)[0]);
    await press(page, pinButtons(page)[0]);

    assertPinState(page, false);
    assert.deepEqual(page.storage.items[PINS_KEY], []);
    assert.equal(pinned(page), null);
});

test("TOP-004: the pinned list shows short names and a count", async () => {
    const page = await pinPage(TWO_PINS);
    const list = pinned(page);

    assert.equal(all(page.document, "#dfe-pinned-courses").length, 1);
    assert.equal(list.parentElement, byId(page, "side"));
    assert.equal(list.nextElementSibling, byId(page, "plugin-links"));
    assert.equal(list.querySelector(".dfe-side-widget-label").textContent, "ピン留め科目");
    assert.equal(list.querySelector(".dfe-side-widget-count").textContent, "2件");
    const links = all(list, ".dfe-side-widget-link");
    assert.deepEqual(
        links.map((link) => link.textContent),
        ["〇〇演習", "〇〇概論"],
    );
    assert.equal(links[0].title, "△〇〇演習-ab(2026-春学期)");
    assert.equal(links[0].getAttribute("href"), courseUrl(101));
    assert.equal(links[0].getAttribute("target"), "_top");
    assert.equal(unpinButtons(page)[0].title, "ピン留めを解除");
    assert.equal(unpinButtons(page)[0].getAttribute("aria-label"), "△〇〇演習-ab(2026-春学期) のピン留めを解除");
});

test("TOP-004: a stored javascript: URL gets no href", async () => {
    const page = await pinPage(TWO_PINS);
    const link = all(pinned(page), ".dfe-side-widget-link")[1];

    assert.equal(link.textContent, "〇〇概論");
    assert.equal(link.getAttribute("href"), null);
});

test("TOP-004: × removes the pin and keeps focus in the list", async () => {
    const page = await pinPage(TWO_PINS);

    const event = await press(page, unpinButtons(page)[0]);

    assert.equal(event.defaultPrevented, true);
    assert.equal(pinned(page).querySelector(".dfe-side-widget-count").textContent, "1件");
    assert.deepEqual(page.storage.items[PINS_KEY], [TWO_PINS[1]]);
    assert.equal(unpinButtons(page).length, 1);
    assert.equal(page.document.activeElement, unpinButtons(page)[0]);
    assertPinState(page, false);

    await press(page, unpinButtons(page)[0]);

    assert.equal(pinned(page), null);
    assert.deepEqual(page.storage.items[PINS_KEY], []);
});

test("TOP-004: without pins no list appears", async () => {
    for (const saved of [undefined, []]) {
        const page = await pinPage(saved);

        assert.equal(pinButtons(page).length, 2);
        assert.equal(pinned(page), null);
    }
});

test("TOP-004: the pinned list sits right after the deadline list", async () => {
    const html = COURSES.replace("</a></td>", '</a><span class="course-contents-info">締切</span></td>');
    const lists = ["eclass/deadline-list.js", "eclass/pinned-courses.js"];
    // In both load orders: the delays, not the order of the files, put the deadline list first.
    for (const order of [lists, [...lists].reverse()]) {
        const page = createPage(html);
        delete page.storage.items[COEX_KEY];
        page.storage.items[PINS_KEY] = TWO_PINS;
        load(page, [
            "base/coex-reader.js",
            "eclass/utils/settings.js",
            "eclass/utils/icons.js",
            "eclass/utils/ui-state.js",
            ...order,
        ]);
        await page.advance(100);
        assert.equal(byId(page, "dfe-deadline-list"), null);
        assert.equal(pinned(page), null);

        await page.chrome.storage.local.set({ [COEX_KEY]: { betterDuet: "absent", betterEclass: "absent" } });
        await page.advance(100);

        assert.equal(byId(page, "dfe-deadline-list").nextElementSibling, pinned(page), order.join());
    }
});

test("TOP-005: a missing key writes nothing", async () => {
    const page = await pinPage();

    assert.ok(page.storage.gets.includes(PINS_KEY));
    assert.equal(pinButtons(page).length, 2);
    assert.deepEqual(page.storage.sets, []);
});

test("TOP-005: legacy values are neither read nor changed", async () => {
    const legacy = JSON.stringify(TWO_PINS);
    const page = await topPage(COURSES, PIN_FILES, {
        items: { betterEclass_ui_pinnedCourses: TWO_PINS },
        prepare: (target) => (target.pageStorage.items.betterEclassPinnedCourses = legacy),
        delay: 100,
    });

    assertPinState(page, false);
    assert.equal(pinned(page), null);
    assert.equal(readsOriginalKeys(page), false);
    assert.deepEqual(page.pageStorage.calls, []);
    assert.equal(page.pageStorage.items.betterEclassPinnedCourses, legacy);
    assert.deepEqual(page.storage.items.betterEclass_ui_pinnedCourses, TWO_PINS);
    assert.deepEqual(page.storage.sets, []);
    assert.deepEqual(page.storage.removes, []);
});

test("TOP-005: a stored non-array reads as empty", async () => {
    const page = await pinPage({ name: "〇〇演習" });

    assertPinState(page, false);
    assert.equal(pinned(page), null);
    assert.deepEqual(page.storage.sets, []);
    assert.deepEqual(
        page.logs.filter(([level]) => level === "error"),
        [],
    );
});

// ---- TOP-006 ----------------------------------------------------------------

const sectionsHtml = (courses = "参加している科目") =>
    '<div id="UserTopInfo"><h4 class="page-header">管理者からのお知らせ</h4>' +
    '<div id="NewestInformations">お知らせ</div><p id="more">もっと見る</p></div>' +
    `<h3 class="page-header" id="courses">${courses}</h3><form id="semester-form"></form>` +
    '<table id="schedule-table"></table><h3 id="next">次の見出し</h3>' +
    '<h4 id="others">その他の科目</h4><input type="text"><br><div id="courses_list_left"></div>' +
    '<h4 id="semester">表示する学期</h4><div id="semester-list"></div>';
const SECTION_FILES = [
    "base/coex-reader.js",
    "eclass/utils/icons.js",
    "eclass/utils/expand-transition.js",
    "eclass/utils/ui-state.js",
    "eclass/collapsible-sections.js",
];
const NAMES = ["adminNotices", "courseSchedule", "otherCourses", "semesterFilter"];

const sectionPage = ({ html = sectionsHtml(), ...options } = {}) =>
    topPage(html, SECTION_FILES, { ...options, delay: 500 });
const headings = (page) => [
    page.document.querySelector("#UserTopInfo h4"),
    byId(page, "courses"),
    byId(page, "others"),
    byId(page, "semester"),
];
const toggle = (heading) => heading.querySelector("button");
const expandedStates = (page) => headings(page).map((heading) => toggle(heading).getAttribute("aria-expanded"));
const contentOf = (page, heading) => byId(page, toggle(heading).getAttribute("aria-controls"));

test("TOP-006: four headings get one open toggle each, also when run twice", async () => {
    const page = await sectionPage();

    load(page, ["eclass/collapsible-sections.js"]);
    await page.advance(500);

    assert.equal(all(page.document, "button").length, 4);
    for (const heading of headings(page)) {
        assert.equal(heading.children.length, 1);
        assert.equal(toggle(heading).type, "button");
    }
    assert.deepEqual(expandedStates(page), ["true", "true", "true", "true"]);
    assert.deepEqual(
        headings(page).map((heading) => toggle(heading).textContent),
        ["管理者からのお知らせ", "参加している科目", "その他の科目", "表示する学期"],
    );
    for (const name of ["admin-notices", "course-schedule", "other-courses"]) {
        assert.equal(all(page.document, `.dfe-${name}-wrapper`).length, 1, name);
    }
});

test("TOP-006: courseSchedule wraps the form and the table but not the next heading", async () => {
    const page = await sectionPage();
    const content = contentOf(page, byId(page, "courses"));

    assert.equal(content.id, "dfe-section-courseSchedule");
    assert.equal(has(content, "dfe-course-schedule-wrapper"), true);
    assert.equal(content.previousElementSibling, byId(page, "courses"));
    assert.deepEqual(
        Array.from(content.children, (child) => child.id),
        ["semester-form", "schedule-table"],
    );
    assert.equal(content.nextElementSibling, byId(page, "next"));
});

test("TOP-006: closing and reopening store true and false in turn", async () => {
    const page = await sectionPage();
    const heading = byId(page, "courses");
    const content = contentOf(page, heading);
    content.scrollHeight = 300;

    // The stored value says whether the section is closed: true on closing, false on reopening.
    await press(page, toggle(heading));

    assert.equal(content.style.maxHeight, "0px");
    assert.equal(toggle(heading).getAttribute("aria-expanded"), "false");
    assert.equal(has(heading, "dfe-is-collapsed"), true);
    assert.deepEqual(page.storage.items[SECTIONS_KEY], { courseSchedule: true });

    await press(page, toggle(heading));

    assert.equal(content.style.maxHeight, "300px");
    assert.equal(toggle(heading).getAttribute("aria-expanded"), "true");
    assert.equal(has(heading, "dfe-is-collapsed"), false);
    assert.deepEqual(page.storage.items[SECTIONS_KEY], { courseSchedule: false });
    await page.advance(400);
    assert.equal(content.style.maxHeight, "none");
});

test("TOP-006: a stored state starts only that section collapsed", async () => {
    const page = await sectionPage({ items: { [SECTIONS_KEY]: { otherCourses: true } } });

    assert.deepEqual(expandedStates(page), ["true", "true", "false", "true"]);
    assert.deepEqual(
        headings(page).map((heading) => has(contentOf(page, heading), "dfe-collapsed")),
        NAMES.map((name) => name === "otherCourses"),
    );
    assert.equal(contentOf(page, byId(page, "others")).style.maxHeight, "0px");
    assert.deepEqual(page.storage.sets, []);
});

test("TOP-006: page localStorage is ignored and left as it is, and nothing is written", async () => {
    const legacy = '{"adminNotices":true}';
    const page = await sectionPage({
        prepare: (target) => (target.pageStorage.items.betterEclassCollapsedSections = legacy),
    });

    assert.deepEqual(expandedStates(page), ["true", "true", "true", "true"]);
    assert.equal(readsOriginalKeys(page), false);
    assert.deepEqual(page.pageStorage.calls, []);
    assert.equal(page.pageStorage.items.betterEclassCollapsedSections, legacy);
    assert.deepEqual(page.storage.sets, []);
});

test("TOP-006: a page without 参加している科目 gets no button there", async () => {
    const page = await sectionPage({ html: sectionsHtml("科目一覧") });

    assert.equal(toggle(byId(page, "courses")), null);
    assert.equal(all(page.document, ".dfe-course-schedule-wrapper").length, 0);
    assert.equal(all(page.document, "button").length, 3);
});
