// A fake page for the e-class screen tests (not a test file: the test glob skips it).
// It builds on the parser of popup-dom.js, so the markup has the same limits: no comments, no "&",
// double-quoted attribute values only, and "/>" on void elements only (<frame> is closed before parsing).
// createPage() is one page; createFrames() is a tree of same-origin frames that share chrome.storage and
// the clock. Each frame has its own vm context.
// What it does not model: layout (tests set rect, scrollHeight and clientHeight themselves), the CSS
// cascade (getComputedStyle sees only the style and bgcolor attributes), the signal listener option,
// stopImmediatePropagation, moving a node between documents, and the value normalisation a browser applies
// to values written through element.style. Date in the page follows the fake clock that advance() moves.
// Navigating a frame keeps its window object (as a WindowProxy does) and resets what its scripts left there,
// but a promise that was still pending would go on to see the new document.
// fetch, chrome.runtime.sendMessage and showSaveFilePicker never leave the test: each frame records the calls
// in network, runtime and picker, and the test says there what they answer.

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { isDeepStrictEqual } = require("node:util");
const { FakeEvent, parseHtml } = require("./popup-dom");

const EXTENSION = path.join(__dirname, "..", "extension");
const DEFAULT_URL = "https://eclass.doshisha.ac.jp/webclass/";
const COEX_KEY = "deffica:base:coex";
// 2026-04-01 12:00 in Japan, the "now" of the spec's deadline examples.
const DEFAULT_START = Date.parse("2026-04-01T03:00:00Z");
// The internals of the page behind a test's object, for load().
const FRAME = Symbol("eclass-dom frame");
const MEDIA_EVENTS = new Set(["play", "pause", "ended", "volumechange", "loadedmetadata"]);
const VOID_TAGS = new Set(["meta", "link", "img", "input", "br", "frame"]);
const FORM_CONTROLS = new Set(["button", "input", "select", "textarea"]);

// popup-dom exports no classes, so they are taken from a parsed document.
const sample = parseHtml("<html><body>x</body></html>");
const BaseDocument = sample.constructor;
const BaseElement = sample.documentElement.constructor;
const BaseText = sample.querySelector("body").childNodes[0].constructor;
const NodeList = sample.querySelectorAll("body").constructor;

// ---- Selectors -------------------------------------------------------------
// Comma lists of compound selectors (tag, *, .class, #id, [attr], [attr="v"], [attr*="v"], [attr^="v"],
// :not(compound), :has(compound), :scope, :nth-child(number)) joined by the descendant or ">" combinator.
// Anything else throws.

function parseSelector(source) {
    let index = 0;
    const fail = () => {
        throw new SyntaxError(`eclass-dom: unsupported selector ${JSON.stringify(source)}`);
    };
    const space = () => {
        const length = /^\s*/.exec(source.slice(index))[0].length;
        index += length;
        return length > 0;
    };
    const ident = () => {
        const match = /^[^\s.#[\]()>+~,:="'*^$|]+/.exec(source.slice(index));
        if (!match) fail();
        index += match[0].length;
        return match[0];
    };
    const eat = (text) => {
        if (!source.startsWith(text, index)) return false;
        index += text.length;
        return true;
    };

    const attribute = () => {
        const name = ident().toLowerCase();
        const operator = ["*=", "^=", "="].find(eat) || null;
        let value = null;
        if (operator) {
            const quote = source[index];
            if (quote === '"' || quote === "'") {
                const end = source.indexOf(quote, index + 1);
                if (end < 0) fail();
                value = source.slice(index + 1, end);
                index = end + 1;
            } else {
                value = ident();
            }
        }
        if (!eat("]")) fail();
        return { name, operator, value };
    };

    // The argument of :not( and :has(, one compound selector.
    const argument = () => {
        space();
        const result = compound();
        space();
        if (!eat(")")) fail();
        return result;
    };

    // The argument of :nth-child(, a plain number.
    const position = () => {
        const match = /^\s*(\d+)\s*\)/.exec(source.slice(index));
        if (!match) fail();
        index += match[0].length;
        return Number(match[1]);
    };

    const compound = () => {
        const result = { tag: null, ids: [], classes: [], attributes: [], nots: [], has: [], nths: [], scope: false };
        const start = index;
        if (!eat("*")) {
            const tag = /^[A-Za-z][A-Za-z0-9-]*/.exec(source.slice(index));
            if (tag) {
                result.tag = tag[0].toLowerCase();
                index += tag[0].length;
            }
        }
        for (;;) {
            if (eat(".")) result.classes.push(ident());
            else if (eat("#")) result.ids.push(ident());
            else if (eat("[")) result.attributes.push(attribute());
            else if (eat(":scope")) result.scope = true;
            else if (eat(":not(")) result.nots.push(argument());
            else if (eat(":has(")) result.has.push(argument());
            else if (eat(":nth-child(")) result.nths.push(position());
            else break;
        }
        if (index === start) fail();
        return result;
    };

    const complex = () => {
        space();
        const steps = [{ combinator: null, compound: compound() }];
        for (;;) {
            const spaced = space();
            if (index >= source.length || source[index] === ",") return steps;
            let combinator = " ";
            if (eat(">")) {
                combinator = ">";
                space();
            } else if (!spaced) {
                fail();
            }
            steps.push({ combinator, compound: compound() });
        }
    };

    const groups = [complex()];
    while (eat(",")) groups.push(complex());
    if (index < source.length) fail();
    return groups;
}

function matchesCompound(element, compound, scope) {
    if (compound.scope && element !== scope) return false;
    const elements = () => element.parentNode.childNodes.filter((node) => node.nodeType === 1);
    if (!compound.nths.every((number) => elements().indexOf(element) + 1 === number)) return false;
    if (compound.tag && element.localName.toLowerCase() !== compound.tag) return false;
    if (!compound.ids.every((id) => element.id === id)) return false;
    if (!compound.classes.every((name) => element.classList.contains(name))) return false;
    const attributesMatch = compound.attributes.every(({ name, operator, value }) => {
        const actual = element.getAttribute(name);
        if (actual === null) return false;
        if (operator === "=") return actual === value;
        if (operator === "*=") return value !== "" && actual.includes(value);
        if (operator === "^=") return value !== "" && actual.startsWith(value);
        return true;
    });
    return (
        attributesMatch &&
        !compound.nots.some((inner) => matchesCompound(element, inner, scope)) &&
        compound.has.every((inner) => descendants(element).some((child) => matchesCompound(child, inner, scope)))
    );
}

function matchesSteps(element, steps, last, scope) {
    if (!matchesCompound(element, steps[last].compound, scope)) return false;
    if (last === 0) return true;
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (matchesSteps(parent, steps, last - 1, scope)) return true;
        if (steps[last].combinator === ">") return false;
    }
    return false;
}

function matchesGroups(element, groups, scope) {
    return groups.some((steps) => matchesSteps(element, steps, steps.length - 1, scope));
}

