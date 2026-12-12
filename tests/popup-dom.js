// A small fake DOM for the settings screen tests (not a test file: the test glob skips it).
// It parses only the HTML subset that extension/popup/popup.html uses and throws on anything else,
// so a later markup change cannot silently fall outside what the tests understand.

const fs = require("node:fs");
const path = require("node:path");

const POPUP_HTML = path.join(__dirname, "..", "extension", "popup", "popup.html");
const VOID_TAGS = new Set(["meta", "link", "img", "input", "br"]);
// Elements that are in the tab order without a tabindex attribute.
const FOCUSABLE_TAGS = new Set(["a", "button", "input"]);

class FakeEvent {
    constructor(type, init = {}) {
        Object.assign(this, init);
        this.type = type;
        // Every event of the popup (click, change, input, keydown, DOMContentLoaded) bubbles.
        this.bubbles = true;
        this.defaultPrevented = false;
        this.target = null;
        this.currentTarget = null;
        this.propagationStopped = false;
    }

    preventDefault() {
        this.defaultPrevented = true;
    }

    stopPropagation() {
        this.propagationStopped = true;
    }
}

class FakeNode {
    constructor() {
        this.listeners = new Map();
        this.parentNode = null;
    }

    addEventListener(type, listener) {
        if (typeof listener !== "function") throw new TypeError("popup-dom: a listener must be a function");
        const list = this.listeners.get(type) || [];
        if (!list.includes(listener)) list.push(listener);
        this.listeners.set(type, list);
    }

    removeEventListener(type, listener) {
        const list = this.listeners.get(type) || [];
        const index = list.indexOf(listener);
        if (index >= 0) list.splice(index, 1);
    }

    // Runs the listeners of the target, then of each ancestor, then of the document.
    dispatchEvent(event) {
        if (!(event instanceof FakeEvent)) throw new TypeError("popup-dom: dispatchEvent needs a FakeEvent");
        event.target = this;
        for (let node = this; node; node = node.parentNode) {
            event.currentTarget = node;
            [...(node.listeners.get(event.type) || [])].forEach((listener) => listener.call(node, event));
            if (event.propagationStopped) break;
        }
        event.currentTarget = null;
        return !event.defaultPrevented;
    }
}

class FakeText {
    constructor(data) {
        this.nodeType = 3;
        this.data = data;
        this.parentNode = null;
    }

    get textContent() {
        return this.data;
    }
}

// Index access, length, item() and iteration only: no Array methods, so code that would throw in Chrome
// (for example querySelectorAll(...).filter or children.forEach) throws here too.
class FakeCollection {
    constructor(items) {
        items.forEach((item, index) => {
            Object.defineProperty(this, index, { value: item, enumerable: true });
        });
        Object.defineProperty(this, "length", { value: items.length });
    }

    item(index) {
        return this[index] || null;
    }

    *[Symbol.iterator]() {
        for (let index = 0; index < this.length; index++) yield this[index];
    }
}

// What querySelectorAll returns in Chrome: a static NodeList, which also has forEach, entries, keys and values.
class FakeNodeList extends FakeCollection {
    forEach(callback, thisArg) {
        for (let index = 0; index < this.length; index++) callback.call(thisArg, this[index], index, this);
    }

    *entries() {
        for (let index = 0; index < this.length; index++) yield [index, this[index]];
    }

    *keys() {
        for (let index = 0; index < this.length; index++) yield index;
    }

    *values() {
        yield* this;
    }
}

// What children returns in Chrome: an HTMLCollection (no forEach). This one is a snapshot, not live.
class FakeHTMLCollection extends FakeCollection {}

class FakeClassList {
    constructor(element) {
        this.element = element;
    }

    read() {
        return (this.element.getAttribute("class") || "").split(/\s+/).filter(Boolean);
    }

    write(list) {
        if (list.length === 0 && !this.element.hasAttribute("class")) return;
        this.element.setAttribute("class", list.join(" "));
    }

    add(...names) {
        const list = this.read();
        names.forEach((name) => {
            if (!list.includes(name)) list.push(name);
        });
        this.write(list);
    }

    remove(...names) {
        this.write(this.read().filter((name) => !names.includes(name)));
    }

