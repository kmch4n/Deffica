const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { createFrames, createPage, load } = require("./eclass-dom");

const ROOT = path.join(__dirname, "..");
const COEX_KEY = "deffica:base:coex";
const SCRIPTS = ["base/coex-reader.js", "eclass/utils/settings.js", "eclass/utils/notices.js", "eclass/notice.js"];
const HEADER = '<div class="navbar"></div><p>本文</p>';

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
// The text column of the COEX-005 table.
const specText = (id) => {
    const line = read("docs/spec/architecture.md")
        .split("\n")
        .find((row) => row.startsWith(`| ${id} |`));
    return line.split("|")[4].trim();
};
const coexOf = (betterEclass) => ({ [COEX_KEY]: { betterDuet: "absent", betterEclass } });

async function run(betterEclass, html = HEADER) {
    const page = createPage(html);
    Object.assign(page.storage.items, coexOf(betterEclass));
    load(page, SCRIPTS);
    await page.advance(6000);
    return page;
}
const banners = (page) => page.document.querySelectorAll("#dfe-notice").length;

test("COEX-003, COEX-005: while BetterE-class is enabled the banner opens the body with the exact texts", async () => {
    const page = await run("enabled");
    const notice = page.document.getElementById("dfe-notice");

    assert.equal(banners(page), 1);
    assert.equal(page.document.body.firstChild === notice, true);
    assert.equal(notice.nextElementSibling.className, "navbar");
    assert.equal(notice.getAttribute("role"), "status");
    // Without this class the --dfe-* variables of dfe-tokens.css do not reach the banner.
    assert.equal(notice.classList.contains("dfe-scope"), true);
    assert.equal(notice.querySelector(".dfe-notice-title").textContent, "Deffica からのお知らせ");
    const text = notice.querySelector(".dfe-notice-text").textContent;
    assert.equal(text, specText("NOTICE-COEX-2"));
    assert.ok(text.includes("BetterE-class") && text.includes("chrome://extensions"));
    // chrome:// is plain text, never a link.
    assert.equal(notice.querySelector("a"), null);
});

test("COEX-003: with absent, unknown or no stored result there is no banner", async () => {
    for (const state of ["absent", "unknown"]) {
        assert.equal(banners(await run(state)), 0, state);
    }
    const page = createPage(HEADER);
    delete page.storage.items[COEX_KEY];
    load(page, SCRIPTS);
    await page.advance(6000);
    assert.equal(banners(page), 0, "no stored result");
});

test("COEX-003: no banner on a frameset page or in any frame, even when the script runs there", async () => {
    const tree = createFrames(
        {
            html: '<html><head></head><frameset cols="20%,80%"><frame name="left" /><frame name="right" /></frameset></html>',
            frames: [
                { name: "left", html: HEADER },
                { name: "right", html: HEADER },
            ],
        },
        { storage: coexOf("enabled") },
    );
    // As in Chrome, the body of a frameset page is the frameset element.
    assert.equal(tree.top.document.body.localName, "frameset");
    const frames = [tree.top, tree.frame("left"), tree.frame("right")];
    frames.forEach((frame) => load(frame, SCRIPTS));
    await tree.advance(6000);
    frames.forEach((frame) => assert.equal(banners(frame), 0));
});

test("COEX-003: a page without a body gets no banner and no error", async () => {
    const page = createPage("<html><head></head></html>");
    Object.assign(page.storage.items, coexOf("enabled"));
    load(page, SCRIPTS);
    await page.advance(6000);
    assert.equal(page.document.body, null);
    assert.equal(banners(page), 0);
    assert.deepEqual(page.logs, []);
});

test("COEX-003: running the script twice leaves one banner", async () => {
    const page = await run("enabled");
    load(page, ["eclass/notice.js"]);
    await page.advance(6000);
    assert.equal(banners(page), 1);
});

test("COEX-003, ECORE-007: the close control is a focusable button that removes the banner", async () => {
    const page = await run("enabled");
    const close = page.document.querySelector("#dfe-notice button");

    assert.equal(close.getAttribute("type") ?? close.type, "button");
    assert.equal(close.getAttribute("aria-label"), "お知らせを閉じる");
    assert.equal(close.textContent, "×");
    // Not taken out of the Tab order. Enter on a native button is a click, which this fake page cannot press.
    assert.equal(close.hasAttribute("tabindex"), false);
    assert.equal(close.disabled, false);
    close.focus();
    assert.equal(page.document.activeElement === close, true);

    close.click();
    assert.equal(banners(page), 0);
    assert.equal(page.document.body.firstElementChild.className, "navbar");
});

test("COEX-004: a stopped e-class page stays as it is, and the features run from the next load", async () => {
    const FEATURE = [...SCRIPTS, "eclass/footer-branding.js"];
    const html = `${HEADER}<div class="ft-footer_message">Powered by WebClass</div>`;
    const page = createPage(html);
    Object.assign(page.storage.items, coexOf("enabled"));
    const settings = { enableDarkMode: true };
    page.storage.items["deffica:eclass:settings"] = settings;
    load(page, FEATURE);
    await page.advance(6000);

    await page.chrome.storage.local.set(coexOf("absent"));
    await page.advance(6000);
    assert.equal(banners(page), 1);
    assert.equal(page.document.querySelector(".dfe-footer-link"), null);

    page.navigate(html);
    load(page, FEATURE);
    await page.advance(6000);
    assert.equal(banners(page), 0);
    assert.ok(page.document.querySelector(".dfe-footer-link"));

    // Enabled again: the next load stops again.
    await page.chrome.storage.local.set(coexOf("enabled"));
    page.navigate(html);
    load(page, FEATURE);
    await page.advance(6000);
    assert.equal(banners(page), 1);
    assert.equal(page.document.querySelector(".dfe-footer-link"), null);
    assert.deepEqual(page.storage.items["deffica:eclass:settings"], settings);
});