function descendants(node) {
    const result = [];
    for (const child of node.childNodes) {
        if (child.nodeType === 1) result.push(child, ...descendants(child));
    }
    return result;
}

function select(root, selector, scope) {
    const groups = parseSelector(selector);
    return descendants(root).filter((element) => matchesGroups(element, groups, scope));
}

// ---- Inline style ----------------------------------------------------------

const cssName = (property) => property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

function readDeclarations(element) {
    const declarations = new Map();
    for (const part of (element.getAttribute("style") || "").split(";")) {
        const colon = part.indexOf(":");
        if (colon < 0) continue;
        declarations.set(part.slice(0, colon).trim().toLowerCase(), part.slice(colon + 1).trim());
    }
    return declarations;
}

function writeDeclaration(element, name, value) {
    const declarations = readDeclarations(element);
    const text = value === null || value === undefined ? "" : String(value);
    // Like browsers, a write that changes nothing leaves the attribute alone.
    if (text === "" ? !declarations.has(name) : declarations.get(name) === text) return;
    if (text === "") declarations.delete(name);
    else declarations.set(name, text);
    element.setAttribute("style", Array.from(declarations, ([key, entry]) => `${key}: ${entry};`).join(" "));
}

function createStyle(element) {
    const methods = {
        getPropertyValue: (name) => readDeclarations(element).get(name) || "",
        setProperty: (name, value) => writeDeclaration(element, name, value),
        removeProperty: (name) => writeDeclaration(element, name, ""),
    };
    return new Proxy(methods, {
        get(target, property) {
            if (property in target) return target[property];
            if (typeof property !== "string") return undefined;
            if (property === "cssText") return element.getAttribute("style") || "";
            return readDeclarations(element).get(cssName(property)) || "";
        },
        set(target, property, value) {
            if (property === "cssText") element.setAttribute("style", value);
            else writeDeclaration(element, cssName(property), value);
            return true;
        },
    });
}

function computedColor(value) {
    const text = value
        .replace(/!important/i, "")
        .trim()
        .toLowerCase();
    if (text === "white") return "rgb(255, 255, 255)";
    if (text === "black") return "rgb(0, 0, 0)";
    if (text === "transparent") return "rgba(0, 0, 0, 0)";
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text);
    if (!hex) return text;
    const digits = hex[1].length === 3 ? hex[1].replace(/./g, "$&$&") : hex[1];
    const channels = [0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16));
    return `rgb(${channels.join(", ")})`;
}

function getComputedStyle(element) {
    const declarations = readDeclarations(element);
    const background =
        declarations.get("background-color") || declarations.get("background") || element.getAttribute("bgcolor");
    const values = {
        "background-color": background ? computedColor(background) : "rgba(0, 0, 0, 0)",
        display: (declarations.get("display") || "").replace(/\s*!important/i, ""),
    };
    return {
        backgroundColor: values["background-color"],
        display: values.display,
        getPropertyValue: (name) => values[name] || "",
    };
}

// ---- Events ----------------------------------------------------------------
// Listeners are kept as Map(type → [{ listener, capture, once }]), one per node and one per window.

function listenerOptions(options) {
    if (options === undefined) return { capture: false, once: false };
    if (typeof options === "boolean") return { capture: options, once: false };
    const known = ["passive", "capture", "once"];
    if (typeof options !== "object" || Object.keys(options).some((key) => !known.includes(key))) {
        throw new TypeError("eclass-dom: only the passive, capture and once listener options are supported");
    }
    return { capture: Boolean(options.capture), once: Boolean(options.once) };
}

function addListener(map, type, listener, options) {
    const { capture, once } = listenerOptions(options);
    if (typeof listener !== "function") throw new TypeError("eclass-dom: a listener must be a function");
    const list = map.get(type) || [];
    if (!list.some((entry) => entry.listener === listener && entry.capture === capture)) {
        list.push({ listener, capture, once });
    }
    map.set(type, list);
}

function removeListener(map, type, listener, options) {
    const { capture } = listenerOptions(options);
    const list = map.get(type) || [];
    const index = list.findIndex((entry) => entry.listener === listener && entry.capture === capture);
    if (index >= 0) list.splice(index, 1);
}

// The listeners of one step of the path. All of them run, even when one stops the propagation.
function invoke({ listeners, self }, event, capture) {
    event.currentTarget = self;
    for (const entry of [...(listeners.get(event.type) || [])]) {
        if (entry.capture !== capture || !(listeners.get(event.type) || []).includes(entry)) continue;
        if (entry.once) removeListener(listeners, event.type, entry.listener, capture);
        entry.listener.call(self, event);
    }
}

// The onclick attribute runs in the context of the element's page; returning false cancels the click.
function runOnclick(element, event) {
    const code = event.type === "click" && element.nodeType === 1 ? element.getAttribute("onclick") : null;
    if (code === null) return;
    event.currentTarget = element;
    const handler = vm.runInContext(`(function (event) {\n${code}\n})`, element.ownerDocument.frame.context);
    if (handler.call(element, event) === false) event.preventDefault();
}

// Capture from the far end of the path to the target, then the target and, for bubbling events, onwards.
function runPath(steps, event) {
    for (let index = steps.length - 1; index >= 0 && !event.propagationStopped; index--) {
        invoke(steps[index], event, true);
    }
    for (let index = 0; index < steps.length && !event.propagationStopped; index++) {
        if (index > 0 && !event.bubbles) break;
        runOnclick(steps[index].self, event);
        invoke(steps[index], event, false);
    }
    event.currentTarget = null;
    return !event.defaultPrevented;
}

// From a node up to its document and, for the page's current document, the window (which gets no "load").
function dispatchFrom(target, event) {
    if (!(event instanceof FakeEvent)) throw new TypeError("eclass-dom: dispatchEvent needs a FakeEvent");
    const steps = [];
    let root = null;
    for (let node = target; node; node = node.parentNode) {
        steps.push({ listeners: node.listeners, self: node });
        root = node;
    }
    if (event.type !== "load" && root instanceof EclassDocument && root === root.frame.document) {
        steps.push({ listeners: root.frame.windowListeners, self: root.frame.global });
    }
    event.target = target;
    return runPath(steps, event);
}

// An event that does not bubble (FakeEvent always starts as bubbling).
function localEvent(type, init) {
    const event = new FakeEvent(type, init);
    event.bubbles = false;
    return event;
}

// ---- Nodes -----------------------------------------------------------------

function detach(node) {
    const parent = node.parentNode;
    if (!parent) return;
    parent.childNodes.splice(parent.childNodes.indexOf(node), 1);
    node.parentNode = null;
    parent.ownerDocument.notify("childList", parent, null, [], [node]);
}

