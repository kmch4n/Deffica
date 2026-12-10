"use strict";

// Spec shape checker for docs/spec. Uses only Node built-ins.
// Usage: node tools/spec-lint.js docs/spec

const fs = require("node:fs");
const path = require("node:path");

const STATUSES = new Set(["Draft", "Accepted", "Implemented", "Deprecated"]);
const REQUIREMENT_HEADING = /^###\s+([A-Z]{2,})-(\d{3})(?=\s|$)/;
const STATUS_LINE = /^- 状態:\s*(.*)$/;
const VERIFICATION_LINE = /^\s*(?:[-*]\s+)?確認方法:\s*(.*)$/;
const VERIFICATION_PLACEHOLDER = "（Implemented にするときに書く）";
const RECORD_HEADING = "確認の記録";
const PREFIX_HEADING = "要件 ID の接頭辞";

function splitLines(markdown) {
    return markdown.replace(/\r\n/g, "\n").split("\n");
}

// Yields { text, line, fenced } for each line; fence delimiters count as fenced.
function* iterateLines(markdown) {
    let fence = null;
    const lines = splitLines(markdown);
    for (let i = 0; i < lines.length; i++) {
        const text = lines[i];
        const match = /^\s*(`{3,}|~{3,})/.exec(text);
        if (fence) {
            if (match && match[1][0] === fence.char && match[1].length >= fence.length && /^\s*[`~]+\s*$/.test(text)) {
                fence = null;
            }
            yield { text, line: i + 1, fenced: true };
        } else if (match) {
            fence = { char: match[1][0], length: match[1].length };
            yield { text, line: i + 1, fenced: true };
        } else {
            yield { text, line: i + 1, fenced: false };
        }
    }
}

function firstCell(row) {
    const trimmed = row.trim().replace(/^\|/, "");
    const end = trimmed.indexOf("|");
    return (end === -1 ? trimmed : trimmed.slice(0, end)).trim();
}

function isSeparatorRow(row) {
    return /^\|?[\s:|-]+\|?$/.test(row.trim()) && row.includes("-");
}

// Single pass over one file's Markdown.
function scan(markdown) {
    const requirements = [];
    const statusLines = []; // { line, status }
    const links = []; // { line, target }
    const recordIds = new Set();
    let current = null; // requirement being collected
    let recordLevel = null; // level of the active "確認の記録" heading

    for (const { text, line, fenced } of iterateLines(markdown)) {
        if (fenced) continue;

        const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(text);
        if (heading) {
            const level = heading[1].length;
            if (recordLevel !== null && level <= recordLevel) recordLevel = null;
            if (heading[2] === RECORD_HEADING) recordLevel = level;
            if (level <= 3) current = null;
            const req = REQUIREMENT_HEADING.exec(text);
            if (req) {
                current = {
                    id: `${req[1]}-${req[2]}`,
                    prefix: req[1],
                    line,
                    status: null,
                    hasVerificationLine: false,
                };
                requirements.push(current);
            }
            continue;
        }

        const status = STATUS_LINE.exec(text);
        if (status) {
            const word = (/^[A-Za-z]+/.exec(status[1]) || [""])[0];
            statusLines.push({ line, status: word });
            if (current && current.status === null) current.status = word;
        }

        if (current) {
            const verification = VERIFICATION_LINE.exec(text);
            if (verification) {
                const value = verification[1].trim();
                if (value !== "" && value !== VERIFICATION_PLACEHOLDER) current.hasVerificationLine = true;
            }
        }

        if (recordLevel !== null && text.trim().startsWith("|") && !isSeparatorRow(text)) {
            for (const m of firstCell(text).matchAll(/[A-Z]{2,}-\d{3}(?!\d)/g)) recordIds.add(m[0]);
        }

        const withoutCode = text.replace(/`[^`]*`/g, "");
        for (const m of withoutCode.matchAll(/\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
            links.push({ line, target: m[1] });
        }
    }
    return { requirements, statusLines, links, recordIds };
}

function parseRequirements(markdown, file) {
    void file;
    return scan(markdown).requirements;
}

function parsePrefixTable(readmeMarkdown) {
    const prefixes = new Set();
    let inSection = false;
    let rowIndex = -1; // -1: table not started
    for (const { text, fenced } of iterateLines(readmeMarkdown)) {
        if (fenced) continue;
        if (/^#{1,6}\s/.test(text)) {
            if (rowIndex >= 0) break;
            inSection = text.includes(PREFIX_HEADING);
            continue;
        }
        if (!inSection) continue;
        if (text.trim().startsWith("|")) {
            rowIndex = Math.max(rowIndex, 0);
            // Row 0 is the header, row 1 the separator, the rest are data.
            if (rowIndex >= 2) {
                for (const m of firstCell(text).matchAll(/`([^`]+)`/g)) prefixes.add(m[1]);
            }
            rowIndex++;
        } else if (rowIndex >= 0) {
            break;
        }
    }
    return prefixes;
}

