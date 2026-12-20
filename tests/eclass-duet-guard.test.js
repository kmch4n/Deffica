const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const DUET = "DUET の URL のため、保存もプレビューもしませんでした。";
const UNREADABLE = "URL を読み取れなかったため、保存もプレビューもしませんでした。";
const ECLASS_PAGE = "https://eclass.doshisha.ac.jp/webclass/course.php/1/";

function loadGuard() {
    const context = { URL };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync("extension/eclass/utils/duet-guard.js", "utf8"), context);
    return context.DefficaEclass.duetGuard;
}

test("ECORE-008: a DUET URL is refused whatever the scheme, port, case or trailing dot", () => {
    const { refusalReason } = loadGuard();

    for (const url of [
        "https://duet.doshisha.ac.jp/x",
        "HTTP://DUET.doshisha.ac.jp:8080/x.pdf",
        "https://duet.doshisha.ac.jp./x.pdf",
        // The URL parser leaves the host's case alone for a scheme it does not know.
        "webcal://DUET.doshisha.ac.jp/x",
    ]) {
        assert.equal(refusalReason(url), DUET, url);
        assert.equal(refusalReason(url, ECLASS_PAGE), DUET, url);
    }
    assert.equal(refusalReason("x.pdf", "https://duet.doshisha.ac.jp/gakusei/"), DUET);
    assert.equal(refusalReason("//duet.doshisha.ac.jp/x.pdf", ECLASS_PAGE), DUET);
});

test("ECORE-008: an e-class URL is allowed, absolute or relative to an e-class page", () => {
    const { refusalReason } = loadGuard();

    assert.equal(refusalReason("https://eclass.doshisha.ac.jp/webclass/loadit.php?file=x.pdf"), null);
    assert.equal(refusalReason("/webclass/messages.php/inbox", ECLASS_PAGE), null);
    assert.equal(refusalReason("file_down.php?file_name=x.pdf", ECLASS_PAGE), null);
    // Only the host counts: DUET's name elsewhere in the URL does not.
    assert.equal(refusalReason("loadit.php?url=https://duet.doshisha.ac.jp/x", ECLASS_PAGE), null);
});

test("ECORE-008: a relative URL without a base is refused as unreadable", () => {
    const { refusalReason } = loadGuard();

    assert.equal(refusalReason("file_down.php?file_name=x.pdf"), UNREADABLE);
    assert.equal(refusalReason("/webclass/messages.php/inbox", ""), UNREADABLE);
    assert.equal(refusalReason("https://[", ECLASS_PAGE), UNREADABLE);
});
