const assert = require("node:assert/strict");
const test = require("node:test");
const { createPage, load } = require("./eclass-dom");

const INBOX_URL = "https://eclass.doshisha.ac.jp/webclass/messages.php/inbox";
const INBOX_ACTION = "/webclass/messages.php/inbox";
const DUET_URL = "https://duet.doshisha.ac.jp/x";
const SCRIPTS = ["base/coex-reader.js", "eclass/utils/duet-guard.js", "eclass/message-tools.js"];
const LABEL = "すべて既読にする";

const boxes = (values) => values.map((value) => `<input type="checkbox" name="id[]" value="${value}" />`).join("");

// The inbox lists the same messages twice: a visible table and a hidden mobile list.
function inbox({
    action = INBOX_ACTION,
    ids = [1, 2, 3],
    download = '<button type="submit" name="downloadmsg">ダウンロード</button>',
    unset = '<button type="submit" name="UNSET_UNREADFLAG">既読にする</button>',
    tableStyle = "",
    listStyle = "display: none",
} = {}) {
    return (
        `<form id="message-form" action="${action}">` +
        download +
        unset +
        '<input type="checkbox" name="autochecker" />' +
        `<table id="MsgListTable" style="${tableStyle}"><tbody><tr><td>${boxes(ids)}</td></tr></tbody></table>` +
        `<div style="${listStyle}">${boxes(ids)}</div>` +
        download +
        "</form>"
    );
}

async function open(html) {
    const page = createPage(html, { url: INBOX_URL });
    load(page, SCRIPTS);
    await page.flush();
    page.submits = [];
    const form = page.document.querySelector("form");
    form.addEventListener("submit", (event) => page.submits.push(event.submitter));
    return page;
}

const added = (page) => Array.from(page.document.querySelectorAll(".dfe-mark-all-read"));
const checked = (page) =>
    Array.from(page.document.querySelectorAll('input[type="checkbox"]'), (checkbox) => checkbox.checked);
const unsetButton = (page) => page.document.querySelector('[name="UNSET_UNREADFLAG"]');

// MSG-004: what a refused send leaves behind.
function assertNothingHappened(page) {
    assert.equal(page.submits.length, 0);
    assert.equal(page.submissions.length, 0);
    assert.deepEqual(checked(page), [false, false, false, false, false, false, false]);
    assert.deepEqual(
        added(page).map((button) => [button.disabled, button.textContent]),
        [
            [false, LABEL],
            [false, LABEL],
        ],
    );
}

test("MSG-003: one button follows each download button, also when run twice", async () => {
    const page = await open(inbox());
    load(page, ["eclass/message-tools.js"]);
    await page.flush();

    assert.equal(added(page).length, 2);
    for (const download of page.document.querySelectorAll('[name="downloadmsg"]')) {
        const button = download.nextElementSibling;
        assert.ok(button.classList.contains("dfe-mark-all-read"));
        assert.equal(button.localName, "button");
        assert.equal(button.type, "button");
        assert.equal(button.textContent, LABEL);
        assert.equal(button.title, "このページのメッセージをすべて既読にします");
    }
});

test("MSG-003: a click checks the visible boxes and autochecker, disables both buttons and submits once", async () => {
    const page = await open(inbox());
    const [upper, lower] = added(page);

    upper.click();
    await page.flush();

    // autochecker, then the three visible boxes, then the three hidden ones.
    assert.deepEqual(checked(page), [true, true, true, true, false, false, false]);
    assert.equal(upper.disabled, true);
    assert.equal(lower.disabled, true);
    assert.equal(upper.textContent, "既読にしています…");
    assert.equal(lower.textContent, LABEL);
    assert.equal(page.submits.length, 1);
    assert.ok(page.submits[0] === unsetButton(page));
    assert.equal(page.submissions.length, 1);
});

test("MSG-003: the visible list's boxes are checked, or the table's when no box is visible", async () => {
    // autochecker, then the table's three boxes, then the other list's three.
    for (const [styles, expected] of [
        [{ tableStyle: "display: none", listStyle: "" }, [true, false, false, false, true, true, true]],
        [{ tableStyle: "display: none" }, [true, true, true, true, false, false, false]],
    ]) {
        const page = await open(inbox(styles));

        added(page)[0].click();
        await page.flush();

        assert.deepEqual(checked(page), expected, JSON.stringify(styles));
        assert.equal(page.submissions.length, 1);
    }
});

test("MSG-003: an empty inbox or a page without the download button gets nothing; without UNSET_UNREADFLAG a click changes nothing", async () => {
    assert.equal(added(await open(inbox({ ids: [] }))).length, 0);
    assert.equal(added(await open(inbox({ download: "" }))).length, 0);

    const page = await open(inbox({ unset: "" }));
    added(page)[0].click();
    await page.flush();

    assertNothingHappened(page);
});

test("MSG-004: a DUET form action sends nothing and changes no box or button", async () => {
    const page = await open(inbox({ action: DUET_URL }));
    // Without formaction, the button's formAction property would report the page's own URL.
    assert.equal(unsetButton(page).hasAttribute("formaction"), false);

    added(page)[0].click();
    await page.flush();

    assertNothingHappened(page);
});

test("MSG-004: a DUET formaction on the submit button is refused too", async () => {
    const unset = `<button type="submit" name="UNSET_UNREADFLAG" formaction="${DUET_URL}">既読にする</button>`;
    const page = await open(inbox({ unset }));

    added(page)[0].click();
    await page.flush();

    assertNothingHappened(page);
});

test("MSG-004: a destination that is not a URL is refused", async () => {
    const page = await open(inbox({ action: "https://[" }));

    added(page)[0].click();
    await page.flush();

    assertNothingHappened(page);
});

test("MSG-004: the e-class inbox action submits once", async () => {
    // The formaction wins over the form's action, so a DUET action that is never used does not matter.
    const unset = `<button type="submit" name="UNSET_UNREADFLAG" formaction="${INBOX_ACTION}">既読にする</button>`;
    for (const html of [inbox(), inbox({ action: DUET_URL, unset })]) {
        const page = await open(html);

        added(page)[0].click();
        await page.flush();

        assert.equal(page.submits.length, 1);
        assert.equal(page.submissions.length, 1);
    }
});
