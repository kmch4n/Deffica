const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const { createPage, load } = require("./eclass-dom");

const INBOX_URL = "https://eclass.doshisha.ac.jp/webclass/messages.php/inbox";
const TOP_URL = "https://eclass.doshisha.ac.jp/webclass/";
const VIEWER = "/webclass/msg_viewer.php?id=1";

async function createHarness(currentUrl = "https://eclass.doshisha.ac.jp/webclass/course.php/1") {
    let clickListener = null;
    const opened = [];
    const originalOpen = (url, target) => {
        opened.push({ url, target });
    };
    const context = {
        DefficaCoexReader: { readCoex: async () => ({ betterDuet: "absent", betterEclass: "absent" }) },
        DefficaEclass: {
            settings: {
                async getSettings() {
                    return { preventMessagePopup: true };
                },
                onSettingsChanged() {},
            },
        },
        chrome: {
            storage: {
                sync: {
                    async get(defaults) {
                        return defaults;
                    },
                },
            },
        },
        console,
        document: {
            addEventListener(type, listener) {
                if (type === "click") clickListener = listener;
            },
        },
        location: { href: currentUrl },
        open: originalOpen,
    };
    context.window = context;
    vm.createContext(context);
    vm.runInContext(fs.readFileSync("extension/eclass/message-interceptor.js", "utf8"), context);
    await new Promise((resolve) => setImmediate(resolve));

    return {
        click(event) {
            return clickListener(event);
        },
        context,
        opened,
        originalOpen,
    };
}

function createClickEvent({ href = "", onclick = "" }) {
    let prevented = false;
    let stopped = false;
    const link = href ? { href, getAttribute: () => null } : null;
    const onclickTarget = onclick
        ? {
              getAttribute(name) {
                  return name === "onclick" ? onclick : null;
              },
          }
        : null;

    return {
        event: {
            preventDefault() {
                prevented = true;
            },
            stopPropagation() {
                stopped = true;
            },
            target: {
                closest(selector) {
                    if (selector === "a") return link;
                    if (selector === "[onclick]") return onclickTarget;
                    return null;
                },
            },
        },
        wasPrevented: () => prevented,
        wasStopped: () => stopped,
    };
}

test("MSG-002: does not replace the global window.open function", async () => {
    const harness = await createHarness();

    assert.equal(harness.context.open, harness.originalOpen);
    assert.equal(harness.context.filedownload, undefined);
});

test("MSG-002: opens explicit message helper navigation in a normal tab", async () => {
    const harness = await createHarness();
    const click = createClickEvent({ onclick: "openMessageWindow('msg_viewer.php?id=10')" });

    harness.click(click.event);

    assert.equal(click.wasPrevented(), true);
    assert.equal(click.wasStopped(), true);
    assert.deepEqual(harness.opened, [{ url: "msg_viewer.php?id=10", target: "_blank" }]);
});

test("MSG-002: keeps message-to-message navigation in the current tab", async () => {
    const harness = await createHarness("https://eclass.doshisha.ac.jp/webclass/msg_viewer.php?id=1");
    const targetUrl = "https://eclass.doshisha.ac.jp/webclass/msg_editor.php?id=2";
    const click = createClickEvent({ href: targetUrl });

    harness.click(click.event);

    assert.equal(click.wasPrevented(), true);
    assert.equal(harness.context.location.href, targetUrl);
});

test("MSG-002: does not intercept quiz filedownload handlers", async () => {
    const harness = await createHarness("https://eclass.doshisha.ac.jp/webclass/qstn_frame.php");
    const click = createClickEvent({ onclick: "filedownload('file_down.php?id=1')" });

    harness.click(click.event);

    assert.equal(click.wasPrevented(), false);
    assert.equal(click.wasStopped(), false);
    assert.equal(harness.opened.length, 0);
});

test("MSG-002: keeps navigation inside the new messages.php inbox in the current tab", async () => {
    const harness = await createHarness("https://eclass.doshisha.ac.jp/webclass/messages.php/inbox");
    const targetUrl = "https://eclass.doshisha.ac.jp/webclass/messages.php/inbox/abc?page=1";
    const click = createClickEvent({ href: targetUrl });

    harness.click(click.event);

    assert.equal(click.wasPrevented(), true);
    assert.equal(harness.context.location.href, targetUrl);
});