// Strings become text nodes. reference null means "at the end".
function insert(parent, items, reference) {
    const nodes = items.map((item) => (typeof item === "object" ? item : parent.ownerDocument.createTextNode(item)));
    nodes.forEach(detach);
    const index = reference ? parent.childNodes.indexOf(reference) : parent.childNodes.length;
    if (index < 0) throw new Error("eclass-dom: the reference node is not a child of the parent");
    parent.childNodes.splice(index, 0, ...nodes);
    nodes.forEach((node) => {
        node.parentNode = parent;
    });
    if (nodes.length > 0) parent.ownerDocument.notify("childList", parent, null, nodes, []);
}

const siblingsOf = (node) => (node.parentNode ? node.parentNode.childNodes : []);

// The first following sibling that is not moved along with node.
function nextOutside(node, moved) {
    const siblings = siblingsOf(node);
    return siblings.slice(siblings.indexOf(node) + 1).find((sibling) => !moved.includes(sibling)) || null;
}

const escapeText = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function serialize(node) {
    if (node.nodeType !== 1) return escapeText(node.data);
    const attributes = Array.from(
        node.attributes,
        ([name, value]) => ` ${name}="${value.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"`,
    ).join("");
    const open = `<${node.localName}${attributes}>`;
    return VOID_TAGS.has(node.localName) ? open : `${open}${node.innerHTML}</${node.localName}>`;
}

function isSubmitButton(element) {
    const type = (element.getAttribute("type") || "").toLowerCase();
    if (element.localName === "button") return type === "" || type === "submit";
    return element.localName === "input" && (type === "submit" || type === "image");
}

class EclassText extends BaseText {
    get textContent() {
        return this.data;
    }

    set textContent(value) {
        this.data = value === null || value === undefined ? "" : String(value);
    }

    get previousSibling() {
        const siblings = siblingsOf(this);
        return siblings[siblings.indexOf(this) - 1] || null;
    }

    get nextSibling() {
        const siblings = siblingsOf(this);
        return siblings[siblings.indexOf(this) + 1] || null;
    }

    remove() {
        detach(this);
    }
}

class EclassElement extends BaseElement {
    // Runs for created and for parsed elements (which only get their prototype replaced).
    init() {
        this.style = createStyle(this);
        this.rect = { top: 0, right: 0, bottom: 0, left: 0, width: 0, height: 0 };
        this.scrollHeight = 0;
        this.clientHeight = 0;
        this.offsetHeight = 0;
        this.scrollTop = 0;
        this.scrollIntoViewCalls = [];
        return this;
    }

    setAttribute(name, value) {
        super.setAttribute(name, value);
        this.ownerDocument.notify("attributes", this, String(name).toLowerCase());
    }

    removeAttribute(name) {
        if (!this.hasAttribute(name)) return;
        super.removeAttribute(name);
        this.ownerDocument.notify("attributes", this, String(name).toLowerCase());
    }

    get href() {
        const value = this.getAttribute("href");
        if (value === null) return "";
        try {
            return new URL(value, this.ownerDocument.url).href;
        } catch {
            return value;
        }
    }

    set href(value) {
        this.setAttribute("href", value);
    }

    get type() {
        return this.getAttribute("type") || "";
    }

    set type(value) {
        this.setAttribute("type", value);
    }

    get target() {
        return this.getAttribute("target") || "";
    }

    set target(value) {
        this.setAttribute("target", value);
    }

    get rel() {
        return this.getAttribute("rel") || "";
    }

    set rel(value) {
        this.setAttribute("rel", value);
    }

    get download() {
        return this.getAttribute("download") || "";
    }

    set download(value) {
        this.setAttribute("download", value);
    }

    get disabled() {
        return this.hasAttribute("disabled");
    }

    set disabled(value) {
        if (value) this.setAttribute("disabled", "");
        else this.removeAttribute("disabled");
    }

    // Like browsers, a button without a formaction attribute reports the page's own URL.
    get formAction() {
        if (this.localName !== "button" && this.localName !== "input") return undefined;
        const value = this.getAttribute("formaction");
        return value ? new URL(value, this.ownerDocument.url).href : this.ownerDocument.url;
    }

    set formAction(value) {
        this.setAttribute("formaction", value);
    }

    get textContent() {
        return super.textContent;
    }

    set textContent(value) {
        const text = value === null || value === undefined ? "" : String(value);
        this.replaceChildren(...(text ? [text] : []));
    }

    get innerHTML() {
        return this.childNodes.map(serialize).join("");
    }

    set innerHTML(value) {
        throw new Error("eclass-dom: writing innerHTML is not supported");
    }

    get isConnected() {
        for (let node = this; node; node = node.parentNode) {
            if (node === this.ownerDocument) return true;
        }
        return false;
    }

    contains(node) {
        for (let current = node; current; current = current.parentNode) {
            if (current === this) return true;
        }
        return false;
    }

    get firstChild() {
        return this.childNodes[0] || null;
    }

    get firstElementChild() {
        return this.childNodes.find((node) => node.nodeType === 1) || null;
    }

    get previousSibling() {
        const siblings = siblingsOf(this);
        return siblings[siblings.indexOf(this) - 1] || null;
    }

    get nextSibling() {
        const siblings = siblingsOf(this);
        return siblings[siblings.indexOf(this) + 1] || null;
    }

    get nextElementSibling() {
        const siblings = siblingsOf(this);
        return siblings.slice(siblings.indexOf(this) + 1).find((node) => node.nodeType === 1) || null;
    }

    get previousElementSibling() {
        const siblings = siblingsOf(this);
        return (
            siblings
                .slice(0, siblings.indexOf(this))
                .reverse()
                .find((node) => node.nodeType === 1) || null
        );
    }

    append(...items) {
        insert(this, items, null);
    }

    appendChild(node) {
        insert(this, [node], null);
        return node;
    }

    insertBefore(node, reference) {
        if (reference === node) return node;
        insert(this, [node], reference);
        return node;
    }

    insertAdjacentElement(position, element) {
        const where = String(position).toLowerCase();
        if (where === "afterbegin") insert(this, [element], this.childNodes[0] || null);
        else if (where === "beforeend") insert(this, [element], null);
        else if (where !== "beforebegin" && where !== "afterend") {
            throw new SyntaxError(`eclass-dom: unsupported position ${JSON.stringify(position)}`);
        } else if (!this.parentNode) return null;
        else insert(this.parentNode, [element], where === "beforebegin" ? this : nextOutside(this, [element]));
        return element;
    }

    removeChild(node) {
        if (node.parentNode !== this) throw new Error("eclass-dom: removeChild of a node that is not a child");
        detach(node);
        return node;
    }

    replaceChildren(...items) {
        [...this.childNodes].forEach(detach);
        insert(this, items, null);
    }

    after(...items) {
        if (this.parentNode) insert(this.parentNode, items, nextOutside(this, items));
    }

    before(...items) {
        if (this.parentNode) insert(this.parentNode, items, this);
    }

    replaceWith(...items) {
        const parent = this.parentNode;
        if (!parent) return;
        const reference = nextOutside(this, items);
        detach(this);
        insert(parent, items, reference);
    }

    remove() {
        detach(this);
    }

    addEventListener(type, listener, options) {
        addListener(this.listeners, type, listener, options);
    }

