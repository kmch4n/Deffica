"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { lintSpec, parseRequirements, parsePrefixTable } = require("../tools/spec-lint.js");

const README = [
    "# Spec",
    "",
    "## 要件 ID の接頭辞",
    "",
    "| 接頭辞 | 意味 |",
    "| --- | --- |",
    "| `TAB` | タブ |",
    "| `SET` | 設定 |",
    "",
].join("\n");

function writeSpec(files) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "spec-lint-"));
    const all = { "README.md": README, ...files };
    for (const [name, content] of Object.entries(all)) {
        const full = path.join(root, name);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
    }
    return root;
}

function codes(root) {
    return lintSpec(root).map((p) => p.code);
}

const implemented = (id, extra = "") => `### ${id} 見出し\n\n- 状態: Implemented\n${extra}\n`;
const record = (id, heading = "確認の記録") => `## ${heading}\n\n| 要件 | 結果 |\n| --- | --- |\n| ${id} | ok |\n`;

test("valid spec has no problems", () => {
    const root = writeSpec({
        "features/a.md": implemented("TAB-001") + "\n" + record("TAB-001"),
        "features/b.md": "### SET-001 設定\n\n- 状態: Draft\n",
    });
    assert.deepEqual(lintSpec(root), []);
});

test("duplicate IDs across files", () => {
    const root = writeSpec({
        "a.md": "### TAB-001 a\n\n- 状態: Draft\n",
        "b.md": "### TAB-001 b\n\n- 状態: Draft\n",
    });
    assert.ok(codes(root).includes("DUPLICATE_ID"));
});

test("heading inside code fence is ignored", () => {
    const readme = README + "\n```markdown\n### TAB-001 template\n\n- 状態: Draft\n```\n";
    const root = writeSpec({
        "README.md": readme,
        "features/x.md": "### TAB-001 real\n\n- 状態: Draft\n",
    });
    assert.deepEqual(lintSpec(root), []);
});

test("missing status", () => {
    const root = writeSpec({ "a.md": "### TAB-002 no status\n\ntext\n" });
    assert.ok(codes(root).includes("MISSING_STATUS"));
});

test("BetterDuet records do not verify", () => {
    const root = writeSpec({
        "a.md": implemented("TAB-001") + "\n" + record("TAB-001", "BetterDuet での確認の記録"),
    });
    assert.ok(codes(root).includes("MISSING_VERIFICATION"));
});

test("unknown prefix", () => {
    const root = writeSpec({ "a.md": "### FOO-001 x\n\n- 状態: Draft\n" });
    assert.ok(codes(root).includes("UNKNOWN_PREFIX"));
});

test("status with trailing note is accepted", () => {
    const root = writeSpec({
        "a.md": "### TAB-001 x\n\n- 状態: Implemented（2026-12-02 に差し戻し）\n\n" + record("TAB-001"),
    });
    assert.deepEqual(lintSpec(root), []);
});

test("bad status", () => {
    const root = writeSpec({ "a.md": "### TAB-001 x\n\n- 状態: Done\n" });
    assert.ok(codes(root).includes("BAD_STATUS"));
});

test("implemented without verification", () => {
    const root = writeSpec({ "a.md": implemented("TAB-001") });
    assert.ok(codes(root).includes("MISSING_VERIFICATION"));
});

test("verification by 確認方法 line", () => {
    const root = writeSpec({ "a.md": implemented("TAB-001", "確認方法: tests/core.test.js\n") });
    assert.deepEqual(lintSpec(root), []);
});

test("placeholder 確認方法 does not count", () => {
    const root = writeSpec({ "a.md": implemented("TAB-001", "確認方法: （Implemented にするときに書く）\n") });
    assert.ok(codes(root).includes("MISSING_VERIFICATION"));
});

test("CRLF input lints like LF", () => {
    const files = {
        "a.md": implemented("TAB-001") + "\n[bad](missing.md)\n",
        "b.md": "### FOO-001 x\n\n- 状態: Done\n",
    };
    const crlf = {};
    for (const [k, v] of Object.entries(files)) crlf[k] = v.replace(/\n/g, "\r\n");
    const strip = (ps) => ps.map(({ line, code }) => ({ line, code }));
    const lf = strip(lintSpec(writeSpec(files)));
    assert.ok(lf.length > 0);
    assert.deepEqual(strip(lintSpec(writeSpec(crlf))), lf);
});

test("link checks", () => {
    const root = writeSpec({
        "a.md": [
            "### TAB-001 x",
            "",
            "- 状態: Draft",
            "",
            "[a](x.md#a) [b](https://e.com) [c](mailto:a@b) [d](#top) [e](y%20z.md)",
            "`[code](nope.md)`",
            "[bad](missing.md)",
            "```",
            "[fenced](nope2.md)",
            "```",
            "",
        ].join("\n"),
        "x.md": "# x\n",
        "y z.md": "# y\n",
    });
    const problems = lintSpec(root);
    assert.deepEqual(
        problems.map((p) => p.code),
        ["BROKEN_LINK"],
    );
    assert.equal(problems[0].line, 7);
});

test("non-requirement IDs are ignored", () => {
    const root = writeSpec({
        "log.md": [
            "### NOTICE-TAB-1 x",
            "### Q-BACK-1 x",
            "### E-001 タイトル（2026-10-17）",
            "| E-001 |",
            "### P-1 x",
            "",
        ].join("\n"),
    });
    assert.deepEqual(lintSpec(root), []);
});