test("MSG-002: opens the top-page message window helper for messages.php in a normal tab", async () => {
    const harness = await createHarness("https://eclass.doshisha.ac.jp/webclass/");
    const click = createClickEvent({ onclick: "return openMessageWindow('/webclass/messages.php/inbox')" });

    harness.click(click.event);

    assert.equal(click.wasPrevented(), true);
    assert.deepEqual(harness.opened, [{ url: "/webclass/messages.php/inbox", target: "_blank" }]);
});

test("MSG-002: does not treat other pages as message pages", async () => {
    const harness = await createHarness("https://eclass.doshisha.ac.jp/webclass/messages.php/inbox");
    const click = createClickEvent({ href: "https://eclass.doshisha.ac.jp/webclass/information.php/post/1/" });

    harness.click(click.event);

    assert.equal(click.wasPrevented(), false);
});

// A page with the real event order: the script captures at the document, then the page's own handlers run.
async function openPage(url, html, { preventMessagePopup = true } = {}) {
    const page = createPage(html, { url });
    page.storage.items["deffica:eclass:settings"] = { preventMessagePopup };
    page.handled = [];
    for (const name of ["openMessageWindow", "openMessage", "setpage"]) {
        page.window[name] = (argument) => page.handled.push([name, argument]);
    }
    load(page, ["base/coex-reader.js", "eclass/utils/settings.js", "eclass/message-interceptor.js"]);
    await page.flush();
    return page;
}

const WINDOW_BUTTON = `<button type="button" onclick="openMessageWindow('${VIEWER}')">open</button>`;
const SENT_LINK = '<a href="/webclass/messages.php/sent" target="_blank">sent</a>';

async function clickOn(url, html, selector, options) {
    const page = await openPage(url, html, options);
    page.document.querySelector(selector).click();
    await page.flush();
    return page;
}

// openMessage with double quotes, which the fake parser cannot read from markup.
async function clickOpenMessage(url, options) {
    const page = await openPage(url, '<button type="button">open</button>', options);
    const button = page.document.querySelector("button");
    button.setAttribute("onclick", 'openMessage("/webclass/messages.php/inbox")');
    button.click();
    await page.flush();
    return page;
}

test("MSG-002: the inbox button moves the same tab, the top page button opens a new one", async () => {
    const inbox = await clickOn(INBOX_URL, WINDOW_BUTTON, "button");
    assert.deepEqual(inbox.window.location.assignments, [VIEWER]);
    assert.deepEqual(inbox.opened, []);
    assert.deepEqual(inbox.handled, []);

    const top = await clickOn(TOP_URL, WINDOW_BUTTON, "button");
    assert.deepEqual(top.opened, [[VIEWER, "_blank"]]);
    assert.deepEqual(top.window.location.assignments, []);
    assert.deepEqual(top.handled, []);

    const other = await clickOpenMessage(TOP_URL);
    assert.deepEqual(other.opened, [["/webclass/messages.php/inbox", "_blank"]]);
    assert.deepEqual(other.window.location.assignments, []);
    assert.deepEqual(other.handled, []);
});

test("MSG-002: a link between message pages keeps the tab even with target=_blank", async () => {
    const page = await clickOn(INBOX_URL, SENT_LINK, "a");

    assert.deepEqual(page.window.location.assignments, ["https://eclass.doshisha.ac.jp/webclass/messages.php/sent"]);
    assert.deepEqual(page.opened, []);
    assert.deepEqual(page.linkClicks, []);
});

test("MSG-002: with the switch off, or for an unrelated onclick, the page's own handler runs", async () => {
    const off = { preventMessagePopup: false };
    const untouched = (page) => {
        assert.deepEqual(page.opened, []);
        assert.deepEqual(page.window.location.assignments, []);
    };

    for (const url of [INBOX_URL, TOP_URL]) {
        const button = await clickOn(url, WINDOW_BUTTON, "button", off);
        assert.deepEqual(button.handled, [["openMessageWindow", VIEWER]], url);
        untouched(button);

        const other = await clickOpenMessage(url, off);
        assert.deepEqual(other.handled, [["openMessage", "/webclass/messages.php/inbox"]], url);
        untouched(other);
    }

    const link = await clickOn(INBOX_URL, SENT_LINK, "a", off);
    assert.deepEqual(
        link.linkClicks.map(({ target }) => target),
        ["_blank"],
    );
    untouched(link);

    const unrelated = await clickOn(INBOX_URL, '<button type="button" onclick="setpage(2)">2</button>', "button");
    assert.deepEqual(unrelated.handled, [["setpage", 2]]);
    untouched(unrelated);
});
