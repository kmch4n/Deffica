const assert = require("node:assert/strict");
const test = require("node:test");
const { createPage, load } = require("./eclass-dom");

const SETTINGS_KEY = "deffica:eclass:settings";
const DARK_FILES = ["base/coex-reader.js", "eclass/utils/settings.js", "eclass/dark-mode.js"];
const FOOTER_FILES = ["base/coex-reader.js", "eclass/footer-branding.js"];
const MESSAGE_URL = "https://eclass.doshisha.ac.jp/webclass/msg_viewer.php?msg=1";
const WARNING = "ダークモードはメッセージページに対応していません";
const PAGE =
    '<div id="white" style="background-color: #ffffff; color: #000">text</div>' +
    '<table id="table" bgcolor="#ffffff"><tbody><tr><td class="bgc_main" bgcolor="#336699">main</td></tr></tbody></table>' +
    '<div class="dfe-scope">part</div>';

async function darkPage({ enabled = true, url, html = PAGE } = {}) {
    const page = createPage(html, url ? { url } : undefined);
    page.storage.items[SETTINGS_KEY] = { enableDarkMode: enabled };
    load(page, DARK_FILES);
    await page.flush();
    return page;
}

// What the settings screen does: store the value, then tell the tab.
async function switchDarkMode(page, enabled, type = "eclass:darkModeSettingChanged") {
    page.storage.items[SETTINGS_KEY] = { enableDarkMode: enabled };
    const delivery = page.messages.send({ type, settings: { enableDarkMode: enabled } });
    await page.flush();
    return delivery;
}

const byId = (page, id) => page.document.getElementById(id);
const count = (page, selector) => page.document.querySelectorAll(selector).length;
const isDark = (page) => page.document.documentElement.classList.contains("dfe-dark");

function attributesOfAll(page) {
    return Array.from(page.document.querySelectorAll("*"), (element) => [element.localName, [...element.attributes]]);
}

// The selectors of every rule in a style sheet without nested at-rules.
function selectorsOf(css) {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(bare, /@/, "at-rules need their own parsing");
    const selectors = [];
    for (const [, list] of bare.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
        let depth = 0;
        let current = "";
        for (const char of list) {
            if (char === "(" || char === "[") depth += 1;
            if (char === ")" || char === "]") depth -= 1;
            if (char === "," && depth === 0) {
                selectors.push(current.trim());
                current = "";
            } else {
                current += char;
            }
        }
        selectors.push(current.trim());
    }
    return selectors;
}

async function darkSelectors() {
    const page = await darkPage();
    return selectorsOf(byId(page, "dfe-dark-mode").textContent);
}

test("LOOK-002: dark mode darkens inline white and keeps bgc_main", async () => {
    const page = await darkPage();

    assert.equal(isDark(page), true);
    assert.equal(count(page, "#dfe-dark-mode"), 1);
    assert.equal(byId(page, "white").getAttribute("style"), "background-color: #161b22; color: #c9d1d9");
    assert.equal(byId(page, "table").getAttribute("bgcolor"), "#161b22");
    assert.equal(page.document.querySelector("td.bgc_main").getAttribute("bgcolor"), "#336699");
});

test("LOOK-002: an element added later is darkened after the next frame", async () => {
    const page = await darkPage();
    const late = page.document.createElement("p");
    late.setAttribute("style", "background: white");

    page.document.body.appendChild(late);
    assert.equal(late.getAttribute("style"), "background: white");
    await page.flush();

    assert.equal(late.getAttribute("style"), "background: #161b22");
});

test("LOOK-002: with the switch off nothing changes", async () => {
    const before = attributesOfAll(createPage(PAGE));

    const page = await darkPage({ enabled: false });
    await page.advance(2000);

    assert.ok(before.length > 5);
    assert.deepEqual(attributesOfAll(page), before);
    assert.equal(count(page, "style"), 0);
    assert.equal(page.document.observers.size, 0);
});

