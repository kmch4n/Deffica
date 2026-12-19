// A fake page for the e-class screen tests (not a test file: the test glob skips it).
// It builds on the parser of popup-dom.js, so the markup has the same limits: no comments, no "&",
// double-quoted attribute values only, and "/>" on void elements only.
// What it does not model: layout (tests set rect, scrollHeight and clientHeight themselves), the CSS
// cascade (getComputedStyle sees only the style and bgcolor attributes), capture and once listeners
// (asking for one throws), and the value normalisation a browser applies to values written through
// element.style. Date in the page follows the fake clock that advance() moves.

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

// popup-dom exports no classes, so they are taken from a parsed document.
const sample = parseHtml("<html><body>x</body></html>");
const BaseDocument = sample.constructor;
const BaseElement = sample.documentElement.constructor;
const BaseText = sample.querySelector("body").childNodes[0].constructor;
const NodeList = sample.querySelectorAll("body").constructor;

// ---- Selectors -------------------------------------------------------------
// Comma lists of compound selectors (tag, *, .class, #id, [attr], [attr="v"], [attr*="v"], [attr^="v"],
// :not(compound), :scope) joined by the descendant or ">" combinator. Anything else throws.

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

    const compound = () => {
        const result = { tag: null, ids: [], classes: [], attributes: [], nots: [], scope: false };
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
            else if (eat(":not(")) {
                space();
                result.nots.push(compound());
                space();
                if (!eat(")")) fail();
            } else break;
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
    return attributesMatch && !compound.nots.some((inner) => matchesCompound(element, inner, scope));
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

// Only the passive option is accepted; once, capture and a boolean third argument would be silently wrong.
function assertListenerOptions(options) {
    const unsupported =
        options !== undefined && (typeof options !== "object" || Object.keys(options).some((key) => key !== "passive"));
    if (unsupported) throw new TypeError("eclass-dom: only the passive listener option is supported");
}

// ---- Nodes -----------------------------------------------------------------

function detach(node) {
    const parent = node.parentNode;
    if (!parent) return;
    parent.childNodes.splice(parent.childNodes.indexOf(node), 1);
    node.parentNode = null;
    parent.ownerDocument.notify("childList", parent);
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
    if (nodes.length > 0) parent.ownerDocument.notify("childList", parent);
}

const siblingsOf = (node) => (node.parentNode ? node.parentNode.childNodes : []);

// The first following sibling that is not moved along with node.
function nextOutside(node, moved) {
    const siblings = siblingsOf(node);
    return siblings.slice(siblings.indexOf(node) + 1).find((sibling) => !moved.includes(sibling)) || null;
}

class EclassText extends BaseText {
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

    get textContent() {
        return super.textContent;
    }

    set textContent(value) {
        const text = value === null || value === undefined ? "" : String(value);
        this.replaceChildren(...(text ? [text] : []));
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
        assertListenerOptions(options);
        super.addEventListener(type, listener);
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

class EclassDocument extends BaseDocument {
    notify(type, target, attributeName = null) {
        this.observers.forEach((observer) => observer.collect(type, target, attributeName));
    }

    contains(node) {
        for (let current = node; current; current = current.parentNode) {
            if (current === this) return true;
        }
        return false;
    }

    createElement(tagName) {
        return new EclassElement(this, String(tagName).toLowerCase(), []).init();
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
        return this.documentElement.childNodes.find((node) => node.localName === "body") || null;
    }

    querySelector(selector) {
        return select(this, selector, this.documentElement)[0] || null;
    }

    querySelectorAll(selector) {
        return new NodeList(select(this, selector, this.documentElement));
    }
}

// A whole document, or the content of <body>.
function createDocument(html, url) {
    const whole = /^\s*<(!doctype|html[\s>])/i.test(html);
    const document = parseHtml(whole ? html : `<html><head></head><body>${html}</body></html>`);
    Object.setPrototypeOf(document, EclassDocument.prototype);
    document.url = url;
    document.readyState = "complete";
    document.observers = new Set();
    const upgrade = (node) => {
        if (node.nodeType !== 1) {
            Object.setPrototypeOf(node, EclassText.prototype);
            return;
        }
        Object.setPrototypeOf(node, EclassElement.prototype);
        node.init();
        node.childNodes.forEach(upgrade);
    };
    upgrade(document.documentElement);
    return document;
}

function createMutationObserver(document) {
    return class MutationObserver {
        constructor(callback) {
            this.callback = callback;
            this.targets = new Map();
            this.records = [];
        }

        observe(target, options) {
            this.targets.set(target, options);
            document.observers.add(this);
        }

        disconnect() {
            this.targets.clear();
            this.records = [];
            document.observers.delete(this);
        }

        collect(type, target, attributeName) {
            const wanted = Array.from(this.targets).some(([root, options]) => {
                if (root !== target && !(options.subtree && root.contains(target))) return false;
                if (type === "childList") return Boolean(options.childList);
                const filtered = options.attributeFilter && !options.attributeFilter.includes(attributeName);
                return Boolean(options.attributes || options.attributeFilter) && !filtered;
            });
            if (!wanted) return;
            if (this.records.length === 0) queueMicrotask(() => this.deliver());
            this.records.push({ type, target, attributeName });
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

function createClock() {
    const timers = new Map();
    let nextId = 1;
    const clock = {
        now: 0,
        timers,
        add(callback, delay, args, repeat) {
            const id = nextId++;
            const wait = Math.max(repeat ? 1 : 0, Number(delay) || 0);
            timers.set(id, { at: clock.now + wait, every: repeat ? wait : 0, callback, args });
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

function createChrome(storage, messages) {
    const changeListeners = [];
    const remove = (list, item) => {
        const index = list.indexOf(item);
        if (index >= 0) list.splice(index, 1);
    };
    // Like Chrome, a write that leaves every value as it was reports nothing.
    const emit = (changes) => {
        if (Object.keys(changes).length === 0) return;
        queueMicrotask(() => [...changeListeners].forEach((listener) => listener(changes, "local")));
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

/**
 * @param {string} html - a whole document, or the content of <body>
 * @param {{url?: string, innerHeight?: number, innerWidth?: number, start?: number}} [options]
 *   start: the time, in ms since the epoch, that Date shows in the page before any advance()
 */
function createPage(html, { url = DEFAULT_URL, innerHeight = 800, innerWidth = 1280, start = DEFAULT_START } = {}) {
    const document = createDocument(html, url);
    const storage = {
        items: { [COEX_KEY]: { betterDuet: "absent", betterEclass: "absent" } },
        gets: [],
        sets: [],
        removes: [],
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
    const chrome = createChrome(storage, messages);
    const clock = createClock();
    const frames = new Map();
    let nextFrame = 1;
    const windowListeners = new Map();
    const logs = [];
    const pageStorage = createPageStorage();
    const record =
        (level) =>
        (...args) =>
            logs.push([level, ...args]);
    const location = {
        href: url,
        reloads: 0,
        reload() {
            location.reloads += 1;
        },
    };

    const window = {
        document,
        chrome,
        location,
        innerHeight,
        innerWidth,
        scrollY: 0,
        localStorage: pageStorage.api,
        URL,
        console: {
            log: record("log"),
            info: record("info"),
            debug: record("debug"),
            warn: record("warn"),
            error: record("error"),
        },
        performance: { now: () => clock.now },
        getComputedStyle,
        MutationObserver: createMutationObserver(document),
        setTimeout: (callback, delay, ...args) => clock.add(callback, delay, args, false),
        clearTimeout: (id) => clock.timers.delete(id),
        setInterval: (callback, delay, ...args) => clock.add(callback, delay, args, true),
        clearInterval: (id) => clock.timers.delete(id),
        requestAnimationFrame(callback) {
            const id = nextFrame++;
            frames.set(id, callback);
            return id;
        },
        cancelAnimationFrame: (id) => frames.delete(id),
        addEventListener(type, listener, options) {
            assertListenerOptions(options);
            const list = windowListeners.get(type) || [];
            if (!list.includes(listener)) list.push(listener);
            windowListeners.set(type, list);
        },
        removeEventListener(type, listener) {
            windowListeners.set(
                type,
                (windowListeners.get(type) || []).filter((entry) => entry !== listener),
            );
        },
        dispatchEvent(event) {
            (windowListeners.get(event.type) || []).forEach((listener) => listener(event));
            return !event.defaultPrevented;
        },
    };
    vm.createContext(window);
    vm.runInContext("var window = globalThis;", window);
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
    )(() => start + clock.now);

    const drain = async () => {
        for (let round = 0; round < 3; round++) await new Promise((resolve) => setImmediate(resolve));
    };

    // Runs pending promise jobs and animation frames until none are left. Timers do not move.
    async function flush() {
        for (let round = 0; round < 100; round++) {
            await drain();
            if (frames.size === 0) return;
            const due = [...frames];
            frames.clear();
            due.forEach(([, callback]) => callback(clock.now));
        }
        throw new Error("eclass-dom: animation frames keep being requested");
    }

    // Moves the fake clock, running every timer that becomes due, earliest first.
    async function advance(ms) {
        const end = clock.now + ms;
        for (;;) {
            await flush();
            const timer = clock.next(end);
            if (!timer) break;
            clock.run(timer);
        }
        clock.now = end;
    }

    return {
        window,
        document,
        chrome,
        storage,
        messages,
        logs,
        pageStorage,
        windowListeners,
        flush,
        advance,
    };
}

/**
 * Runs extension scripts, in order, in the page's one context.
 * @param {ReturnType<typeof createPage>} page
 * @param {string[]} files - paths below extension/
 */
function load(page, files) {
    files.forEach((file) => {
        const filename = path.join(EXTENSION, ...file.split("/"));
        vm.runInContext(fs.readFileSync(filename, "utf8"), page.window, { filename });
    });
}

module.exports = { FakeEvent, createPage, load };
