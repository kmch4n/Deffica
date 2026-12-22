import { el, find, icon, moveWithArrows, redraw } from "./dom.ts";
import {
    DEADLINES,
    INITIAL_PINS,
    SECTIONS,
    TIMETABLE,
    courseName,
    togglePin,
    visibleDays,
    visiblePeriods,
    type Material,
    type Section,
} from "./eclass-model.ts";

type View = "top" | "course";

interface EclassState {
    deffica: boolean;
    view: View;
    pins: string[];
    hideSaturday: boolean;
    hideLate: boolean;
    expanded: Set<string>;
    openMaterial: Material | null;
    materialMessage: string;
    /** Where the course page was scrolled to before a material opened. */
    courseScroll: number;
    /** Replaces the usual hint until the next action. */
    hint: string | null;
}

/** The only course with a page in the demo. */
const OPEN_COURSE = "stats";

const HINTS: Record<View, { on: string; off: string }> = {
    top: {
        on: matchMedia("(hover: none)").matches
            ? "時間割の科目名の横にあるピンを押すと、左の一覧に加わります。"
            : "時間割の科目名に重ねると、ピンが出ます。押すと、左の一覧に加わります。",
        off: "e-class だけの画面です。締切は、時間割の小さな赤い文字でしか分かりません。",
    },
    course: {
        on: "目次の教材を押すと、その行まで移動します。右の教材名を押すと、教材が開きます。",
        off: "e-class だけの画面です。目次がないので、下まで送って探します。",
    },
};

const TYPE_ICONS: Record<Material["type"], string> = { 資料: "fileText", 動画: "video", 試験: "pencil" };

const DEADLINE_TEXT = "締切が近い課題があります。";

function header(title: string, tabs: string[]): HTMLElement {
    return el(
        "div",
        { class: "eclass-header" },
        el("p", { class: "eclass-brand" }, title),
        el("p", { class: "eclass-user" }, "学生 花子"),
        el(
            "ul",
            { class: "eclass-tabs" },
            ...tabs.map((label, index) => el("li", { class: index === 0 ? "is-current" : "" }, label)),
        ),
    );
}

function sideBlock(id: string | null, title: Node[], content: Node): HTMLElement {
    const outer = el(
        "div",
        { class: id ? "side-block-outer dfe-scope dfe-side-widget" : "side-block-outer" },
        el(
            "div",
            { class: "side-block" },
            el("h4", { class: id ? "side-block-title dfe-side-widget-title" : "side-block-title" }, ...title),
            el("div", { class: "side-block-content" }, content),
        ),
    );
    if (id) outer.id = id;
    return outer;
}

function widgetTitle(iconName: string, label: string, count: number): Node[] {
    return [
        icon(iconName, 14, "dfe-side-widget-icon"),
        el("span", { class: "dfe-side-widget-label" }, label),
        el("span", { class: "dfe-side-widget-count" }, `${count}件`),
    ];
}

