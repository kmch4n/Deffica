const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const ORIGIN = "https://eclass.example.test";

function loadContext(fetchImpl = async () => ({ ok: true, json: async () => [] }), origin = ORIGIN) {
    const context = {
        URL,
        Intl,
        AbortController,
        setTimeout,
        clearTimeout,
        location: { origin },
        fetch: fetchImpl,
    };
    context.window = context;
    vm.createContext(context);
    for (const file of ["duet-guard.js", "deadline-api.js"]) {
        vm.runInContext(fs.readFileSync(`extension/eclass/utils/${file}`, "utf8"), context);
    }
    return context;
}

const loadDeadlines = (fetchImpl) => loadContext(fetchImpl).DefficaEclass.deadlines;

const NOW = new Date("2026-10-03T12:00:00+09:00");

function content(overrides) {
    return {
        contents_id: "c1",
        contents_name: "第２回　提出課題",
        start_date: "2026-10-02 12:00:00",
        end_date: "2026-10-09 12:00:59",
        hidden_content: false,
        scores: [{ answer_datetime: null }],
        ...overrides,
    };
}

test("DUE-004: parses e-class server time as JST", () => {
    const { parseServerDate } = loadDeadlines();
    assert.equal(parseServerDate("2026-10-09 12:00:59").toISOString(), "2026-10-09T03:00:59.000Z");
    assert.equal(parseServerDate(""), null);
    assert.equal(parseServerDate(null), null);
    assert.equal(parseServerDate("10/9 12:00"), null);
});

test("DUE-004: keeps open tasks due within seven days, nearest first", () => {
    const { selectApproachingTasks } = loadDeadlines();
    const tasks = selectApproachingTasks(
        [
            content({ contents_id: "later", end_date: "2026-10-08 23:59:59" }),
            content({ contents_id: "soon", end_date: "2026-10-04 09:00:00" }),
            content({ contents_id: "too-far", end_date: "2026-10-20 12:00:00" }),
            content({ contents_id: "not-open", start_date: "2026-10-05 00:00:00", end_date: "2026-10-06 00:00:00" }),
            content({ contents_id: "past", end_date: "2026-10-01 00:00:00" }),
            content({ contents_id: "hidden", hidden_content: true }),
            content({ contents_id: "no-deadline", end_date: null }),
        ],
        NOW,
    );
    assert.deepEqual(
        tasks.map((task) => task.id),
        ["soon", "later"],
    );
});

test("DUE-004: flags submitted tasks instead of dropping them", () => {
    const { selectApproachingTasks } = loadDeadlines();
    const [task] = selectApproachingTasks([content({ scores: [{ answer_datetime: "2026-10-03 10:00:00" }] })], NOW);
    assert.equal(task.submitted, true);
});

test("DUE-004: ignores malformed responses", () => {
    const { selectApproachingTasks } = loadDeadlines();
    assert.equal(selectApproachingTasks(null, NOW).length, 0);
    assert.equal(selectApproachingTasks([null, "x", content({ contents_name: "" })], NOW).length, 0);
});

test("DUE-006: formats remaining time and due date", () => {
    const { formatRemaining, formatDue } = loadDeadlines();
    const minute = 60 * 1000;
    assert.equal(formatRemaining(0), "締切を過ぎました");
    assert.equal(formatRemaining(30 * 1000), "あと1分");
    assert.equal(formatRemaining(45 * minute), "あと45分");
    assert.equal(formatRemaining(5 * 60 * minute), "あと5時間");
    assert.equal(formatRemaining(6 * 24 * 60 * minute), "あと6日");
    assert.equal(formatRemaining((2 * 24 + 3) * 60 * minute), "あと2日3時間");
    assert.equal(formatDue(new Date("2026-10-09T12:00:59+09:00")), "10/9(金) 12:00");
});

