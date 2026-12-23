// State of the DUET demo, separate from its rendering. The rules follow docs/spec/services/duet/.

export type MenuScreen = "home" | "news" | "courses" | "faq";
export type Screen = MenuScreen | "course";
export type TabIndex = 0 | 1;
export type TabStatus = "ok" | "move-error" | "auth-error";
export type NoticeId = "TAB-1" | "GUARD-1" | "BACK-1";
export type StepId = "move-tab-2" | "return-tab-1" | "reload" | "back";

export interface Notice {
    kind: "info" | "warning";
    text: string;
    button: string | null;
}

export interface DuetTab {
    screen: Screen;
    /** The server revision this tab was drawn from. An older revision means a stale tab. */
    revision: number;
    /** Screens seen before the current one, oldest first. */
    history: Screen[];
    status: TabStatus;
    notice: NoticeId | null;
    /** DUET's own warning for the browser's back button. */
    backAlert: boolean;
}

export interface DuetState {
    deffica: boolean;
    /** DUET keeps one current screen per session; a request that does not match it ends the session. */
    server: { revision: number; alive: boolean };
    tabs: [DuetTab, DuetTab];
    done: StepId[];
}

export const NOTICES: Record<NoticeId, Notice> = {
    "TAB-1": {
        kind: "warning",
        text: "別のタブで DUET を操作したため、このタブの画面は古くなっています。この操作を続けるには、画面を開き直してください。",
        button: "この画面を開き直す",
    },
    "GUARD-1": {
        kind: "info",
        text: "再読み込みのため、一覧の画面を開き直しました。詳細の画面は開き直せません。",
        button: null,
    },
    "BACK-1": { kind: "info", text: "これより前の画面はありません。", button: null },
};

function newTab(screen: Screen): DuetTab {
    return { screen, revision: 0, history: [], status: "ok", notice: null, backAlert: false };
}

export function createSession(deffica: boolean): DuetState {
    return { deffica, server: { revision: 0, alive: true }, tabs: [newTab("courses"), newTab("home")], done: [] };
}

/** Opens both tabs again and keeps the finished steps. */
export function restart(state: DuetState): DuetState {
    return { ...createSession(state.deffica), done: state.done };
}

export function isStale(state: DuetState, index: TabIndex): boolean {
    return state.tabs[index].revision !== state.server.revision;
}

function menuOf(screen: Screen): MenuScreen {
    return screen === "course" ? "courses" : screen;
}

function withTab(state: DuetState, index: TabIndex, patch: Partial<DuetTab>): DuetState {
    const tabs: [DuetTab, DuetTab] = [...state.tabs];
    tabs[index] = { ...tabs[index], notice: null, backAlert: false, ...patch };
    return { ...state, tabs };
}

function withStep(state: DuetState, step: StepId): DuetState {
    return state.done.includes(step) ? state : { ...state, done: [...state.done, step] };
}

/** Moves the server and one tab to a new screen, leaving the other tab behind. */
function show(state: DuetState, index: TabIndex, patch: Partial<DuetTab>): DuetState {
    const revision = state.server.revision + 1;
    return withTab({ ...state, server: { revision, alive: true } }, index, { revision, ...patch });
}

function fail(state: DuetState, index: TabIndex, status: TabStatus): DuetState {
    return withTab({ ...state, server: { ...state.server, alive: false } }, index, { status });
}

/** What DUET answers without Deffica when this tab submits a form, or null when the request is fine. */
function rejection(state: DuetState, index: TabIndex): TabStatus | null {
    if (!state.server.alive) return "auth-error";
    return isStale(state, index) ? "move-error" : null;
}

function forward(state: DuetState, index: TabIndex, screen: Screen): DuetState {
    const tab = state.tabs[index];
    return show(state, index, { screen, history: [...tab.history, tab.screen] });
}

export function openMenu(state: DuetState, index: TabIndex, screen: MenuScreen): DuetState {
    if (state.tabs[index].status !== "ok") return state;
    let next = state;
    if (index === 1) next = withStep(next, "move-tab-2");
    if (index === 0 && isStale(state, 0)) next = withStep(next, "return-tab-1");

    const rejected = state.deffica ? null : rejection(state, index);
    return rejected ? fail(next, index, rejected) : forward(next, index, screen);
}

export function openCourse(state: DuetState, index: TabIndex): DuetState {
    if (state.tabs[index].status !== "ok" || state.tabs[index].screen !== "courses") return state;
    if (state.deffica) {
        return isStale(state, index) ? withTab(state, index, { notice: "TAB-1" }) : forward(state, index, "course");
    }
    const rejected = rejection(state, index);
    return rejected ? fail(state, index, rejected) : forward(state, index, "course");
}

/** The notice's button: opens the tab's own menu screen again. */
export function reopen(state: DuetState, index: TabIndex): DuetState {
    return show(state, index, { screen: menuOf(state.tabs[index].screen) });
}

export function reload(state: DuetState, index: TabIndex): DuetState {
    const tab = state.tabs[index];
    if (tab.status !== "ok") return state;
    const next = withStep(state, "reload");
    if (!state.deffica) return fail(next, index, "auth-error");
    return show(next, index, {
        screen: menuOf(tab.screen),
        notice: tab.screen === "course" ? "GUARD-1" : null,
    });
}

export function goBack(state: DuetState, index: TabIndex): DuetState {
    const tab = state.tabs[index];
    if (tab.status !== "ok") return state;
    const next = withStep(state, "back");
    if (!state.deffica) return withTab(next, index, { backAlert: true });

    const history = [...tab.history];
    let target = history.pop();
    // A detail screen reopens as its list, so skip entries that would show the current screen again.
    while (target !== undefined && menuOf(target) === tab.screen) target = history.pop();
    if (target === undefined) return withTab(next, index, { notice: "BACK-1" });
    return show(next, index, { screen: menuOf(target), history });
}

export function dismiss(state: DuetState, index: TabIndex): DuetState {
    return withTab(state, index, {});
}
