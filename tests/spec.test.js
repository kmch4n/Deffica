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