    removeEventListener(type, listener, options) {
        removeListener(this.listeners, type, listener, options);
    }

    dispatchEvent(event) {
        return dispatchFrom(this, event);
    }

    // A disabled form control ignores the click. Otherwise the click runs, then unless it was cancelled:
    // a checkbox flips (after the listeners, unlike a browser), a link is recorded, a submit button submits.
    click() {
        if (FORM_CONTROLS.has(this.localName) && this.disabled) return;
        const event = new FakeEvent("click");
        this.dispatchEvent(event);
        if (event.defaultPrevented) return;
        if (this.localName === "input" && this.type.toLowerCase() === "checkbox") {
            this.checked = !this.checked;
            this.dispatchEvent(new FakeEvent("change"));
            return;
        }
        const link = this.closest("a[href]");
        if (link) {
            this.ownerDocument.frame.linkClicks.push({
                href: link.href,
                download: link.getAttribute("download"),
                target: link.target,
                connected: link.isConnected,
            });
            return;
        }
        const form = isSubmitButton(this) && this.closest("form");
        if (form) form.requestSubmit(this);
    }

    // Records { form, submitter } in the page's submissions unless a submit listener cancels.
    requestSubmit(submitter) {
        if (this.localName !== "form") throw new TypeError("eclass-dom: requestSubmit is only for forms");
        if (submitter && (!isSubmitButton(submitter) || submitter.closest("form") !== this)) {
            throw new TypeError("eclass-dom: the submitter is not a submit button of this form");
        }
        const event = new FakeEvent("submit", { submitter: submitter || null });
        if (this.dispatchEvent(event)) {
            this.ownerDocument.frame.submissions.push({ form: this, submitter: submitter || null });
        }
    }

    // Empty for an element that is not rendered: detached, or itself or an ancestor hidden or display: none.
    getClientRects() {
        if (!this.isConnected) return [];
        for (let element = this; element; element = element.parentElement) {
            if (element.hidden || getComputedStyle(element).display === "none") return [];
        }
        return [this.getBoundingClientRect()];
    }

    focus() {
        if (this.localName !== "textarea" && this.localName !== "select") return super.focus();
        for (let element = this; element; element = element.parentElement) {
            if (element.hidden) return undefined;
        }
        this.ownerDocument.activeElement = this;
        return undefined;
    }

    // Remembers the control whose text execCommand("copy") would take.
    select() {
        if (this.localName !== "textarea" && this.localName !== "input") {
            throw new TypeError("eclass-dom: select() is only for text controls");
        }
        this.ownerDocument.selectedControl = this;
    }

    matches(selector) {
        return matchesGroups(this, parseSelector(selector), this);
    }

    closest(selector) {
        const groups = parseSelector(selector);
        for (let element = this; element; element = element.parentElement) {
            if (matchesGroups(element, groups, this)) return element;
        }
        return null;
    }

    querySelector(selector) {
        return select(this, selector, this)[0] || null;
    }

    querySelectorAll(selector) {
        return new NodeList(select(this, selector, this));
    }

    scrollIntoView(options) {
        this.scrollIntoViewCalls.push(options);
    }

    getBoundingClientRect() {
        return { ...this.rect };
    }
}

// The media classes of one page, so that instanceof works with the page's own globals only.
function createMediaClasses() {
    class HTMLMediaElement extends EclassElement {
        init() {
            super.init();
            this.readyState = 0;
            this.paused = true;
            this.mutedState = this.hasAttribute("muted");
            // One { muted } entry per play() call.
            this.playCalls = [];
            this.playErrors = [];
            return this;
        }

        get muted() {
            return this.mutedState;
        }

        set muted(value) {
            if (Boolean(value) === this.mutedState) return;
            this.mutedState = Boolean(value);
            this.emitLater("volumechange");
        }

        emitLater(type) {
            queueMicrotask(() => this.dispatchEvent(new FakeEvent(type)));
        }

        // The next play() rejects with an error of this name (several calls queue up).
        failPlayOnce(name) {
            this.playErrors.push(name);
        }

        play() {
            this.playCalls.push({ muted: this.muted });
            const name = this.playErrors.shift();
            if (name) return Promise.reject(Object.assign(new Error(`eclass-dom: play() failed (${name})`), { name }));
            if (this.paused) {
                this.paused = false;
                this.emitLater("play");
            }
            return Promise.resolve();
        }

        pause() {
            if (!this.paused) this.emitLater("pause");
            this.paused = true;
        }

        // Media events do not bubble, whoever dispatches them.
        dispatchEvent(event) {
            if (MEDIA_EVENTS.has(event.type)) event.bubbles = false;
            if (event.type === "ended") this.paused = true;
            return super.dispatchEvent(event);
        }
    }
    Object.assign(HTMLMediaElement, {
        HAVE_NOTHING: 0,
        HAVE_METADATA: 1,
        HAVE_CURRENT_DATA: 2,
        HAVE_FUTURE_DATA: 3,
        HAVE_ENOUGH_DATA: 4,
    });
    class HTMLVideoElement extends HTMLMediaElement {}
    return { HTMLMediaElement, HTMLVideoElement };
}

class EclassDocument extends BaseDocument {
    notify(type, target, attributeName = null, added = [], removed = []) {
        this.observers.forEach((observer) => observer.collect(type, target, attributeName, added, removed));
    }

    addEventListener(type, listener, options) {
        addListener(this.listeners, type, listener, options);
    }

    removeEventListener(type, listener, options) {
        removeListener(this.listeners, type, listener, options);
    }

    dispatchEvent(event) {
        return dispatchFrom(this, event);
    }

    // Records the command and the text of the selected control; the test sets the result.
    execCommand(command) {
        const control = this.selectedControl;
        const { commands } = this.frame;
        commands.calls.push({ command, text: control && control.isConnected ? control.value : null });
        return commands.result;
    }

    contains(node) {
        for (let current = node; current; current = current.parentNode) {
            if (current === this) return true;
        }
        return false;
    }

    createElement(tagName) {
        const name = String(tagName).toLowerCase();
        const Element = name === "video" ? this.frame.media.HTMLVideoElement : EclassElement;
        return new Element(this, name, []).init();
    }

    createElementNS(namespace, tagName) {
        const element = new EclassElement(this, String(tagName), []).init();
        element.namespaceURI = namespace;
        return element;
    }

    createTextNode(data) {
        return new EclassText(String(data));
    }

    get head() {
        return this.documentElement.childNodes.find((node) => node.localName === "head") || null;
    }

    get body() {
        const names = ["body", "frameset"];
        return this.documentElement.childNodes.find((node) => names.includes(node.localName)) || null;
    }

    querySelector(selector) {
        return select(this, selector, this.documentElement)[0] || null;
    }

    querySelectorAll(selector) {
        return new NodeList(select(this, selector, this.documentElement));
    }
}