function listMarkdownFiles(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...listMarkdownFiles(full));
        else if (entry.isFile() && entry.name.endsWith(".md")) out.push(full);
    }
    return out.sort();
}

function lintLink(target, fromFile) {
    if (/^(https?:\/\/|mailto:|#)/.test(target)) return true;
    const base = target.split("#")[0];
    if (base === "") return true;
    let decoded = base;
    try {
        decoded = decodeURIComponent(base);
    } catch {
        // Keep the raw path when it is not valid percent-encoding.
    }
    return fs.existsSync(path.resolve(path.dirname(fromFile), decoded));
}

function lintSpec(specRoot) {
    const problems = [];
    const add = (file, line, code, message) => problems.push({ file, line, code, message });

    const readmePath = path.join(specRoot, "README.md");
    const prefixes = fs.existsSync(readmePath) ? parsePrefixTable(fs.readFileSync(readmePath, "utf8")) : new Set();
    if (prefixes.size === 0) {
        add("README.md", 1, "NO_PREFIX_TABLE", `README.md has no table under a heading containing "${PREFIX_HEADING}"`);
    }

    const seen = new Map(); // id -> "file:line"
    for (const full of listMarkdownFiles(specRoot)) {
        const file = path.relative(specRoot, full).split(path.sep).join("/");
        const { requirements, statusLines, links, recordIds } = scan(fs.readFileSync(full, "utf8"));

        for (const s of statusLines) {
            if (!STATUSES.has(s.status)) {
                add(file, s.line, "BAD_STATUS", `status "${s.status}" is not one of ${[...STATUSES].join(", ")}`);
            }
        }

        for (const req of requirements) {
            if (seen.has(req.id)) {
                add(file, req.line, "DUPLICATE_ID", `${req.id} is already defined at ${seen.get(req.id)}`);
            } else {
                seen.set(req.id, `${file}:${req.line}`);
            }
            if (prefixes.size > 0 && !prefixes.has(req.prefix)) {
                add(file, req.line, "UNKNOWN_PREFIX", `prefix ${req.prefix} is not in the README prefix table`);
            }
            if (req.status === null) {
                add(file, req.line, "MISSING_STATUS", `${req.id} has no "- 状態:" line`);
            } else if (req.status === "Implemented" && !req.hasVerificationLine && !recordIds.has(req.id)) {
                add(file, req.line, "MISSING_VERIFICATION", `${req.id} is Implemented but has no verification`);
            }
        }

        for (const link of links) {
            if (!lintLink(link.target, full)) {
                add(file, link.line, "BROKEN_LINK", `link target does not exist: ${link.target}`);
            }
        }
    }
    return problems;
}

function main(argv) {
    const root = argv[0];
    if (!root) {
        console.error("usage: node tools/spec-lint.js <spec-root>");
        return 2;
    }
    const problems = lintSpec(root);
    for (const p of problems) {
        console.log(`${path.join(root, p.file)}:${p.line} ${p.code} ${p.message}`);
    }
    return problems.length > 0 ? 1 : 0;
}

if (require.main === module) {
    process.exitCode = main(process.argv.slice(2));
}

module.exports = { parseRequirements, parsePrefixTable, lintSpec };