test("missing prefix table", () => {
    const root = writeSpec({ "README.md": "# Spec\n\nno table here\n" });
    assert.deepEqual(codes(root), ["NO_PREFIX_TABLE"]);
});

test("parse helpers", () => {
    const reqs = parseRequirements("### TAB-001 x\n\n- 状態: Draft\n", "a.md");
    assert.equal(reqs.length, 1);
    assert.equal(reqs[0].id, "TAB-001");
    assert.equal(reqs[0].prefix, "TAB");
    assert.equal(reqs[0].line, 1);
    assert.equal(reqs[0].status, "Draft");
    assert.equal(reqs[0].hasVerificationLine, false);
    assert.deepEqual([...parsePrefixTable(README)].sort(), ["SET", "TAB"]);
});

test("repository spec has no problems", () => {
    assert.deepEqual(lintSpec(path.join(__dirname, "..", "docs", "spec")), []);
});

// Old BetterDuet names that must not survive in the DUET requirements and body text.
// Matched case-insensitively, so `BETTERDUET:tab` or `Bd-notice` are caught too.
const OLD_DUET_NAMES = /betterduet|\bbd-|data-bd-link|--bd-/i;

// The old ruleset ID `guard`, with or without backticks. Matched case-sensitively and only as a whole
// token, so the `GUARD` prefix, `GUARD-001`, `duet_guard` and `session-guard.md` are not caught.
// A standalone lowercase "guard" in prose (for example the English word) is caught too; write it another way.
const OLD_RULESET_ID = /(?<![\w-])guard(?![\w-])/;

// Fragments that may keep an old name, each for a stated reason. They are matched case-sensitively and
// removed from the line before the checks above, so the rest of the line is still checked.
const OLD_NAME_ALLOWLIST = [
    // Provenance links to the read-only source repository.
    /https:\/\/github\.com\/kmch4n\/BetterDuet\b[^\s)]*/g,
    // Provenance notes saying a requirement was written for the original single-service extension.
    /BetterDuet 単体/g,
    // The `deffica:base:coex` field that records whether BetterDuet is enabled (COEX-001). Allowed only
    // where the field is compared with one of its states, as in `betterDuet` が `"absent"`.
    /`betterDuet` が `"(?:enabled|absent|unknown)"`/g,
    // The manifest `name` that COEX-001 matches to detect the original extension. Allowed only after the
    // `name` field, as in `name` が `BetterDuet`.
    /`name` が `BetterDuet`/g,
];

function hasOldDuetName(line) {
    const rest = OLD_NAME_ALLOWLIST.reduce((text, re) => text.replace(re, " "), line);
    return OLD_DUET_NAMES.test(rest) || OLD_RULESET_ID.test(rest);
}

test("old DUET name check catches renamed names and allows only the stated fragments", () => {
    const caught = [
        "sessionStorage の `BETTERDUET:tab`",
        "`Betterduet-landing` に移す",
        "ルールセット guard を無効にする",
        'rule_resources の "guard"',
        "BetterDuet 単体では `betterduet:settings` を使う",
        "`betterDuet` と `bd-notice`",
        "[x](https://github.com/kmch4n/BetterDuet) と `--BD-color`",
        "`betterDuet` の値を読む",
        "`BetterDuet` を無効にする",
        "this rule is a guard against GETs",
    ];
    for (const line of caught) {
        assert.equal(hasOldDuetName(line), true, line);
    }
    const allowed = [
        '`deffica:base:coex` の `betterDuet` が `"absent"`',
        '`betterDuet` が `"enabled"` か `"unknown"` のとき',
        "`name` が `BetterDuet` の項目",
        "BetterDuet 単体のポップアップを前提に書いた",
        "[RELEASING.md](https://github.com/kmch4n/BetterDuet/blob/main/docs/RELEASING.md)",
        "GUARD-001、`GUARD`、`duet_guard`、[s](session-guard.md)、NOTICE-GUARD-1、Q-GUARD-1",
    ];
    for (const line of allowed) {
        assert.equal(hasOldDuetName(line), false, line);
    }
});

function stripHistory(text, file) {
    const kept = [];
    let sectionSkipped = false; // a whole level-2 section
    let entrySkipped = false; // one E-NNN block
    for (const line of text.split("\n")) {
        const heading = /^(#{2,3}) (.*)$/.exec(line);
        if (heading) {
            const level = heading[1].length;
            const title = heading[2];
            if (level === 2) {
                entrySkipped = false;
                sectionSkipped =
                    title === "BetterDuet での確認の記録" || // Verification record made on the original extension.
                    (file === "architecture.md" && title === "未決事項"); // Q entries quote the old names on purpose.
            } else {
                // Observation entries record what was seen, under the names used then.
                entrySkipped = /^E-\d+/.test(title);
            }
        }
        if (!sectionSkipped && !entrySkipped) {
            kept.push(line);
        }
    }
    return kept;
}

function markdownFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(dir, e.name);
        return e.isDirectory() ? markdownFiles(full) : e.name.endsWith(".md") ? [full] : [];
    });
}

test("services/duet keeps no BetterDuet names outside the history", () => {
    const root = path.join(__dirname, "..", "docs", "spec", "services", "duet");
    const found = [];
    for (const file of markdownFiles(root)) {
        const lines = stripHistory(fs.readFileSync(file, "utf8"), path.basename(file));
        for (const line of lines) {
            if (hasOldDuetName(line)) {
                found.push(`${path.relative(root, file)}: ${line.slice(0, 100)}`);
            }
        }
    }
    assert.deepEqual(found, []);
});