// popup-dom does not know that <frame> is a void element, so each one is given an end tag.
const closeFrames = (html) => html.replace(/<frame(?=[\s/>])([^<>]*?)\s*\/?>(?!<\/frame>)/gi, "<frame$1></frame>");

// A whole document, or the content of <body>.
function createDocument(html, url, frame) {
    const whole = /^\s*<(!doctype|html[\s>])/i.test(html);
    const document = parseHtml(closeFrames(whole ? html : `<html><head></head><body>${html}</body></html>`));
    Object.setPrototypeOf(document, EclassDocument.prototype);
    document.frame = frame;
    document.url = url;
    document.readyState = "complete";
    document.observers = new Set();
    const upgrade = (node) => {
        if (node.nodeType !== 1) {
            Object.setPrototypeOf(node, EclassText.prototype);
            return;
        }
        const Element = node.localName === "video" ? frame.media.HTMLVideoElement : EclassElement;
        Object.setPrototypeOf(node, Element.prototype);
        node.init();
        node.childNodes.forEach(upgrade);
    };
    upgrade(document.documentElement);
    return document;
}

// An observer may watch the document of another frame; it is registered with the document it watches.
function createMutationObserver(frame) {
    return class MutationObserver {
        constructor(callback) {
            this.callback = callback;
            this.targets = new Map();
            this.documents = new Set();
            this.records = [];
        }

        observe(target, options) {
            const document = target instanceof EclassDocument ? target : target?.ownerDocument;
            if (!document) throw new TypeError("eclass-dom: observe needs an element or a document");
            this.targets.set(target, options);
            this.documents.add(document);
            document.observers.add(this);
            frame.observers.add(this);
        }

        disconnect() {
            this.targets.clear();
            this.records = [];
            this.documents.forEach((document) => document.observers.delete(this));
            this.documents.clear();
            frame.observers.delete(this);
        }

        collect(type, target, attributeName, added, removed) {
            const wanted = Array.from(this.targets).some(([root, options]) => {
                if (root !== target && !(options.subtree && root.contains(target))) return false;
                if (type === "childList") return Boolean(options.childList);
                const filtered = options.attributeFilter && !options.attributeFilter.includes(attributeName);
                return Boolean(options.attributes || options.attributeFilter) && !filtered;
            });
            if (!wanted) return;
            if (this.records.length === 0) queueMicrotask(() => this.deliver());
            this.records.push({
                type,
                target,
                attributeName,
                addedNodes: new NodeList(added),
                removedNodes: new NodeList(removed),
            });
        }

        deliver() {
            const records = this.records;
            this.records = [];
            if (records.length > 0) this.callback(records, this);
        }
    };
}

// ---- Page ------------------------------------------------------------------

// Values from the vm context have another Object.prototype; copies compare with assert.deepEqual.
const plain = (value) => (value === undefined ? undefined : structuredClone(value));

const originOf = (url) => new URL(url).origin;

function createClock() {
    const timers = new Map();
    let nextId = 1;
    const clock = {
        now: 0,
        timers,
        add(callback, delay, args, repeat, owner) {
            const id = nextId++;
            const wait = Math.max(repeat ? 1 : 0, Number(delay) || 0);
            timers.set(id, { at: clock.now + wait, every: repeat ? wait : 0, callback, args, owner });
            return id;
        },
        next(end) {
            let found = null;
            timers.forEach((timer, id) => {
                if (timer.at <= end && (!found || timer.at < found.timer.at)) found = { id, timer };
            });
            return found;
        },
        run({ id, timer }) {
            clock.now = timer.at;
            if (timer.every) timer.at += timer.every;
            else timers.delete(id);
            timer.callback(...timer.args);
        },
    };
    return clock;
}

function createChrome(tree, changeListeners, messages) {
    const { storage } = tree;
    const remove = (list, item) => {
        const index = list.indexOf(item);
        if (index >= 0) list.splice(index, 1);
    };
    // Like Chrome, a write that leaves every value as it was reports nothing. Every frame hears the others.
    const emit = (changes) => {
        if (Object.keys(changes).length === 0) return;
        queueMicrotask(() =>
            tree.frames.flatMap((frame) => frame.changeListeners).forEach((listener) => listener(changes, "local")),
        );
    };
    const pick = (keys) => {
        let wanted;
        if (keys === null || keys === undefined) wanted = Object.keys(storage.items);
        else if (typeof keys === "string") wanted = [keys];
        else if (Array.isArray(keys)) wanted = keys;
        else wanted = Object.keys(keys);
        const defaults = keys && typeof keys === "object" && !Array.isArray(keys) ? keys : {};
        const result = {};
        wanted.forEach((key) => {
            if (Object.prototype.hasOwnProperty.call(storage.items, key)) result[key] = plain(storage.items[key]);
            else if (Object.prototype.hasOwnProperty.call(defaults, key)) result[key] = plain(defaults[key]);
        });
        return result;
    };
    const version = JSON.parse(fs.readFileSync(path.join(EXTENSION, "manifest.json"), "utf8")).version;

    return {
        runtime: {
            getManifest: () => ({ version }),
            onMessage: {
                addListener: (listener) => messages.listeners.push(listener),
                removeListener: (listener) => remove(messages.listeners, listener),
            },
        },
        storage: {
            local: {
                async get(keys) {
                    storage.gets.push(plain(keys));
                    return pick(keys);
                },
                async set(items) {
                    const copy = plain(items);
                    storage.sets.push(copy);
                    const changes = {};
                    Object.entries(copy).forEach(([key, value]) => {
                        const existed = Object.prototype.hasOwnProperty.call(storage.items, key);
                        if (!existed || !isDeepStrictEqual(plain(storage.items[key]), value)) {
                            changes[key] = { newValue: plain(value) };
                            if (existed) changes[key].oldValue = plain(storage.items[key]);
                        }
                        storage.items[key] = value;
                    });
                    emit(changes);
                },
                async remove(keys) {
                    const list = [].concat(plain(keys));
                    storage.removes.push(...list);
                    const changes = {};
                    list.forEach((key) => {
                        if (!Object.prototype.hasOwnProperty.call(storage.items, key)) return;
                        changes[key] = { oldValue: plain(storage.items[key]) };
                        delete storage.items[key];
                    });
                    emit(changes);
                },
            },
            onChanged: {
                listeners: changeListeners,
                addListener: (listener) => changeListeners.push(listener),
                removeListener: (listener) => remove(changeListeners, listener),
            },
        },
    };
}

// Settles as the promise of start() does, unless the signal (which may be absent) aborts first or already has.
function unlessAborted(signal, start) {
    return new Promise((resolve, reject) => {
        const abort = () => reject(signal.reason);
        if (signal?.aborted) {
            abort();
            return;
        }
        signal?.addEventListener("abort", abort, { once: true });
        start().then(resolve, reject);
    });
}