test("DUE-004: requests the course's contents and rejects non-numeric course IDs", async () => {
    let requested = null;
    const { fetchApproachingTasks } = loadDeadlines(async (url, options) => {
        requested = { url, options };
        return { ok: true, json: async () => [content({})] };
    });
    const tasks = await fetchApproachingTasks("1000000000001", NOW);
    assert.equal(
        requested.url,
        "https://eclass.example.test/webclass/ip_mods.php/plugin/score_summary_table/contents?group_id=1000000000001",
    );
    assert.equal(requested.options.credentials, "same-origin");
    assert.equal(tasks.length, 1);
    await assert.rejects(fetchApproachingTasks("../x", NOW));
});

test("DUE-004: rejects failed or unexpected responses", async () => {
    const failing = loadDeadlines(async () => ({ ok: false, status: 500, json: async () => [] }));
    await assert.rejects(failing.fetchApproachingTasks("1", NOW));
    const wrongShape = loadDeadlines(async () => ({ ok: true, json: async () => ({ error: "x" }) }));
    await assert.rejects(wrongShape.fetchApproachingTasks("1", NOW));
});

test("DUE-004: only open tasks due within seven days are picked", () => {
    const { selectApproachingTasks } = loadDeadlines();
    const task = (contents_id, end_date, overrides) =>
        content({ contents_id, start_date: "2026-03-01 00:00", end_date, scores: [], ...overrides });
    const tasks = selectApproachingTasks(
        [
            task("tomorrow", "2026-04-02 12:00"),
            task("after-seven-days", "2026-04-09 12:00"),
            task("past", "2026-04-01 11:00"),
            task("not-started", "2026-04-04 00:00", { start_date: "2026-04-03 00:00" }),
            task("hidden", "2026-04-02 12:00", { hidden_content: true }),
        ],
        new Date("2026-04-01T12:00:00+09:00"),
    );
    assert.deepEqual(
        tasks.map(({ id, submitted }) => [id, submitted]),
        [["tomorrow", false]],
    );

    const [done] = selectApproachingTasks(
        [task("done", "2026-04-02 12:00", { scores: [{ answer_datetime: "2026-04-01 10:00" }] })],
        new Date("2026-04-01T12:00:00+09:00"),
    );
    assert.deepEqual([done.id, done.submitted], ["done", true]);
});

test("DUE-006: the remaining time formats and the due date", () => {
    const { formatRemaining, formatDue } = loadDeadlines();
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const cases = [
        [0, "締切を過ぎました"],
        [-minute, "締切を過ぎました"],
        [30 * 1000, "あと1分"],
        [59 * minute, "あと59分"],
        [60 * minute, "あと1時間"],
        [23 * hour + 59 * minute, "あと23時間"],
        [24 * hour, "あと1日"],
        [49 * hour, "あと2日1時間"],
    ];
    for (const [left, text] of cases) assert.equal(formatRemaining(left), text, String(left));
    assert.equal(formatDue(new Date("2026-04-02T03:00:00Z")), "4/2(木) 12:00");
});

test("ECORE-008: the deadline url is checked before the fetch", async () => {
    const steps = [];
    const context = loadContext(async (url) => {
        steps.push(["fetch", url]);
        return { ok: true, json: async () => [] };
    });
    const { refusalReason } = context.DefficaEclass.duetGuard;
    context.DefficaEclass.duetGuard = {
        refusalReason(url) {
            steps.push(["check", url]);
            return refusalReason(url);
        },
    };
    await context.DefficaEclass.deadlines.fetchApproachingTasks("101", NOW);
    const url = `${ORIGIN}/webclass/ip_mods.php/plugin/score_summary_table/contents?group_id=101`;
    assert.deepEqual(steps, [
        ["check", url],
        ["fetch", url],
    ]);

    let calls = 0;
    const onDuet = loadContext(async () => {
        calls++;
        return { ok: true, json: async () => [] };
    }, "https://duet.doshisha.ac.jp");
    await assert.rejects(onDuet.DefficaEclass.deadlines.fetchApproachingTasks("101", NOW), /DUET の URL/);
    assert.equal(calls, 0);
});