export function mountEclassDemo(root: HTMLElement): void {
    const switchButton = find<HTMLButtonElement>(root, "[data-switch]");
    const viewList = find<HTMLElement>(root, "[data-views]");
    const viewButtons = [...viewList.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const options = find<HTMLElement>(root, "[data-top-options]");
    const saturday = find<HTMLButtonElement>(root, "[data-hide-saturday]");
    const late = find<HTMLButtonElement>(root, "[data-hide-late]");
    const hint = find<HTMLElement>(root, "[data-hint]");
    const panel = find<HTMLElement>(root, "[data-screen]");

    const state: EclassState = {
        deffica: true,
        view: "top",
        pins: [...INITIAL_PINS],
        hideSaturday: false,
        hideLate: false,
        expanded: new Set(["s1"]),
        openMaterial: null,
        materialMessage: "",
        courseScroll: 0,
        hint: null,
    };

    function openCoursePage(courseId: string): void {
        if (courseId !== OPEN_COURSE) {
            state.hint = `このデモで開ける科目は、「${courseName(OPEN_COURSE)}」だけです。`;
            draw();
            return;
        }
        state.view = "course";
        state.openMaterial = null;
        draw();
        panel.scrollTo({ top: 0 });
    }

    function courseLink(courseId: string, className: string, key: string): HTMLElement {
        return el(
            "button",
            { type: "button", class: className, "data-key": key, click: () => openCoursePage(courseId) },
            courseName(courseId) ?? "",
        );
    }

    function deadlineWidget(): HTMLElement {
        const rows = DEADLINES.map((deadline) =>
            el(
                "li",
                { class: "dfe-side-widget-item" },
                courseLink(deadline.courseId, "eclass-link dfe-side-widget-link", `deadline-${deadline.courseId}`),
                el(
                    "ul",
                    { class: "dfe-deadline-tasks" },
                    el(
                        "li",
                        { class: `dfe-deadline-task${deadline.urgent ? " dfe-is-urgent" : ""}` },
                        el("span", { class: "dfe-deadline-task-name" }, deadline.task),
                        el(
                            "span",
                            { class: "dfe-deadline-task-due" },
                            el("span", { class: "dfe-deadline-task-remaining" }, deadline.remaining),
                        ),
                    ),
                ),
            ),
        );
        return sideBlock(
            "dfe-deadline-list",
            widgetTitle("clock", "締切が近い課題", DEADLINES.length),
            el("ul", { class: "dfe-side-widget-list" }, ...rows),
        );
    }

    function setPin(courseId: string): void {
        state.pins = togglePin(state.pins, courseId);
        draw();
    }

    function pinnedWidget(): HTMLElement | null {
        if (state.pins.length === 0) return null;
        const rows = state.pins.map((courseId) =>
            el(
                "li",
                { class: "dfe-side-widget-item dfe-has-action" },
                courseLink(courseId, "eclass-link dfe-side-widget-link", `pinned-${courseId}`),
                el(
                    "button",
                    {
                        type: "button",
                        class: "dfe-side-widget-action",
                        "aria-label": `${courseName(courseId)} のピン留めを解除`,
                        "data-key": `unpin-${courseId}`,
                        click: () => setPin(courseId),
                    },
                    icon("close"),
                ),
            ),
        );
        return sideBlock(
            "dfe-pinned-courses",
            widgetTitle("pin", "ピン留め科目", state.pins.length),
            el("ul", { class: "dfe-side-widget-list" }, ...rows),
        );
    }

    function courseCell(courseId: string, key: string): HTMLElement {
        const pinned = state.pins.includes(courseId);
        const hasDeadline = DEADLINES.some((deadline) => deadline.courseId === courseId);
        return el(
            "div",
            { class: "dfe-course-item" },
            courseLink(courseId, "eclass-link eclass-course", key),
            state.deffica &&
                el(
                    "span",
                    { class: "dfe-pin dfe-scope" },
                    el(
                        "button",
                        {
                            type: "button",
                            class: `dfe-pin-button${pinned ? " dfe-is-pinned" : ""}`,
                            "aria-pressed": String(pinned),
                            "aria-label": `${courseName(courseId)} をピン留め`,
                            "data-key": `pin-${key}`,
                            click: () => setPin(courseId),
                        },
                        icon("pin"),
                    ),
                ),
            hasDeadline &&
                el(
                    "div",
                    { class: `course-contents-info${state.deffica ? " dfe-scope dfe-deadline-chip" : ""}` },
                    DEADLINE_TEXT,
                ),
        );
    }

    function timetable(): HTMLElement {
        const days = visibleDays(state.deffica && state.hideSaturday);
        const periods = visiblePeriods(state.deffica && state.hideLate);
        return el(
            "table",
            { class: "eclass-timetable" },
            el("caption", {}, "秋学期 時間割表"),
            el("thead", {}, el("tr", {}, el("td", {}), ...days.map((day) => el("th", { scope: "col" }, `${day}曜日`)))),
            el(
                "tbody",
                {},
                ...periods.map((period) =>
                    el(
                        "tr",
                        {},
                        el("th", { scope: "row" }, `${period}限`),
                        ...days.map((day) => {
                            const slot = TIMETABLE.find((entry) => entry.day === day && entry.period === period);
                            return slot
                                ? el("td", { class: "is-filled" }, courseCell(slot.courseId, `slot-${day}${period}`))
                                : el("td", {});
                        }),
                    ),
                ),
            ),
        );
    }

    function topPage(): HTMLElement {
        return el(
            "div",
            { class: "eclass-page" },
            header("e-class", ["科目", "マニュアル"]),
            el(
                "div",
                { class: "eclass-columns" },
                el(
                    "div",
                    { class: "eclass-side" },
                    state.deffica && deadlineWidget(),
                    state.deffica && pinnedWidget(),
                    sideBlock(null, [document.createTextNode("課題実施状況")], el("p", {}, "課題実施状況一覧")),
                ),
                el("div", { class: "eclass-main" }, timetable()),
            ),
        );
    }

    function jumpTo(materialId: string): void {
        const row = panel.querySelector<HTMLElement>(`[data-material="${materialId}"]`);
        if (!row) return;
        // Only the demo scrolls; the page itself stays where it is.
        const offset = row.getBoundingClientRect().top - panel.getBoundingClientRect().top;
        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
        panel.scrollTo({ top: panel.scrollTop + offset - 24, behavior: calm ? "auto" : "smooth" });
        row.classList.add("dfe-flash");
        setTimeout(() => row.classList.remove("dfe-flash"), 1600);
    }

    function setExpanded(item: HTMLElement, expanded: boolean): void {
        const subList = find<HTMLElement>(item, ".dfe-toc-sublist");
        item.classList.toggle("dfe-expanded", expanded);
        find<HTMLElement>(item, ".dfe-toc-toggle").setAttribute("aria-expanded", String(expanded));
        subList.style.maxHeight = expanded ? `${subList.scrollHeight}px` : "0px";
        subList.inert = !expanded;
        const id = item.dataset.section ?? "";
        if (expanded) state.expanded.add(id);
        else state.expanded.delete(id);
    }

    function tocItem(section: Section): HTMLElement {
        const subListId = `demo-toc-${section.id}`;
        const item = el("li", { class: "dfe-toc-item", "data-section": section.id });
        const toggle = () => setExpanded(item, !item.classList.contains("dfe-expanded"));
        const hasNew = section.materials.some((material) => material.isNew);
        item.append(
            el(
                "div",
                { class: "dfe-toc-item-header" },
                el(
                    "button",
                    {
                        type: "button",
                        class: "dfe-toc-toggle",
                        "aria-expanded": "false",
                        "aria-controls": subListId,
                        "aria-label": `${section.title}の教材を表示`,
                        click: toggle,
                    },
                    icon("chevronRight"),
                ),
                el("button", { type: "button", class: "dfe-toc-link", click: toggle }, section.title),
                hasNew && el("span", { class: "dfe-toc-status" }, el("span", { class: "dfe-new-badge" }, "New")),
            ),
            el(
                "ul",
                { class: "dfe-toc-sublist", id: subListId },
                ...section.materials.map((material) =>
                    el(
                        "li",
                        {},
                        el(
                            "button",
                            { type: "button", class: "dfe-toc-sublink", click: () => jumpTo(material.id) },
                            icon(TYPE_ICONS[material.type], 14, "dfe-toc-type-icon"),
                            el("span", { class: "dfe-toc-title" }, material.title),
                            material.isNew && el("span", { class: "dfe-new-badge" }, "New"),
                        ),
                    ),
                ),
            ),
        );
        return item;
    }

    function toc(): HTMLElement {
        const tocList = el("ul", { class: "dfe-toc-list" }, ...SECTIONS.map(tocItem));
        const setAll = (expanded: boolean) => () =>
            tocList.querySelectorAll<HTMLElement>(".dfe-toc-item").forEach((item) => setExpanded(item, expanded));
        const nav = el(
            "nav",
            { class: "dfe-scope", "aria-label": "目次" },
            el(
                "div",
                { class: "dfe-toc-sidebar-header" },
                el("h3", { class: "page-header dfe-toc-sidebar-title" }, "目次"),
                el(
                    "div",
                    { class: "dfe-toc-expand-controls" },
                    el(
                        "button",
                        { type: "button", class: "dfe-toc-expand-all-btn", click: setAll(true) },
                        "すべて展開",
                    ),
                    el(
                        "button",
                        { type: "button", class: "dfe-toc-collapse-all-btn", click: setAll(false) },
                        "すべて閉じる",
                    ),
                ),
            ),
            el("div", { class: "dfe-toc-sidebar-content" }, tocList),
        );
        nav.id = "dfe-toc-sidebar";
        return nav;
    }

    function coursePage(): HTMLElement {
        const sections = SECTIONS.map((section) =>
            el(
                "section",
                { class: "eclass-section" },
                el("h4", {}, section.title),
                ...section.materials.map((material) =>
                    el(
                        "div",
                        { class: "eclass-material", "data-material": material.id },
                        material.isNew && el("span", { class: "eclass-new" }, "New"),
                        el(
                            "button",
                            {
                                type: "button",
                                class: "eclass-link",
                                "data-key": `material-${material.id}`,
                                click: () => {
                                    state.openMaterial = material;
                                    state.materialMessage = "";
                                    state.courseScroll = panel.scrollTop;
                                    draw();
                                    panel.scrollTo({ top: 0 });
                                },
                            },
                            material.title,
                        ),
                        el("p", {}, material.type),
                    ),
                ),
            ),
        );
        return el(
            "div",
            { class: "eclass-page" },
            header("統計学の基礎", ["教材", "マイレポート", "出席"]),
            el(
                "div",
                { class: "eclass-columns" },
                el(
                    "div",
                    { class: `eclass-side${state.deffica ? " eclass-side--sticky" : ""}` },
                    el("p", { class: "eclass-timeline" }, "タイムライン"),
                    state.deffica && toc(),
                ),
                el("div", { class: "eclass-main" }, ...sections),
            ),
        );
    }

    function materialButton(iconName: string, label: string, message: string): HTMLElement {
        return el(
            "button",
            {
                type: "button",
                class: "dfe-btn",
                "data-key": `material-action-${iconName}`,
                click: () => {
                    state.materialMessage = message;
                    draw();
                },
            },
            icon(iconName, 16),
            el("span", { class: "dfe-btn__label" }, label),
        );
    }

    /** The extension disables this button for anything but a PDF. */
    function pdfOnlyButton(): HTMLElement {
        const reason = "プレビューはPDFファイルのみ対応しています";
        const button = materialButton("preview", "表示", reason);
        button.setAttribute("aria-disabled", "true");
        button.title = reason;
        return button;
    }

    function materialPage(material: Material): HTMLElement {
        const notSaved = "デモのため、ファイルは保存されません";
        const section = SECTIONS.find((entry) => entry.materials.includes(material));
        return el(
            "div",
            { class: "eclass-page eclass-viewer" },
            el(
                "div",
                { class: "eclass-viewer-bar" },
                el("p", {}, material.title),
                el(
                    "button",
                    {
                        type: "button",
                        class: "control",
                        "data-key": "close-material",
                        "data-focus-fallback": true,
                        click: () => {
                            const key = `material-${material.id}`;
                            state.openMaterial = null;
                            draw();
                            panel.scrollTo({ top: state.courseScroll });
                            find<HTMLElement>(panel, `[data-key="${key}"]`).focus({ preventScroll: true });
                        },
                    },
                    "資料を閉じる",
                ),
            ),
            el(
                "div",
                { class: "eclass-viewer-body" },
                el(
                    "div",
                    { class: "eclass-viewer-side" },
                    el("p", { class: "eclass-viewer-title" }, section?.title ?? ""),
                    // The panel belongs to textbook materials (FILE-007), not to quizzes.
                    state.deffica &&
                        material.type !== "試験" &&
                        el(
                            "div",
                            { class: "dfe-scope dfe-panel", role: "region", "aria-label": "Deffica: 教材の操作" },
                            el(
                                "div",
                                { class: "dfe-panel__section" },
                                el("p", { class: "dfe-panel__title" }, material.title),
                                el(
                                    "div",
                                    { class: "dfe-panel__actions" },
                                    materialButton("download", "保存", notSaved),
                                    materialButton("saveAs", "保存先", notSaved),
                                    material.type === "動画"
                                        ? pdfOnlyButton()
                                        : materialButton("preview", "表示", "実際の画面では、新しいタブで開きます"),
                                ),
                                state.materialMessage &&
                                    el("p", { class: "dfe-message", role: "status" }, state.materialMessage),
                            ),
                        ),
                ),
                el(
                    "div",
                    { class: "eclass-slide" },
                    el("p", {}, "統計学の基礎"),
                    el("h4", {}, section?.title ?? ""),
                    el("p", {}, `この画面は「${material.title}」の見本です。`),
                ),
            ),
        );
    }

    function draw(): void {
        const { deffica, view } = state;
        root.dataset.deffica = deffica ? "on" : "off";
        switchButton.setAttribute("aria-checked", String(deffica));
        viewButtons.forEach((button) => {
            const selected = button.dataset.view === view;
            button.setAttribute("aria-selected", String(selected));
            button.tabIndex = selected ? 0 : -1;
            if (selected) panel.setAttribute("aria-labelledby", button.id);
        });
        options.hidden = view !== "top";
        saturday.disabled = !deffica;
        late.disabled = !deffica;
        saturday.setAttribute("aria-checked", String(state.hideSaturday));
        late.setAttribute("aria-checked", String(state.hideLate));
        hint.textContent = state.hint ?? HINTS[view][deffica ? "on" : "off"];
        state.hint = null;

        const page = view === "top" ? topPage() : state.openMaterial ? materialPage(state.openMaterial) : coursePage();
        redraw(panel, page);
        panel.querySelectorAll<HTMLElement>(".dfe-toc-item").forEach((item) => {
            setExpanded(item, state.expanded.has(item.dataset.section ?? ""));
        });
    }

    function select(index: number): void {
        state.view = index === 0 ? "top" : "course";
        state.openMaterial = null;
        draw();
        panel.scrollTo({ top: 0 });
    }

    switchButton.addEventListener("click", () => {
        state.deffica = !state.deffica;
        draw();
    });
    saturday.addEventListener("click", () => {
        state.hideSaturday = !state.hideSaturday;
        draw();
        // On a narrow screen the changed column is outside the frame.
        panel.scrollTo({ left: panel.scrollWidth });
    });
    late.addEventListener("click", () => {
        state.hideLate = !state.hideLate;
        draw();
        panel.scrollTo({ left: panel.scrollWidth, top: panel.scrollHeight });
    });
    viewButtons.forEach((button, index) => button.addEventListener("click", () => select(index)));
    moveWithArrows(viewList, select);
    draw();
}