// window.fetch: records each call and answers with what network.respond(url, options) returns or resolves with,
// { status = 200, body = "" }. A body that is neither a string nor a byte array is sent as JSON, and a promise
// is a body that arrives when it resolves. A respond that throws is a network error. Aborting the signal ends a
// request that has no answer yet, and every read of a body that has not finished or starts later.
function createFetch(frame, PageBlob) {
    const encode = (body) => {
        const binary = ArrayBuffer.isView(body);
        const content = binary || typeof body === "string" ? body : JSON.stringify(body);
        const bytes = binary ? Buffer.from(body.buffer, body.byteOffset, body.byteLength) : Buffer.from(content);
        return { content, bytes };
    };
    const toResponse = ({ status = 200, body = "" }, signal) => {
        const read = (convert) => () =>
            unlessAborted(signal, () => Promise.resolve(body).then((value) => convert(encode(value))));
        return {
            ok: status >= 200 && status < 300,
            status,
            text: read(({ bytes }) => bytes.toString("utf8")),
            json: read(({ bytes }) => frame.realm.parse(bytes.toString("utf8"))),
            arrayBuffer: read(({ bytes }) => new Uint8Array(bytes).buffer),
            blob: read(({ content }) => new PageBlob([content])),
        };
    };
    return (input, options = {}) => {
        const call = { url: String(input), options: { ...options } };
        frame.network.calls.push(call);
        const { signal } = options;
        return unlessAborted(signal, async () => {
            // The answer is asked for in a later job, so that a test sees the call first.
            await null;
            const { respond } = frame.network;
            if (!respond) throw new Error(`eclass-dom: no response is set for fetch(${call.url})`);
            return toResponse(await respond(call.url, call.options), signal);
        });
    };
}

// chrome.runtime.sendMessage: records a copy of each message. The callback runs later, as a task, with what
// runtime.respond(message) returns or resolves with. While runtime.lastError is a string, or when no respond is
// set (nothing receives the message), the callback gets nothing and sees chrome.runtime.lastError.message.
function createSendMessage(frame) {
    return (message, callback) => {
        const { generation } = frame;
        const { respond } = frame.runtime;
        const lastError =
            frame.runtime.lastError ||
            (respond ? null : "Could not establish connection. Receiving end does not exist.");
        frame.runtime.sent.push(plain(message));
        const answer = lastError ? undefined : respond(plain(message));
        Promise.resolve(answer).then((value) => {
            const run = () => {
                if (!callback) return;
                if (lastError) frame.chrome.runtime.lastError = { message: lastError };
                try {
                    callback(value === undefined ? undefined : frame.realm.copy(plain(value)));
                } finally {
                    delete frame.chrome.runtime.lastError;
                }
            };
            frame.tree.tasks.push({ frame, generation, run });
        });
    };
}

// window.showSaveFilePicker: records the options at once, and rejects with an error named picker.failure.
function createSaveFilePicker(frame) {
    return async (options) => {
        frame.picker.calls.push(plain(options));
        const name = frame.picker.failure;
        if (name) throw Object.assign(new Error(`eclass-dom: showSaveFilePicker failed (${name})`), { name });
        return {
            createWritable: async () => ({
                async write(data) {
                    frame.picker.writes.push(data);
                },
                async close() {
                    frame.picker.closed += 1;
                },
            }),
        };
    };
}

// The localStorage of the page itself; every access is recorded.
function createPageStorage() {
    const items = {};
    const calls = [];
    return {
        items,
        calls,
        api: {
            getItem(key) {
                calls.push(["getItem", key]);
                return Object.prototype.hasOwnProperty.call(items, key) ? items[key] : null;
            },
            setItem(key, value) {
                calls.push(["setItem", key]);
                items[key] = String(value);
            },
            removeItem(key) {
                calls.push(["removeItem", key]);
                delete items[key];
            },
        },
    };
}

// What one tree of frames shares: the clock, chrome.storage, the page's localStorage and the task queue.
function createTree({ start = DEFAULT_START, items = {}, innerHeight = 800, innerWidth = 1280 } = {}) {
    const tree = {
        start,
        innerHeight,
        innerWidth,
        clock: createClock(),
        storage: {
            items: { [COEX_KEY]: { betterDuet: "absent", betterEclass: "absent" }, ...items },
            gets: [],
            sets: [],
            removes: [],
        },
        pageStorage: createPageStorage(),
        // The live frames; the first one is the top.
        frames: [],
        // postMessage deliveries and frame load events, run one by one by flush().
        tasks: [],
        // Every postMessage call of a page script, also those that never arrive.
        posts: [],
        animations: new Map(),
        nextAnimation: 1,
        nextUuid: 1,
    };

    const drain = async () => {
        for (let round = 0; round < 3; round++) await new Promise((resolve) => setImmediate(resolve));
    };

    // Runs pending promise jobs, tasks and animation frames until none are left. Timers do not move.
    tree.flush = async () => {
        for (let round = 0; round < 1000; round++) {
            await drain();
            if (tree.tasks.length > 0) {
                const { frame, generation, run } = tree.tasks.shift();
                // A task for a document that has gone away is dropped.
                if (tree.frames.includes(frame) && frame.generation === generation) run();
                continue;
            }
            if (tree.animations.size === 0) return;
            const due = [...tree.animations.values()];
            tree.animations.clear();
            due.forEach(({ callback }) => callback(tree.clock.now));
        }
        throw new Error("eclass-dom: tasks or animation frames keep being requested");
    };

    // Moves the fake clock, running every timer that becomes due, earliest first.
    tree.advance = async (ms) => {
        const end = tree.clock.now + ms;
        for (;;) {
            await tree.flush();
            const timer = tree.clock.next(end);
            if (!timer) break;
            tree.clock.run(timer);
        }
        tree.clock.now = end;
    };

    return tree;
}

const queueTask = (tree, frame, run) => tree.tasks.push({ frame, generation: frame.generation, run });

// The frame whose script created an object; this is how postMessage learns who is calling it.
function creatorOf(tree, value) {
    if (value === null || typeof value !== "object") return null;
    const prototype = Object.getPrototypeOf(value);
    return (
        tree.frames.find(
            (frame) => prototype === frame.realm.objectPrototype || prototype === frame.realm.arrayPrototype,
        ) || null
    );
}

function dispatchMessage(frame, data, origin, source) {
    const event = localEvent("message", { data: frame.realm.copy(structuredClone(data)), origin, source });
    frame.windowTarget(event);
}

function post(tree, receiver, data, targetOrigin) {
    const sender = creatorOf(tree, data);
    if (!sender) {
        throw new Error(
            "eclass-dom: postMessage cannot tell the sender; post an object literal from a page script, or use deliver()",
        );
    }
    if (typeof targetOrigin !== "string") throw new TypeError("eclass-dom: postMessage needs a target origin");
    const origin = originOf(sender.location.href);
    let wanted = null;
    if (targetOrigin === "/") wanted = origin;
    else if (targetOrigin !== "*") wanted = originOf(targetOrigin);
    // Copied now, so that later changes by the sender are not seen.
    const copy = structuredClone(data);
    const sent = { from: sender.name, to: receiver.name, data: copy, targetOrigin, delivered: false };
    tree.posts.push(sent);
    queueTask(tree, receiver, () => {
        if (wanted !== null && wanted !== originOf(receiver.location.href)) return;
        sent.delivered = true;
        dispatchMessage(receiver, copy, origin, sender.global);
    });
}

