"use strict";

// Writes the release zip of extension/ (BASE-007). Node has no zip writer, so the records are written here.
// Usage: node tools/build-zip.js

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const ZIP_VERSION = 20;
const DEFLATE = 8;
// 1980-01-01 00:00, the earliest DOS date: the same input gives the same bytes.
const DOS_TIME = 0;
const DOS_DATE = 0x0021;

// zlib.crc32 needs Node 22.2, so the table is built here.
const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
        value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    return value >>> 0;
});

function crc32(buffer) {
    let crc = 0xffffffff;
    for (const byte of buffer) {
        crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

// Returns zip entry names (forward slashes). Dot names are skipped at any depth, "_" names only at the top level,
// where Chrome reserves them (it writes _metadata/ into a loaded extension).
function listFiles(srcDir, prefix = "") {
    return fs.readdirSync(path.join(srcDir, prefix)).flatMap((name) => {
        if (name.startsWith(".") || (prefix === "" && name.startsWith("_"))) {
            return [];
        }
        const entry = prefix === "" ? name : `${prefix}/${name}`;
        return fs.statSync(path.join(srcDir, entry)).isDirectory() ? listFiles(srcDir, entry) : [entry];
    });
}

// The fields that the local header and the central directory header share, from "version needed" on.
function writeCommonFields(header, offset, { name, crc, compressedSize, size }) {
    header.writeUInt16LE(ZIP_VERSION, offset);
    header.writeUInt16LE(0x0800, offset + 2); // The name is UTF-8.
    header.writeUInt16LE(DEFLATE, offset + 4);
    header.writeUInt16LE(DOS_TIME, offset + 6);
    header.writeUInt16LE(DOS_DATE, offset + 8);
    header.writeUInt32LE(crc, offset + 10);
    header.writeUInt32LE(compressedSize, offset + 14);
    header.writeUInt32LE(size, offset + 18);
    header.writeUInt16LE(name.length, offset + 22);
}

function buildZip({ srcDir, outFile }) {
    const entries = listFiles(srcDir).sort();
    const fileRecords = [];
    const directoryRecords = [];
    let offset = 0;
    for (const entry of entries) {
        const data = fs.readFileSync(path.join(srcDir, entry));
        const compressed = zlib.deflateRawSync(data);
        const fields = {
            name: Buffer.from(entry, "utf8"),
            crc: crc32(data),
            compressedSize: compressed.length,
            size: data.length,
        };

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        writeCommonFields(local, 4, fields);
        fileRecords.push(local, fields.name, compressed);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(ZIP_VERSION, 4);
        writeCommonFields(central, 6, fields);
        central.writeUInt32LE(offset, 42);
        directoryRecords.push(central, fields.name);

        offset += local.length + fields.name.length + compressed.length;
    }

    const directory = Buffer.concat(directoryRecords);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);

    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, Buffer.concat([...fileRecords, directory, end]));
    return { entries };
}

function main() {
    const root = path.join(__dirname, "..");
    const srcDir = path.join(root, "extension");
    const { version } = JSON.parse(fs.readFileSync(path.join(srcDir, "manifest.json"), "utf8"));
    const outFile = path.join(root, "release", `deffica-${version}.zip`);
    buildZip({ srcDir, outFile });
    console.log(outFile);
}

if (require.main === module) {
    main();
}

module.exports = { buildZip };