// ---- The look of the banner (ECORE-007) ----

const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const noticeCss = withoutComments(read("extension/eclass/notice.css"));
// [selector, { property: value }] of every rule; notice.css has no nested blocks.
const rules = [...noticeCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [
    selector.trim(),
    Object.fromEntries(
        body
            .split(";")
            .filter((line) => line.trim())
            .map((line) => line.split(/:(.*)/s).map((part) => part.trim())),
    ),
]);
const styleOf = (selector) =>
    Object.assign({}, ...rules.filter(([list]) => list.split(/,\s*/).includes(selector)).map(([, style]) => style));

test("ECORE-007: outside variable definitions every colour of the banner is a --dfe- variable", () => {
    const COLOUR_LITERAL =
        /#[0-9a-f]{3,8}\b|\b(?:oklch|oklab|lch|lab|rgba?|hsla?|hwb|color|color-mix)\(|\b(?:white|black|transparent|currentcolor)\b/i;
    let checked = 0;
    for (const [selector, style] of rules) {
        for (const [property, value] of Object.entries(style)) {
            if (property.startsWith("--")) {
                assert.match(property, /^--dfe-/);
                continue;
            }
            assert.doesNotMatch(value, COLOUR_LITERAL, `${selector} ${property}`);
            // Shorthands could reset a colour without naming one; the others could carry any named colour.
            assert.doesNotMatch(
                property,
                /^(?:background|outline|border-(?:top|right|bottom|left)|(?:box|text)-shadow|filter|fill|stroke)$/,
                selector,
            );
            if (property === "background-image") assert.equal(value, "none", selector);
            if (property === "border") assert.equal(value, "none", selector);
            if (/(^|-)color$/.test(property)) {
                assert.match(value, /^var\(--dfe-/, `${selector} ${property}`);
                checked++;
            }
        }
    }
    assert.ok(checked >= 6);
});

test("ECORE-007: the banner uses the values of the table, stays in the page flow and is light only", () => {
    const box = styleOf(".dfe-notice");
    assert.ok(["static", "relative"].includes(box.position));
    assert.equal(box["background-color"], "var(--dfe-color-paper-2)");
    assert.equal(box["border-color"], "var(--dfe-color-rule)");
    assert.equal(box["border-left-color"], "var(--dfe-color-accent)");
    assert.equal(box["border-width"], "1px 1px 1px 4px");
    assert.equal(box["border-radius"], "var(--dfe-radius-panel)");
    assert.equal(box.padding, "var(--dfe-space-sm) var(--dfe-space-md)");
    for (const selector of [".dfe-notice-title", ".dfe-notice-text"]) {
        assert.equal(styleOf(selector).color, "var(--dfe-color-ink)");
        assert.equal(styleOf(selector)["font-size"], "var(--dfe-text-md)");
    }
    assert.equal(styleOf(".dfe-notice-title")["font-weight"], "700");
    assert.equal(styleOf(".dfe-notice-close").color, "var(--dfe-color-muted)");
    assert.equal(styleOf(".dfe-notice-close")["background-color"], "var(--dfe-notice-close-paper)");
    assert.equal(box["--dfe-notice-close-paper"], "transparent");
    const focus = styleOf(".dfe-notice-close:focus-visible");
    assert.deepEqual(
        [focus["outline-width"], focus["outline-color"], focus["outline-style"]],
        ["2px", "var(--dfe-color-focus)", "solid"],
    );
    assert.doesNotMatch(noticeCss, /dfe-dark|prefers-color-scheme|fixed|sticky|absolute/);
});

// The light block of dfe-tokens.css is the first rule.
const token = (name) => {
    const light = withoutComments(read("extension/eclass/dfe-tokens.css")).split("}")[0];
    return light.match(new RegExp(`${name}:\\s*([^;]+);`))[1];
};

// WCAG relative luminance of an oklch() colour, through OKLab and linear sRGB.
function luminance(colour) {
    const [, l, c, h] = colour.match(/^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/).map(Number);
    const L = l / 100;
    const a = c * Math.cos((h * Math.PI) / 180);
    const b = c * Math.sin((h * Math.PI) / 180);
    const long = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const medium = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const short = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const linear = [
        4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
        -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
        -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
    ].map((channel) => Math.min(1, Math.max(0, channel)));
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
const contrast = (one, other) => {
    const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
};

test("ECORE-007: the text of the banner has a contrast of at least 4.5:1", () => {
    // The conversion itself: black on white is 21:1.
    assert.ok(Math.abs(contrast("oklch(0% 0 0)", "oklch(100% 0 0)") - 21) < 0.01);

    assert.equal(token("--dfe-color-ink"), "oklch(32% 0.01 253)");
    assert.equal(token("--dfe-color-paper-2"), "oklch(97% 0.004 253)");
    assert.equal(token("--dfe-color-rule"), "oklch(89.8% 0.004 253)");
    assert.equal(token("--dfe-color-accent"), "oklch(50.5% 0.146 253)");
    assert.equal(token("--dfe-color-muted"), "oklch(51% 0.01 253)");
    assert.equal(token("--dfe-color-focus"), "oklch(50.5% 0.146 253)");
    assert.equal(token("--dfe-text-md"), "13px");
    assert.ok(contrast(token("--dfe-color-ink"), token("--dfe-color-paper-2")) >= 4.5);
});