// window.location: reading parts of href, and recording what is assigned to it.
function createLocation(url) {
    let href = url;
    const location = {
        reloads: 0,
        reload() {
            location.reloads += 1;
        },
        assignments: [],
        // A new document: not an assignment by the page.
        show(next) {
            href = next;
        },
    };
    Object.defineProperty(location, "href", {
        enumerable: true,
        get: () => href,
        set(value) {
            location.assignments.push(String(value));
            href = new URL(value, href).href;
        },
    });
    for (const part of ["origin", "pathname", "search"]) {
        Object.defineProperty(location, part, { enumerable: true, get: () => new URL(href)[part] });
    }
    return location;
}

function createFrameList(frame) {
    return new Proxy(
        {},
        {
            get(target, property) {
                if (property === "length") return frame.children.length;
                if (typeof property !== "string") return undefined;
                if (/^\d+$/.test(property)) return frame.children[Number(property)]?.global;
                return frame.children.find((child) => child.name === property)?.global;
            },
        },
    );
}

function createFrame(tree, { url, html, name = "" }, parent) {
    const frame = {
        tree,
        parent,
        name,
        children: [],
        element: null,
        generation: 0,
        media: createMediaClasses(),
        observers: new Set(),
        // Scripts with top-level const, let or class that have run here: filename → generation.
        declaring: new Map(),
        windowListeners: new Map(),
        changeListeners: [],
        logs: [],
        opened: [],
        clipboard: { writes: [], failure: null },
        commands: { calls: [], result: true },
        objectUrls: { created: [], revoked: [] },
        linkClicks: [],
        submissions: [],
        network: { calls: [], respond: null },
        runtime: { sent: [], respond: null, lastError: null },
        picker: { calls: [], failure: null, writes: [], closed: 0 },
        location: createLocation(url),
    };
    const messages = {
        listeners: [],
        // Delivers a message as chrome.tabs.sendMessage would; returns what each listener returned and answered.
        send(message) {
            const responses = [];
            const returned = messages.listeners.map((listener) =>
                listener(structuredClone(message), {}, (response) => responses.push(response)),
            );
            return { returned, responses };
        },
    };
    frame.messages = messages;
    frame.chrome = createChrome(tree, frame.changeListeners, messages);
    frame.chrome.runtime.sendMessage = createSendMessage(frame);
    const record =
        (level) =>
        (...args) =>
            frame.logs.push([level, ...args]);

    class PageURL extends URL {
        static createObjectURL(blob) {
            const objectUrl = `blob:${originOf(frame.location.href)}/${frame.objectUrls.created.length + 1}`;
            frame.objectUrls.created.push({ url: objectUrl, blob });
            return objectUrl;
        }

        static revokeObjectURL(objectUrl) {
            frame.objectUrls.revoked.push(objectUrl);
        }
    }

    // content holds the text, which Blob itself only gives back through a promise.
    class PageBlob extends Blob {
        constructor(parts = [], options) {
            super(parts, options);
            this.content = parts.map(String).join("");
        }
    }

    frame.windowTarget = (event) => {
        if (event instanceof FakeEvent) event.target = frame.global;
        return runPath([{ listeners: frame.windowListeners, self: frame.global }], event);
    };

    const window = {
        chrome: frame.chrome,
        location: frame.location,
        name,
        innerHeight: tree.innerHeight,
        innerWidth: tree.innerWidth,
        scrollY: 0,
        localStorage: tree.pageStorage.api,
        URL: PageURL,
        URLSearchParams,
        Blob: PageBlob,
        AbortController,
        fetch: createFetch(frame, PageBlob),
        showSaveFilePicker: createSaveFilePicker(frame),
        Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
        HTMLMediaElement: frame.media.HTMLMediaElement,
        HTMLVideoElement: frame.media.HTMLVideoElement,
        crypto: {
            randomUUID: () => `00000000-0000-4000-8000-${String(tree.nextUuid++).padStart(12, "0")}`,
        },
        navigator: {
            clipboard: {
                async writeText(text) {
                    frame.clipboard.writes.push(text);
                    const name = frame.clipboard.failure;
                    if (name) throw Object.assign(new Error(`eclass-dom: writeText failed (${name})`), { name });
                },
            },
        },
        open(...args) {
            frame.opened.push(args);
            return null;
        },
        postMessage: (data, targetOrigin) => post(tree, frame, data, targetOrigin),
        console: {
            log: record("log"),
            info: record("info"),
            debug: record("debug"),
            warn: record("warn"),
            error: record("error"),
        },
        performance: { now: () => tree.clock.now },
        getComputedStyle,
        MutationObserver: createMutationObserver(frame),
        setTimeout: (callback, delay, ...args) => tree.clock.add(callback, delay, args, false, frame),
        clearTimeout: (id) => tree.clock.timers.delete(id),
        setInterval: (callback, delay, ...args) => tree.clock.add(callback, delay, args, true, frame),
        clearInterval: (id) => tree.clock.timers.delete(id),
        requestAnimationFrame(callback) {
            const id = tree.nextAnimation++;
            tree.animations.set(id, { callback, owner: frame });
            return id;
        },
        cancelAnimationFrame: (id) => tree.animations.delete(id),
        addEventListener: (type, listener, options) => addListener(frame.windowListeners, type, listener, options),
        removeEventListener: (type, listener, options) =>
            removeListener(frame.windowListeners, type, listener, options),
        dispatchEvent: (event) => frame.windowTarget(event),
    };
    frame.context = window;
    vm.createContext(window);
    vm.runInContext("var window = globalThis;", window);
    // What scripts see as window, parent, top, a member of frames and event.source.
    frame.global = vm.runInContext("globalThis", window);
    frame.realm = vm.runInContext(
        `(() => {
            const copy = (value) => {
                if (value === null || typeof value !== "object") return value;
                if (Array.isArray(value)) return Array.from(value, copy);
                if (Object.prototype.toString.call(value) !== "[object Object]") {
                    throw new TypeError("eclass-dom: only plain objects and arrays can be posted");
                }
                return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, copy(entry)]));
            };
            // Only a delete from inside removes a global that a script added.
            const forget = (keys) => keys.forEach((key) => {
                if (!delete globalThis[key]) throw new Error("eclass-dom: cannot reset the declared global " + key);
            });
            const parse = (text) => JSON.parse(text);
            return { objectPrototype: Object.prototype, arrayPrototype: Array.prototype, copy, forget, parse };
        })()`,
        window,
    );
    // The context has its own Date; this one reads the fake clock.
    vm.runInContext(
        `(readNow) => {
            const RealDate = Date;
            globalThis.Date = class Date extends RealDate {
                constructor(...args) {
                    super(...(args.length > 0 ? args : [readNow()]));
                }
                static now() {
                    return readNow();
                }
            };
        }`,
        window,
    )(() => tree.start + tree.clock.now);

    Object.assign(window, {
        parent: parent ? parent.global : frame.global,
        top: tree.frames.length > 0 ? tree.frames[0].global : frame.global,
        frames: createFrameList(frame),
        frameElement: null,
        document: null,
    });
    frame.baseline = new Set(Object.keys(window));
    frame.document = createDocument(html, url, frame);
    window.document = frame.document;
    tree.frames.push(frame);
    return frame;
}

