import "../../../extension/eclass/utils/icons.js";

type Child = Node | string | null | undefined | false;
type Attributes = Record<string, string | boolean | ((event: Event) => void)>;

interface IconApi {
    create(name: string, options?: { size?: number; className?: string }): SVGSVGElement;
}

/** Creates an element. Function values become listeners, and `true` writes an empty attribute. */
export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    attributes: Attributes = {},
    ...children: Child[]
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
        if (typeof value === "function") element.addEventListener(name, value);
        else if (value === true) element.setAttribute(name, "");
        else if (value !== false) element.setAttribute(name, value);
    }
    element.append(...children.filter((child): child is Node | string => Boolean(child)));
    return element;
}

/** The extension's own icons, drawn by the extension's own code. */
export function icon(name: string, size = 14, className = ""): SVGSVGElement {
    const api = (globalThis as unknown as { DefficaEclass: { icons: IconApi } }).DefficaEclass.icons;
    return api.create(name, { size, className });
}

export function find<T extends Element>(root: ParentNode, selector: string): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing demo element: ${selector}`);
    return element;
}

/** Redraws a container and keeps the keyboard focus on the control that has the same data-key. */
export function redraw(container: HTMLElement, ...children: Node[]): void {
    const active = document.activeElement;
    const key = active instanceof HTMLElement && container.contains(active) ? active.dataset.key : undefined;
    const hadFocus = active !== null && container.contains(active);
    container.replaceChildren(...children);
    if (!hadFocus) return;
    const next = key ? container.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`) : null;
    const target = next ?? container.querySelector<HTMLElement>("[data-focus-fallback]") ?? container;
    // The pressed control is gone, so the focus goes to the screen itself instead of being lost.
    if (target === container) container.tabIndex = -1;
    target.focus({ preventScroll: true });
}

/** Arrow keys, Home, and End move between the tabs of a tab list. */
export function moveWithArrows(list: HTMLElement, select: (index: number) => void): void {
    list.addEventListener("keydown", (event) => {
        const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
        const current = tabs.indexOf(document.activeElement as HTMLElement);
        if (current < 0) return;
        const targets: Record<string, number> = {
            ArrowRight: (current + 1) % tabs.length,
            ArrowLeft: (current - 1 + tabs.length) % tabs.length,
            Home: 0,
            End: tabs.length - 1,
        };
        const target = targets[event.key];
        if (target === undefined) return;
        event.preventDefault();
        select(target);
        tabs[target]?.focus();
    });
}