test("LOOK-002: every dark mode rule is conditioned on html.dfe-dark", async () => {
    const selectors = await darkSelectors();

    assert.ok(selectors.length > 200, `only ${selectors.length} selectors were read`);
    for (const selector of selectors) {
        assert.match(
            selector,
            /^(:where\(html\.dfe-dark\)( |::-webkit-scrollbar|\[style\*=)|html:where\(\.dfe-dark\)$)/,
        );
    }
    // An inline style can sit on html itself, which the descendant form cannot reach either.
    const inline = selectors.filter((selector) => selector.startsWith(":where(html.dfe-dark) [style*="));
    assert.equal(inline.length, 18);
    for (const selector of inline) {
        const self = selector.replace(":where(html.dfe-dark) ", ":where(html.dfe-dark)");
        assert.ok(selectors.includes(self), self);
    }
    // The page's own scrollbar belongs to html, which the descendant form cannot reach.
    for (const scrollbar of ["", "-track", "-thumb", "-thumb:hover"]) {
        assert.ok(selectors.includes(`:where(html.dfe-dark) ::-webkit-scrollbar${scrollbar}`));
        assert.ok(selectors.includes(`:where(html.dfe-dark)::-webkit-scrollbar${scrollbar}`));
    }
});

test("LOOK-002: rules for e-class's own active and active-blank classes keep those names", async () => {
    const selectors = await darkSelectors();

    for (const selector of [
        ".schedule-table tbody td.active",
        ".schedule-table tbody td.active-blank",
        ".nav-tabs > li.active > a",
        ".navbar-default .navbar-nav > .active > a",
    ]) {
        assert.ok(selectors.includes(`:where(html.dfe-dark) ${selector}`), selector);
    }
    assert.deepEqual(
        selectors.filter((selector) => selector.includes("dfe-active")),
        [],
    );
});

test("LOOK-003: the off message restores the page without reload", async () => {
    const page = await darkPage();
    assert.equal(isDark(page), true);

    await switchDarkMode(page, false);

    assert.equal(isDark(page), false);
    assert.equal(byId(page, "dfe-dark-mode"), null);
    assert.equal(byId(page, "white").getAttribute("style"), "background-color: #ffffff; color: #000");
    assert.equal(byId(page, "table").getAttribute("bgcolor"), "#ffffff");
    assert.equal(byId(page, "table").getAttribute("style"), null);
    assert.equal(page.document.observers.size, 0);
    assert.equal(page.window.location.reloads, 0);
});

test("LOOK-003: a value the page changed after dark mode wrote it is kept", async () => {
    const page = await darkPage();

    byId(page, "white").setAttribute("style", "background-color: red");
    await page.flush();
    await switchDarkMode(page, false);

    assert.equal(isDark(page), false);
    assert.equal(byId(page, "white").getAttribute("style"), "background-color: red");
});

test("LOOK-003: on, off, on leaves one style and one observer", async () => {
    const page = await darkPage({ enabled: false });

    const style = () => byId(page, "white").getAttribute("style");
    const original = "background-color: #ffffff; color: #000";
    const darkened = "background-color: #161b22; color: #c9d1d9";

    await switchDarkMode(page, true);
    await switchDarkMode(page, false);
    assert.equal(style(), original);
    await switchDarkMode(page, true);
    await switchDarkMode(page, true);
    assert.equal(style(), darkened);

    assert.equal(isDark(page), true);
    assert.equal(count(page, "#dfe-dark-mode"), 1);
    assert.equal(page.document.observers.size, 1);

    await switchDarkMode(page, false);
    assert.equal(style(), original);
});

test("LOOK-003: an unprefixed darkModeSettingChanged is ignored and no reply is sent", async () => {
    const page = await darkPage();

    const unprefixed = await switchDarkMode(page, false, "darkModeSettingChanged");
    assert.equal(isDark(page), true);
    assert.equal(count(page, "#dfe-dark-mode"), 1);

    const prefixed = await switchDarkMode(page, false);
    assert.equal(isDark(page), false);
    for (const delivery of [unprefixed, prefixed]) {
        assert.deepEqual(delivery.returned, [undefined]);
        assert.deepEqual(delivery.responses, []);
    }
});

test("LOOK-004: the message page gets the banner instead of dark mode", async () => {
    for (const url of [MESSAGE_URL, MESSAGE_URL.replace("msg_viewer", "msg_editor")]) {
        const page = await darkPage({ url });

        assert.equal(isDark(page), false);
        assert.equal(byId(page, "dfe-dark-mode"), null);
        assert.equal(byId(page, "white").getAttribute("style"), "background-color: #ffffff; color: #000");
        const banners = page.document.querySelectorAll('[role="status"]');
        assert.equal(banners.length, 1);
        assert.equal(banners[0].id, "dfe-dark-mode-warning");
        assert.equal(banners[0].textContent, WARNING);
        assert.equal(banners[0].parentElement, page.document.body);
    }
});

test("LOOK-004: the banner leaves after 5.5 s and a second on message adds none", async () => {
    const page = await darkPage({ url: MESSAGE_URL });

    await switchDarkMode(page, true);
    assert.equal(count(page, '[role="status"]'), 1);
    await page.advance(5000);
    assert.equal(count(page, '[role="status"]'), 1);
    await page.advance(500);

    assert.equal(count(page, '[role="status"]'), 0);
});

test("LOOK-004: with the switch off no banner appears", async () => {
    const page = await darkPage({ enabled: false, url: MESSAGE_URL });
    await page.advance(6000);

    assert.equal(count(page, '[role="status"]'), 0);
});

const FOOTER = '<div class="ft-footer"><div class="ft-footer_message">Powered by WebClass</div></div>';

async function footerPage(html) {
    const page = createPage(html);
    page.chrome.runtime.getManifest = () => ({ version: "1.2.3" });
    load(page, FOOTER_FILES);
    await page.flush();
    return page;
}

test("LOOK-005: the footer gains the Deffica link with the manifest version", async () => {
    const page = await footerPage(FOOTER);
    const footer = page.document.querySelector(".ft-footer_message");
    const links = footer.querySelectorAll("a");

    assert.equal(footer.textContent, "Powered by WebClass | Deffica v1.2.3");
    assert.equal(links.length, 1);
    assert.equal(links[0].getAttribute("href"), "https://github.com/kmch4n/Deffica");
    assert.equal(links[0].getAttribute("target"), "_blank");
    assert.equal(links[0].getAttribute("rel"), "noopener");
    assert.equal(links[0].getAttribute("title"), "Deffica - e-class と DUET を便利にする拡張機能");
    assert.equal(links[0].style.color, "inherit");
    assert.equal(links[0].classList.contains("dfe-footer-link"), true);
});

test("LOOK-005: running twice leaves one link", async () => {
    const page = await footerPage(FOOTER);

    load(page, ["eclass/footer-branding.js"]);
    await page.flush();

    const footer = page.document.querySelector(".ft-footer_message");
    assert.equal(footer.querySelectorAll("a").length, 1);
    assert.equal(footer.textContent, "Powered by WebClass | Deffica v1.2.3");
});

test("LOOK-005: without the footer nothing happens", async () => {
    const html = '<div class="ft-footer">Powered by WebClass</div>';
    const before = attributesOfAll(createPage(html));

    const page = await footerPage(html);

    assert.deepEqual(attributesOfAll(page), before);
    assert.equal(page.document.body.textContent, "Powered by WebClass");
});