    contains(name) {
        return this.read().includes(name);
    }

    toggle(name, force) {
        const wanted = force === undefined ? !this.contains(name) : Boolean(force);
        if (wanted) this.add(name);
        else this.remove(name);
        return wanted;
    }
}

function datasetAttribute(property) {
    return `data-${property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

function datasetProperty(attribute) {
    return attribute.slice("data-".length).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

function createDataset(element) {
    return new Proxy(
        {},
        {
            get(_, property) {
                if (typeof property !== "string") return undefined;
                const value = element.getAttribute(datasetAttribute(property));
                return value === null ? undefined : value;
            },
            set(_, property, value) {
                element.setAttribute(datasetAttribute(property), String(value));
                return true;
            },
            has(_, property) {
                return typeof property === "string" && element.hasAttribute(datasetAttribute(property));
            },
            deleteProperty(_, property) {
                element.removeAttribute(datasetAttribute(property));
                return true;
            },
            ownKeys() {
                return [...element.attributes.keys()].filter((name) => name.startsWith("data-")).map(datasetProperty);
            },
            getOwnPropertyDescriptor(_, property) {
                const value = element.getAttribute(datasetAttribute(property));
                if (value === null) return undefined;
                return { value, writable: true, enumerable: true, configurable: true };
            },
        },
    );
}

// Selectors: comma lists of compound selectors (tag, .class, #id, [attr], [attr="value"]) joined by whitespace.
function parseSelector(source) {
    const fail = () => {
        throw new SyntaxError(`popup-dom: unsupported selector ${JSON.stringify(source)}`);
    };
    if (typeof source !== "string") fail();
    const groups = [];
    let compounds = [];
    let current = null;
    let index = 0;

    const ident = () => {
        const match = /^[A-Za-z0-9_-]+/.exec(source.slice(index));
        if (!match) fail();
        index += match[0].length;
        return match[0];
    };
    const compound = () => {
        if (!current) current = { tag: null, ids: [], classes: [], attributes: [] };
        return current;
    };
    const endCompound = () => {
        if (current) compounds.push(current);
        current = null;
    };
    const endGroup = () => {
        endCompound();
        if (compounds.length === 0) fail();
        groups.push(compounds);
        compounds = [];
    };

    while (index < source.length) {
        const char = source[index];
        if (/\s/.test(char)) {
            endCompound();
            index++;
        } else if (char === ",") {
            endGroup();
            index++;
        } else if (char === ".") {
            index++;
            compound().classes.push(ident());
        } else if (char === "#") {
            index++;
            compound().ids.push(ident());
        } else if (char === "[") {
            index++;
            const name = ident().toLowerCase();
            let value = null;
            if (source[index] === "=") {
                index++;
                if (source[index] !== '"') fail();
                const end = source.indexOf('"', index + 1);
                if (end < 0) fail();
                value = source.slice(index + 1, end);
                index = end + 1;
            }
            if (source[index] !== "]") fail();
            index++;
            compound().attributes.push({ name, value });
        } else if (/[A-Za-z]/.test(char) && !current) {
            compound().tag = ident().toLowerCase();
        } else {
            fail();
        }
    }
    endGroup();
    return groups;
}

function matchesCompound(element, compound) {
    if (compound.tag && element.localName !== compound.tag) return false;
    if (!compound.ids.every((id) => element.id === id)) return false;
    if (!compound.classes.every((name) => element.classList.contains(name))) return false;
    return compound.attributes.every(({ name, value }) =>
        value === null ? element.hasAttribute(name) : element.getAttribute(name) === value,
    );
}

function matchesComplex(element, compounds) {
    let index = compounds.length - 1;
    if (!matchesCompound(element, compounds[index])) return false;
    index--;
    for (let ancestor = element.parentElement; ancestor && index >= 0; ancestor = ancestor.parentElement) {
        if (matchesCompound(ancestor, compounds[index])) index--;
    }
    return index < 0;
}

function matchesSelector(element, groups) {
    return groups.some((compounds) => matchesComplex(element, compounds));
}

function descendants(node) {
    const result = [];
    const walk = (parent) => {
        parent.childNodes.forEach((child) => {
            if (child instanceof FakeElement) {
                result.push(child);
                walk(child);
            }
        });
    };
    walk(node);
    return result;
}

class FakeElement extends FakeNode {
    constructor(ownerDocument, localName, attributes) {
        super();
        this.nodeType = 1;
        this.ownerDocument = ownerDocument;
        this.localName = localName;
        this.attributes = new Map(attributes);
        this.childNodes = [];
        this.classList = new FakeClassList(this);
        this.dataset = createDataset(this);
        // Properties that start from the markup and then live apart from it, as in browsers.
        this.checkedState = this.attributes.has("checked");
        this.valueState = this.attributes.get("value") || "";
    }

    get tagName() {
        return this.localName.toUpperCase();
    }

    getAttribute(name) {
        const key = String(name).toLowerCase();
        return this.attributes.has(key) ? this.attributes.get(key) : null;
    }

    setAttribute(name, value) {
        this.attributes.set(String(name).toLowerCase(), String(value));
    }

    removeAttribute(name) {
        this.attributes.delete(String(name).toLowerCase());
    }

    hasAttribute(name) {
        return this.attributes.has(String(name).toLowerCase());
    }

    get id() {
        return this.getAttribute("id") || "";
    }

    set id(value) {
        this.setAttribute("id", value);
    }

    get className() {
        return this.getAttribute("class") || "";
    }

    set className(value) {
        this.setAttribute("class", value);
    }

    get title() {
        return this.getAttribute("title") || "";
    }

    set title(value) {
        this.setAttribute("title", value);
    }

    get hidden() {
        return this.hasAttribute("hidden");
    }

    set hidden(value) {
        if (value) this.setAttribute("hidden", "");
        else this.removeAttribute("hidden");
    }

    get tabIndex() {
        const value = this.getAttribute("tabindex");
        if (value !== null && /^\s*-?\d+\s*$/.test(value)) return Number(value);
        return FOCUSABLE_TAGS.has(this.localName) ? 0 : -1;
    }

    set tabIndex(value) {
        this.setAttribute("tabindex", String(Math.trunc(Number(value))));
    }

    get checked() {
        return this.checkedState;
    }

    set checked(value) {
        this.checkedState = Boolean(value);
    }

    get value() {
        return this.valueState;
    }

    set value(value) {
        this.valueState = String(value);
    }

    get textContent() {
        return this.childNodes.map((node) => node.textContent).join("");
    }

    set textContent(value) {
        this.childNodes.forEach((node) => {
            node.parentNode = null;
        });
        this.childNodes = [];
        const text = value === null || value === undefined ? "" : String(value);
        if (text) {
            const node = new FakeText(text);
            node.parentNode = this;
            this.childNodes.push(node);
        }
    }

    get children() {
        return new FakeHTMLCollection(this.childNodes.filter((node) => node instanceof FakeElement));
    }

    get parentElement() {
        return this.parentNode instanceof FakeElement ? this.parentNode : null;
    }

    closest(selector) {
        const groups = parseSelector(selector);
        for (let element = this; element; element = element.parentElement) {
            if (matchesSelector(element, groups)) return element;
        }
        return null;
    }

    querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null;
    }

    // Like browsers, the whole selector is matched against the document, but only descendants are returned.
    querySelectorAll(selector) {
        const groups = parseSelector(selector);
        return new FakeNodeList(descendants(this).filter((element) => matchesSelector(element, groups)));
    }

    focus() {
        this.ownerDocument.activeElement = this;
    }

    // Browsers flip a checkbox before the click listeners run; this helper flips it after them.
    click() {
        const event = new FakeEvent("click");
        this.dispatchEvent(event);
        if (event.defaultPrevented) return;
        if (this.localName === "input" && (this.getAttribute("type") || "").toLowerCase() === "checkbox") {
            this.checked = !this.checked;
            this.dispatchEvent(new FakeEvent("change"));
        }
    }
}

class FakeDocument extends FakeNode {
    constructor() {
        super();
        this.documentElement = null;
        this.activeElement = null;
    }

    get childNodes() {
        return this.documentElement ? [this.documentElement] : [];
    }

    getElementById(id) {
        return descendants(this).find((element) => element.id === id) || null;
    }

    querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null;
    }

    querySelectorAll(selector) {
        const groups = parseSelector(selector);
        return new FakeNodeList(descendants(this).filter((element) => matchesSelector(element, groups)));
    }
}

function parseHtml(source) {
    const doc = new FakeDocument();
    const stack = [];
    let index = 0;

    const fail = (message) => {
        const line = source.slice(0, index).split("\n").length;
        throw new SyntaxError(`popup-dom: ${message} (line ${line})`);
    };
    const append = (node) => {
        const parent = stack[stack.length - 1];
        node.parentNode = parent;
        parent.childNodes.push(node);
    };

    while (index < source.length) {
        const rest = source.slice(index);
        if (rest.startsWith("<!--")) fail("a comment is not supported");

        if (rest.startsWith("<!")) {
            const match = /^<!doctype\s+html\s*>/i.exec(rest);
            if (!match || doc.documentElement) fail("unsupported <! markup");
            index += match[0].length;
            continue;
        }

        if (rest.startsWith("</")) {
            const match = /^<\/([A-Za-z][A-Za-z0-9-]*)\s*>/.exec(rest);
            if (!match) fail("malformed end tag");
            const name = match[1].toLowerCase();
            const open = stack[stack.length - 1];
            if (!open || open.localName !== name) fail(`mismatched end tag </${name}>`);
            stack.pop();
            index += match[0].length;
            continue;
        }

        if (rest.startsWith("<")) {
            const match = /^<([A-Za-z][A-Za-z0-9-]*)/.exec(rest);
            if (!match) fail("stray <");
            const name = match[1].toLowerCase();
            index += match[0].length;
            const attributes = new Map();
            let selfClosing = false;
            for (;;) {
                const space = /^\s*/.exec(source.slice(index))[0];
                index += space.length;
                if (source.startsWith("/>", index)) {
                    selfClosing = true;
                    index += 2;
                    break;
                }
                if (source[index] === ">") {
                    index++;
                    break;
                }
                if (index >= source.length) fail(`unterminated <${name}>`);
                if (!space) fail(`malformed attribute in <${name}>`);
                const nameMatch = /^[^\s=/>"'<&]+/.exec(source.slice(index));
                if (!nameMatch) fail(`malformed attribute in <${name}>`);
                const attribute = nameMatch[0].toLowerCase();
                index += nameMatch[0].length;
                let value = "";
                if (source[index] === "=") {
                    index++;
                    if (source[index] !== '"') fail(`attribute ${attribute} needs a double-quoted value`);
                    const end = source.indexOf('"', index + 1);
                    if (end < 0) fail(`unterminated attribute ${attribute}`);
                    value = source.slice(index + 1, end);
                    if (value.includes("&")) fail(`& in attribute ${attribute}`);
                    index = end + 1;
                }
                if (attributes.has(attribute)) fail(`duplicate attribute ${attribute}`);
                attributes.set(attribute, value);
            }

            const isVoid = VOID_TAGS.has(name);
            if (selfClosing && !isVoid) fail(`/> on <${name}>, which is not a void element`);
            const element = new FakeElement(doc, name, attributes);
            if (stack.length === 0) {
                if (doc.documentElement || name !== "html") fail(`<${name}> outside <html>`);
                doc.documentElement = element;
                element.parentNode = doc;
            } else {
                append(element);
            }
            if (!isVoid) stack.push(element);
            continue;
        }

        const next = source.indexOf("<", index);
        const end = next < 0 ? source.length : next;
        const text = source.slice(index, end);
        if (text.includes("&")) fail("& in text");
        if (stack.length > 0) append(new FakeText(text));
        else if (text.trim()) fail("text outside <html>");
        index = end;
    }

    if (stack.length > 0) fail(`unclosed <${stack[stack.length - 1].localName}>`);
    if (!doc.documentElement) fail("no <html> element");
    doc.activeElement = doc.querySelector("body") || doc.documentElement;
    return doc;
}

function readPopup() {
    return parseHtml(fs.readFileSync(POPUP_HTML, "utf8"));
}

module.exports = { FakeEvent, parseHtml, readPopup };