// Gives the child an element in the parent document: the parent's own <frame> or <iframe> of that name, or a
// new <iframe> at the end of the body.
function attachChild(parent, spec) {
    const url = new URL(spec.url ?? "", parent.location.href).href;
    const name = spec.name ?? "";
    const { document } = parent;
    let element = name ? document.querySelector(`frame[name="${name}"], iframe[name="${name}"]`) : null;
    if (!element) {
        element = document.createElement("iframe");
        if (name) element.setAttribute("name", name);
        (document.body || document.documentElement).append(element);
    }
    const child = createFrame(parent.tree, { ...spec, url }, parent);
    child.element = element;
    child.context.frameElement = element;
    parent.children.push(child);
    (spec.frames || []).forEach((inner) => attachChild(child, inner));
    return child;
}

// Removes what the scripts of a frame's document left running.
function unload(frame) {
    const { tree } = frame;
    frame.generation += 1;
    frame.windowListeners.clear();
    frame.messages.listeners.length = 0;
    frame.changeListeners.length = 0;
    [...frame.observers].forEach((observer) => observer.disconnect());
    tree.clock.timers.forEach((timer, id) => {
        if (timer.owner === frame) tree.clock.timers.delete(id);
    });
    tree.animations.forEach((animation, id) => {
        if (animation.owner === frame) tree.animations.delete(id);
    });
}

function dispose(frame) {
    frame.children.forEach(dispose);
    frame.children = [];
    unload(frame);
    frame.tree.frames.splice(frame.tree.frames.indexOf(frame), 1);
}

// Replaces a frame's document. Child frames go away; globals added since the page was made are deleted.
function navigate(frame, html, { url = frame.location.href, frames = [] } = {}) {
    frame.children.forEach(dispose);
    frame.children = [];
    unload(frame);
    frame.realm.forget(Object.keys(frame.context).filter((key) => !frame.baseline.has(key)));
    const next = new URL(url, frame.location.href).href;
    frame.location.show(next);
    frame.document = createDocument(html, next, frame);
    frame.context.document = frame.document;
    frames.forEach((spec) => attachChild(frame, spec));
    // Asynchronous, so that scripts loaded right after navigate() run before it, as at document_end.
    const { element } = frame;
    if (element) queueTask(frame.tree, frame, () => element.dispatchEvent(localEvent("load")));
}

// The object tests use for one frame.
function createHandle(frame, window) {
    const { tree } = frame;
    return {
        [FRAME]: frame,
        window,
        get document() {
            return frame.document;
        },
        chrome: frame.chrome,
        storage: tree.storage,
        messages: frame.messages,
        posts: tree.posts,
        logs: frame.logs,
        pageStorage: tree.pageStorage,
        windowListeners: frame.windowListeners,
        opened: frame.opened,
        clipboard: frame.clipboard,
        commands: frame.commands,
        objectUrls: frame.objectUrls,
        linkClicks: frame.linkClicks,
        submissions: frame.submissions,
        network: frame.network,
        runtime: frame.runtime,
        picker: frame.picker,
        navigate: (html, options) => navigate(frame, html, options),
        // A message event with any origin and source, for forged messages; it runs at once.
        deliver({ data, origin, source = null }) {
            const from = tree.frames.find((other) => other.context === source);
            dispatchMessage(frame, data, origin, from ? from.global : source);
        },
        flush: tree.flush,
        advance: tree.advance,
    };
}

/**
 * @param {string} html - a whole document, or the content of <body>
 * @param {{url?: string, innerHeight?: number, innerWidth?: number, start?: number}} [options]
 *   start: the time, in ms since the epoch, that Date shows in the page before any advance()
 */
function createPage(html, { url = DEFAULT_URL, innerHeight, innerWidth, start } = {}) {
    const tree = createTree({ start, innerHeight, innerWidth });
    const frame = createFrame(tree, { url, html }, null);
    return createHandle(frame, frame.context);
}

/**
 * A tree of same-origin frames. A child's url is resolved against its parent's and defaults to it.
 * @typedef {{url?: string, html: string, name?: string, frames?: FrameSpec[]}} FrameSpec
 * @param {FrameSpec} spec - the top page
 * @param {{storage?: object, start?: number}} [options] storage: items already in chrome.storage.local
 */
function createFrames(spec, { storage, start } = {}) {
    const tree = createTree({ start, items: storage });
    const root = createFrame(tree, { ...spec, url: spec.url ?? DEFAULT_URL }, null);
    (spec.frames || []).forEach((child) => attachChild(root, child));
    const handles = new Map();
    const handle = (frame) => {
        if (!handles.has(frame)) handles.set(frame, createHandle(frame, frame.global));
        return handles.get(frame);
    };
    const find = (name) => {
        const found = tree.frames.filter((frame) => frame.name === name);
        if (found.length !== 1) throw new Error(`eclass-dom: ${found.length} frames are named ${name}`);
        return handle(found[0]);
    };
    return {
        top: handle(root),
        frame: find,
        load: (name, files) => load(find(name), files),
        flush: tree.flush,
        advance: tree.advance,
    };
}

const TOP_LEVEL_DECLARATION = /^(?:const|let|class)\s+([A-Za-z_$][\w$]*)/gm;

/**
 * Runs extension scripts, in order, in the page's one context.
 * @param {ReturnType<typeof createPage>} page - a page, or a frame of createFrames()
 * @param {string[]} files - paths below extension/
 */
function load(page, files) {
    const frame = page[FRAME];
    files.forEach((file) => {
        const filename = path.join(EXTENSION, ...file.split("/"));
        const source = fs.readFileSync(filename, "utf8");
        const names = Array.from(source.matchAll(TOP_LEVEL_DECLARATION), (match) => match[1]);
        const ran = frame.declaring.get(filename);
        // After navigate() the old declarations are still there and cannot be made again; only the globals
        // are put back. Loading twice into one document throws, as in a browser.
        if (ran !== undefined && ran !== frame.generation) {
            const restore = names.map((name) => `globalThis.${name} = ${name};`).join("\n");
            vm.runInContext(restore, frame.context);
            frame.declaring.set(filename, frame.generation);
            return;
        }
        vm.runInContext(source, frame.context, { filename });
        if (names.length > 0) frame.declaring.set(filename, frame.generation);
    });
}

module.exports = { FakeEvent, createPage, createFrames, load };
