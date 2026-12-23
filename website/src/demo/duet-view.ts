import { el, find, moveWithArrows, redraw } from "./dom.ts";
import { COURSES } from "./eclass-model.ts";
import {
    NOTICES,
    createSession,
    dismiss,
    goBack,
    isStale,
    openCourse,
    openMenu,
    reload,
    reopen,
    restart,
    type DuetState,
    type MenuScreen,
    type Screen,
    type TabIndex,
} from "./duet-model.ts";

const MENU: readonly { screen: MenuScreen; label: string }[] = [
    { screen: "home", label: "ホーム" },
    { screen: "news", label: "お知らせ" },
    { screen: "courses", label: "登録科目一覧" },
    { screen: "faq", label: "よくある質問" },
];

const TITLES: Record<Screen, string> = {
    home: "ホーム",
    news: "お知らせ",
    courses: "登録科目一覧",
    faq: "よくある質問",
    course: "科目の詳細",
};

const TEACHERS = ["教員 A", "教員 B", "教員 C", "教員 D", "教員 E", "教員 F"];

type Action = "menu" | "course" | "reload" | "back" | "reopen";

/** One line beside the demo that says what the last action did. */
function explain(before: DuetState, after: DuetState, index: TabIndex, action: Action): string {
    const tab = after.tabs[index];
    const name = `タブ${index + 1}`;
    if (tab.status === "move-error") {
        return `${name}の画面は古かったので、DUET がエラーを返しました。もう片方のタブも、次の操作で止まります。`;
    }
    if (tab.status === "auth-error") {
        return action === "reload" && before.server.alive
            ? "再読み込みで、DUET からログアウトしました。実際の DUET でも、ログアウトすることがあります。"
            : `DUET からログアウトしているので、${name}も使えません。`;
    }
    if (tab.backAlert) return "DUET では「戻る」を使えません。警告が出るだけで、画面は変わりません。";
    if (tab.notice === "TAB-1") return "古い画面からの操作を、Deffica が送る前に止めました。ログアウトしていません。";
    if (tab.notice === "BACK-1") return "最初の画面なので、これより前には戻れません。";
    if (action === "reload") return `${name}で「${TITLES[tab.screen]}」を開き直しました。ログアウトしていません。`;
    if (action === "back") return `${name}で、1つ前の「${TITLES[tab.screen]}」に戻りました。`;
    if (action === "reopen") return "画面を開き直しました。科目の行を、もう一度押せます。";
    if (action === "menu" && isStale(before, index)) {
        return `${name}の画面は古くなっていましたが、「${TITLES[tab.screen]}」に移れました。`;
    }
    return `${name}で「${TITLES[tab.screen]}」を開きました。もう片方のタブの画面は、古くなりました。`;
}

function block(title: string, ...content: Node[]): HTMLElement {
    return el("section", { class: "duet-block" }, el("h3", {}, title), ...content);
}

function list(items: string[]): HTMLElement {
    return el("ul", { class: "duet-list" }, ...items.map((item) => el("li", {}, item)));
}

function coursesTable(open: () => void): HTMLElement {
    const head = ["科目名（クラス）", "単位", "校地", "担当者"];
    return el(
        "table",
        {},
        el("thead", {}, el("tr", {}, ...head.map((label) => el("th", { scope: "col" }, label)))),
        el(
            "tbody",
            {},
            ...COURSES.slice(0, TEACHERS.length).map((course, index) =>
                el(
                    "tr",
                    {},
                    el(
                        "td",
                        {},
                        el(
                            "button",
                            { type: "button", class: "duet-link", "data-key": `course-${course.id}`, click: open },
                            course.name,
                        ),
                    ),
                    el("td", {}, "2"),
                    el("td", {}, index % 2 === 0 ? "今出川" : "京田辺"),
                    el("td", {}, TEACHERS[index]),
                ),
            ),
        ),
    );
}

