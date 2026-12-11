"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { buildZip } = require("../tools/build-zip.js");

const repoRoot = path.join(__dirname, "..");
// The list comes from git, not from the script's own filter, so a file the script drops by mistake shows up.
const tracked = execFileSync("git", ["ls-files", "-z", "extension"], { cwd: repoRoot, encoding: "utf8" })
    .split("\0")
    .filter(Boolean)
    .map((file) => file.slice("extension/".length));
const fixtures = ["_metadata/generated_indexed_rulesets/x", ".DS_Store", "duet/.hidden", "duet/_nested.js"];

let tempDir;
let srcDir;
let result;
let zipped;

// Written apart from the script's table, so that a wrong table there does not pass here.
function crc32(buffer) {
    let crc = 0xffffffff;
    for (const byte of buffer) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit += 1) {
            crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}

// Reads the entries listed in the central directory. The script writes no archive comment, so the end record is last.
function readZip(file) {
    const zip = fs.readFileSync(file);
    const end = zip.length - 22;
    assert.equal(zip.readUInt32LE(end), 0x06054b50, "end of central directory record");
    const count = zip.readUInt16LE(end + 10);
    const entries = new Map();
    let offset = zip.readUInt32LE(end + 16);
    for (let index = 0; index < count; index += 1) {
        assert.equal(zip.readUInt32LE(offset), 0x02014b50, "central directory header");
        const method = zip.readUInt16LE(offset + 10);
        const crc = zip.readUInt32LE(offset + 16);
        const compressedSize = zip.readUInt32LE(offset + 20);
        const size = zip.readUInt32LE(offset + 24);
        const nameLength = zip.readUInt16LE(offset + 28);
        const name = zip.toString("utf8", offset + 46, offset + 46 + nameLength);
        const local = zip.readUInt32LE(offset + 42);
        assert.equal(zip.readUInt32LE(local), 0x04034b50, `local header of ${name}`);
        const localNameLength = zip.readUInt16LE(local + 26);
        assert.equal(zip.toString("utf8", local + 30, local + 30 + localNameLength), name);
        const start = local + 30 + localNameLength + zip.readUInt16LE(local + 28);
        const stored = zip.subarray(start, start + compressedSize);
        assert.equal(method, 8, `${name} is deflated`);
        const data = zlib.inflateRawSync(stored);
        assert.equal(data.length, size, `size of ${name}`);
        assert.equal(crc32(data), crc, `CRC-32 of ${name}`);
        entries.set(name, data);
        offset += 46 + nameLength + zip.readUInt16LE(offset + 30) + zip.readUInt16LE(offset + 32);
    }
    return entries;
}

test.before(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "deffica-zip-"));
    srcDir = path.join(tempDir, "extension");
    for (const file of tracked) {
        const target = path.join(srcDir, file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(repoRoot, "extension", file), target);
    }
    for (const file of fixtures) {
        const target = path.join(srcDir, file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, "fixture\n");
    }
    const outFile = path.join(tempDir, "release", "deffica.zip");
    result = buildZip({ srcDir, outFile });
    zipped = readZip(outFile);
});

test.after(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test("BASE-007: _metadata/ is left out", () => {
    assert.deepEqual(
        [...zipped.keys()].filter((name) => name.startsWith("_metadata/")),
        [],
    );
});

test("BASE-007: the mux.js licence is included", () => {
    assert.ok(zipped.has("vendor/mux.js/LICENSE"));
});

test("BASE-007: every other file is at the top level, byte for byte", () => {
    const expected = [...tracked, "duet/_nested.js"].sort();
    assert.deepEqual([...zipped.keys()], expected);
    assert.deepEqual(result.entries, expected);
    for (const [name, data] of zipped) {
        assert.ok(data.equals(fs.readFileSync(path.join(srcDir, name))), `contents of ${name}`);
    }
});
