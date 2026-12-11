"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../extension/duet/core.js");
const fs = require("node:fs");
const path = require("node:path");

const extensionDir = path.join(__dirname, "..", "extension");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(extensionDir, file), "utf8"));
const manifest = readJson("manifest.json");
const contentScripts = manifest.content_scripts ?? [];
const rulesets = manifest.declarative_net_request.rule_resources;

const sorted = (list) => [...list].sort();
const ruleIds = (rulesetId) => {
    const resource = rulesets.find((r) => r.id === rulesetId);
    return sorted(readJson(resource.path).map((rule) => rule.id));
};

test("CORE-008: manifest_version is 3", () => {
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.name, "Deffica");
    assert.equal(manifest.version, "0.1.0");
});

test("BASE-005: permissions are exactly the five", () => {
    assert.deepEqual(
        sorted(manifest.permissions),
        sorted(["storage", "declarativeNetRequest", "downloads", "clipboardWrite", "management"]),
    );
});

test("BASE-005: host permissions are exactly the two services", () => {
    assert.deepEqual(
        sorted(manifest.host_permissions),
        sorted(["*://eclass.doshisha.ac.jp/*", "*://duet.doshisha.ac.jp/*"]),
    );
});

test("BASE-005, CORE-009: minimum Chrome is 111", () => {
    assert.equal(manifest.minimum_chrome_version, "111");
});

test("BASE-005: every content script match is on the two hosts", () => {
    for (const match of contentScripts.flatMap((cs) => cs.matches)) {
        assert.match(match, /^(\*|https?):\/\/(eclass|duet)\.doshisha\.ac\.jp\//);
    }
});

test("BASE-004: one enabled ruleset per service", () => {
    assert.deepEqual(sorted(rulesets.map((r) => r.id)), ["duet_guard", "eclass_headers"]);
    for (const resource of rulesets) {
        assert.equal(resource.enabled, true, resource.id);
    }
});

test("BASE-004: rule IDs are kept", () => {
    assert.deepEqual(ruleIds("duet_guard"), [1, 2, 3]);
    assert.deepEqual(ruleIds("eclass_headers"), [1, 2]);
});

test("BASE-005: every referenced file exists", () => {
    const { default_icon: actionIcon, default_popup: popup } = manifest.action;
    const referenced = [
        manifest.background.service_worker,
        ...Object.values(manifest.icons),
        ...Object.values(actionIcon),
        ...rulesets.map((r) => r.path),
        ...contentScripts.flatMap((cs) => [...(cs.js ?? []), ...(cs.css ?? [])]),
        ...(popup ? [popup] : []),
    ];
    for (const file of referenced) {
        assert.ok(fs.existsSync(path.join(extensionDir, file)), file);
    }
});

test("SET-007: the toggled ruleset is in the manifest", () => {
    assert.ok(rulesets.some((r) => r.id === core.GUARD_RULESET_ID));
});