export function mountDuetDemo(root: HTMLElement): void {
    const switchButton = find<HTMLButtonElement>(root, "[data-switch]");
    const tabList = find<HTMLElement>(root, "[data-tabs]");
    const tabButtons = [...tabList.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const panel = find<HTMLElement>(root, "[data-screen]");
    const result = find<HTMLElement>(root, "[data-result]");
    const steps = [...root.querySelectorAll<HTMLElement>("[data-step]")];
    const introduction = result.textContent ?? "";

    let state = createSession(true);
    let active: TabIndex = 0;

    function apply(action: Action, change: (state: DuetState, index: TabIndex) => DuetState): void {
        const before = state;
        state = change(state, active);
        if (state === before) return;
        result.textContent = explain(before, state, active, action);
        draw();
    }

    function select(index: number): void {
        active = index === 0 ? 0 : 1;
        draw();
    }

    function startOver(next: DuetState): void {
        state = next;
        active = 0;
        result.textContent = introduction;
        draw();
    }

    function notice(): HTMLElement | null {
        const id = state.tabs[active].notice;
        if (!id) return null;
        const { kind, text, button } = NOTICES[id];
        // Same markup as extension/duet/content/notice.js.
        return el(
            "div",
            { class: "dfd-scope dfd-notice", role: kind === "warning" ? "alert" : "status" },
            el(
                "div",
                { class: "dfd-notice__head" },
                el("p", { class: "dfd-notice__title" }, "Deffica からのお知らせ"),
                el(
                    "button",
                    {
                        type: "button",
                        class: "dfd-notice__close",
                        "aria-label": "閉じる",
                        click: () => {
                            state = dismiss(state, active);
                            draw();
                        },
                    },
                    "×",
                ),
            ),
            el(
                "div",
                { class: "dfd-notice__body" },
                el(
                    "div",
                    { class: "dfd-notice__message" },
                    el(
                        "p",
                        { class: "dfd-notice__text" },
                        kind === "warning" && el("span", { class: "dfd-badge" }, "注意"),
                        text,
                    ),
                    button &&
                        el(
                            "button",
                            { type: "button", class: "dfd-button", click: () => apply("reopen", reopen) },
                            button,
                        ),
                ),
            ),
        );
    }

    function content(screen: Screen): HTMLElement {
        switch (screen) {
            case "home":
                return block("ホーム", list(["新着のお知らせが2件あります", "登録科目が8件あります"]));
            case "news":
                return block(
                    "お知らせ",
                    list(["冬期休業中の窓口について", "図書館の開館時間の変更", "学内 Wi-Fi の点検について"]),
                );
            case "faq":
                return block(
                    "よくある質問",
                    list(["履修を取り消すには", "成績はいつ公開されますか", "パスワードを忘れたとき"]),
                );
            case "courses":
                return block(
                    "秋学期",
                    coursesTable(() => apply("course", openCourse)),
                );
            case "course":
                return block("科目の詳細", list(["単位数は2単位です", "校地は今出川です", "授業は毎週1回あります"]));
        }
    }

    function errorScreen(title: string, detail: string): HTMLElement {
        return el(
            "div",
            { class: "duet-error", role: "alert" },
            el("h3", {}, title),
            el("p", {}, detail),
            el(
                "button",
                {
                    type: "button",
                    class: "control",
                    "data-key": "restart",
                    "data-focus-fallback": true,
                    click: () => startOver(restart(state)),
                },
                "最初からやり直す",
            ),
        );
    }

    function backAlert(): HTMLElement {
        const close = () => {
            state = dismiss(state, active);
            draw();
            find<HTMLButtonElement>(root, "[data-back]").focus({ preventScroll: true });
        };
        return el(
            "div",
            {
                class: "duet-alert",
                role: "alertdialog",
                "aria-label": "DUET の警告",
                "aria-describedby": "duet-alert-text",
                keydown: (event) => {
                    if (event instanceof KeyboardEvent && event.key === "Escape") close();
                },
            },
            el("p", { id: "duet-alert-text" }, "ブラウザの「戻る」ボタンは利用できません。"),
            el("button", { type: "button", class: "control", "data-alert-ok": true, click: close }, "OK"),
        );
    }

    function page(): HTMLElement {
        const tab = state.tabs[active];
        if (tab.status === "move-error") {
            return errorScreen("ページ間の移動でエラーが発生しました", "DUET から、ログアウトしました。");
        }
        if (tab.status === "auth-error") {
            return errorScreen("認証エラー", "続けるには、DUET に入り直す必要があります。");
        }
        const current = tab.screen === "course" ? "courses" : tab.screen;
        return el(
            "div",
            { class: "duet-page" },
            el(
                "nav",
                { class: "duet-menu", "aria-label": "DUET のメニュー" },
                ...MENU.map(({ screen, label }) =>
                    el(
                        "button",
                        {
                            type: "button",
                            "data-key": `menu-${screen}`,
                            "aria-current": current === screen ? "page" : false,
                            click: () => apply("menu", (value, index) => openMenu(value, index, screen)),
                        },
                        label,
                    ),
                ),
            ),
            el("div", { class: "duet-main" }, notice(), content(tab.screen)),
            tab.backAlert && backAlert(),
        );
    }

    function draw(): void {
        switchButton.setAttribute("aria-checked", String(state.deffica));
        root.dataset.deffica = state.deffica ? "on" : "off";
        tabButtons.forEach((button, index) => {
            const tab = state.tabs[index as TabIndex];
            const selected = index === active;
            button.setAttribute("aria-selected", String(selected));
            button.tabIndex = selected ? 0 : -1;
            find<HTMLElement>(button, "[data-tab-title]").textContent =
                tab.status === "ok" ? TITLES[tab.screen] : "エラー";
        });
        panel.setAttribute("aria-labelledby", tabButtons[active]?.id ?? "");
        steps.forEach((step) => {
            const done = state.done.some((id) => id === step.dataset.step);
            step.classList.toggle("is-done", done);
            find<HTMLElement>(step, "[data-step-state]").textContent = done ? "（済み）" : "";
        });
        redraw(panel, page());
        panel.querySelector<HTMLElement>("[data-alert-ok]")?.focus({ preventScroll: true });
    }

    switchButton.addEventListener("click", () => startOver(createSession(!state.deffica)));
    tabButtons.forEach((button, index) => button.addEventListener("click", () => select(index)));
    moveWithArrows(tabList, select);
    find<HTMLButtonElement>(root, "[data-back]").addEventListener("click", () => apply("back", goBack));
    find<HTMLButtonElement>(root, "[data-reload]").addEventListener("click", () => apply("reload", reload));
    draw();
}
