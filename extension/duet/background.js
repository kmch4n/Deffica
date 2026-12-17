// DUET sender, run by the Service Worker: holds the latest-screen record, serializes every DUET-bound action
// through one job queue (CORE-003), and decides send / rewrite / block (CORE-004, TAB-001/002).
// It never receives form1 field values and never logs forms, fields, or tokens.
globalThis.DefficaDuetSender = (() => {
    "use strict";

    const C = globalThis.DefficaDuetCore;
    const Coex = globalThis.DefficaCoexReader;

    const DEBUG = false;
    const STATE_KEY = "deffica:duet:state";

    /** Logs message types, job kinds, job IDs, and screen IDs only. */
    function log(...parts) {
        if (DEBUG) {
            console.log("[Deffica]", ...parts);
        }
    }

    // ---------------------------------------------------------------------------
    // Pure helpers (no chrome.* access)
    // ---------------------------------------------------------------------------

    function initialState() {
        return {
            gen: 0,
            latest: null,
            loggedOut: false,
            job: null,
            // COEX-002 / COEX-004: all of these survive a worker restart.
            stopped: false,
            stopGen: null, // screens numbered at or below this were loaded before the last stop
            handoffGen: null, // the one screen that may still send once while stopped
            handoffUsed: false,
            holdRevive: false, // set on restore until a new screen is recorded
        };
    }

    function jobDuration(kind) {
        if (kind === "download") {
            return C.DOWNLOAD_SETTLE_MS;
        }
        if (kind === "revive") {
            return C.REVIVE_TIMEOUT_MS;
        }
        return C.NAV_TIMEOUT_MS;
    }

    /** Wraps sendResponse so it fires at most once and never throws. Returns true when it actually sent. */
    function makeReply(sendResponse) {
        let answered = false;
        return (payload) => {
            if (answered) {
                return false;
            }
            answered = true;
            try {
                sendResponse(payload);
            } catch (error) {
                log("reply failed");
            }
            return true;
        };
    }

    function noticeReply(id) {
        return { type: "notice", id };
    }

    function isPlainObject(value) {
        return value !== null && typeof value === "object" && !Array.isArray(value);
    }

    // ---------------------------------------------------------------------------
    // State (in-memory cache mirrored to chrome.storage.session)
    // ---------------------------------------------------------------------------

    let state = initialState();
    let active = null; // { jobId, tabId, docId, target, kind, deadline }, mirrors state.job
    let activeMeta = { target: null, reply: null }; // in-memory only: the waiting requester (the revive target lives in active.target)
    let activeTimer = null;
    let writeChain = Promise.resolve();
    const queue = []; // { tabId, docId, reply, run }
    const pendingTargets = new Map(); // tabId -> screenId opened by a menu action, until that job ends
    let pumping = false;

    /** Applies fn to the cache at once; persistence is serialized on writeChain. Rejects when the write fails. */
    function writeState(fn) {
        fn(state);
        const snapshot = JSON.parse(JSON.stringify(state));
        const write = writeChain.then(() => chrome.storage.session.set({ [STATE_KEY]: snapshot }));
        writeChain = write.catch(() => log("state write failed"));
        return write;
    }

    /** writeState for callers that carry on when the write fails. */
    function updateState(fn) {
        writeState(fn).catch(() => {});
        return writeChain;
    }

    async function loadState() {
        let stored = null;
        try {
            const result = await chrome.storage.session.get(STATE_KEY);
            stored = result ? result[STATE_KEY] : null;
        } catch (error) {
            log("state read failed");
        }
        state = Object.assign(initialState(), isPlainObject(stored) ? stored : {});
        if (state.job) {
            if (state.job.deadline < Date.now()) {
                // Server state is unknown after an expired job; force recovery through GUARD-003.
                await updateState((s) => {
                    s.job = null;
                    s.latest = null;
                });
            } else {
                active = { ...state.job };
                armTimer();
            }
        }
    }

    let stateReady = null; // set by start()

    // ---------------------------------------------------------------------------
    // Job lifecycle
    // ---------------------------------------------------------------------------

    function armTimer() {
        clearTimeout(activeTimer);
        const job = active;
        if (!job) {
            return;
        }
        activeTimer = setTimeout(
            () => {
                void onDeadline(job.jobId);
            },
            Math.max(0, job.deadline - Date.now()),
        );
    }

    async function startJob(kind, tabId, meta) {
        const job = {
            jobId: crypto.randomUUID(),
            tabId,
            docId: meta && meta.docId ? meta.docId : null,
            target: meta && meta.target ? meta.target : null,
            kind,
            deadline: Date.now() + jobDuration(kind),
        };
        active = job;
        activeMeta = { target: null, reply: null, ...meta };
        armTimer();
        await updateState((s) => {
            s.job = { ...active };
        });
        log("job start", kind, job.jobId);
        return job;
    }

    /** Turns the active revive job into a nav job with the same jobId. */
    async function convertToNav() {
        active.kind = "nav";
        active.deadline = Date.now() + C.NAV_TIMEOUT_MS;
        armTimer();
        await updateState((s) => {
            s.job = { ...active };
        });
    }

    async function endActive(clearLatest) {
        const job = active;
        active = null;
        activeMeta = { target: null, reply: null };
        clearTimeout(activeTimer);
        if (job) {
            pendingTargets.delete(job.tabId);
            log("job end", job.kind, job.jobId);
        }
        await updateState((s) => {
            s.job = null;
            if (clearLatest) {
                s.latest = null;
            }
        });
        void pump();
    }

    async function expireActive() {
        const job = active;
        if (!job) {
            return;
        }
        if (job.kind === "revive" && activeMeta.reply) {
            activeMeta.reply(noticeReply("GUARD-3"));
        }
        // Downloads leave the server view untouched (E-022); everything else is now unknown.
        // A nav timeout leaves `latest` alone (CORE-003); GUARD-003 recovers if it is wrong.
        await endActive(job.kind === "revive");
    }

    async function onDeadline(jobId) {
        await stateReady;
        if (active && active.jobId === jobId) {
            await expireActive();
        }
    }

    /** The SW may have slept through a timer, so every incoming message re-checks the deadline. */
    async function sweepDeadline() {
        if (active && active.deadline <= Date.now()) {
            await expireActive();
        }
    }

    /** Ends the active job only when it is a nav job of this tab. */
    async function endNavJobOf(tabId, clearLatest) {
        if (active && active.kind === "nav" && active.tabId === tabId) {
            await endActive(clearLatest);
            return true;
        }
        return false;
    }

    // ---------------------------------------------------------------------------
    // Queue
    // ---------------------------------------------------------------------------

    function enqueue(tabId, docId, msg, reply, run) {
        queue.push({ tabId, docId, msg, reply, run });
        void pump();
    }

    async function pump() {
        if (pumping) {
            return;
        }
        pumping = true;
        try {
            while (!active && queue.length > 0) {
                await syncStop();
                if (active) {
                    break;
                }
                const item = queue.shift();
                if (!item) {
                    break;
                }
                try {
                    if (state.stopped) {
                        await answerStopped(item.msg, item.reply);
                    } else {
                        await item.run();
                    }
                } catch (error) {
                    log("queued run failed");
                    item.reply({ type: "error", message: "Internal error" });
                    if (active) {
                        await endActive(true);
                    }
                }
            }
        } finally {
            pumping = false;
        }
    }

    /** Drops a tab's queued items; with keepDocId, only those that belong to another document. */
    function dropQueuedFor(tabId, keepDocId) {
        for (let i = queue.length - 1; i >= 0; i--) {
            const item = queue[i];
            if (item.tabId !== tabId) {
                continue;
            }
            if (keepDocId === undefined || (item.docId && item.docId !== keepDocId)) {
                queue.splice(i, 1);
                item.reply({ type: "stale" });
            }
        }
    }

    // ---------------------------------------------------------------------------
    // Coexistence stop (COEX-002, COEX-004)
    // ---------------------------------------------------------------------------

    let coexReady = Promise.resolve(); // settles once this start's detection result is stored
    let betterDuet = "unknown"; // the stored result, as of the last syncStop()
    let stopChain = Promise.resolve();

    /** Applies the stored detection result to the sender, one run at a time. Never rejects. */
    function syncStop() {
        stopChain = stopChain.then(applyCoex).catch(() => log("coex sync failed"));
        return stopChain;
    }

    async function applyCoex() {
        await stateReady;
        await coexReady.catch(() => {});
        let stored;
        try {
            stored = (await chrome.storage.local.get(Coex.COEX_KEY))[Coex.COEX_KEY];
        } catch (error) {
            stored = undefined;
        }
        betterDuet = Coex.normalizeCoex(stored).betterDuet;
        const stop = betterDuet !== "absent";
        if (stop === state.stopped) {
            return;
        }
        if (stop) {
            await beginStop();
        } else {
            await updateState((s) => {
                s.stopped = false;
                s.handoffUsed = true;
                s.holdRevive = true;
            });
        }
    }

    async function beginStop() {
        await updateState((s) => {
            // Only the screen that is latest right now may still send, and only if nothing is in flight.
            s.handoffGen = s.latest && !s.job && !s.loggedOut ? s.latest.gen : null;
            s.handoffUsed = false;
            s.stopped = true;
            s.stopGen = s.gen;
            s.latest = null;
        });
        if (active) {
            active.endedByStop = true; // its pending reply stays cancelled, even after a restore
            await endActive(false); // lets the queue drain through answerStopped
        }
    }

    /** What each message gets while the DUET features are stopped. No job starts, no screen is recorded. */
    async function answerStopped(msg, reply) {
        switch (msg.type) {
            case "duet:submit:request":
                await handOff(msg, reply);
                return;
            case "duet:open:request":
                if (msg.reason === "back" || msg.reason === "reopen") {
                    reply(noticeReply(state.loggedOut ? "TAB-2" : "COEX-4"));
                } else {
                    reply(noticeReply(C.coexNoticeId(betterDuet)));
                }
                return;
            case "duet:page:loaded":
            case "duet:page:entry":
                reply({ type: "loaded", gen: 0 }); // 0 never matches a screen that may send
                return;
            case "duet:revive:done":
                reply({ type: "stopped" });
                return;
            default:
                reply({ type: "ok" });
        }
    }

    /** The one send a screen loaded before the stop may still make. It is recorded before the reply. */
    async function handOff(msg, reply) {
        const decision = C.decideStoppedSubmit({
            pageGen: msg.pageGen,
            handoffGen: state.handoffGen,
            handoffUsed: state.handoffUsed,
            loggedOut: state.loggedOut,
        });
        if (decision !== "send") {
            reply(noticeReply(decision === "loggedOut" ? "TAB-2" : "COEX-4"));
            return;
        }
        try {
            await writeState((s) => {
                s.handoffUsed = true;
            });
        } catch (error) {
            reply(noticeReply("COEX-4"));
            return;
        }
        reply({ type: "send" });
    }

    /**
     * Last check before a DUET-bound reply: a stop may have landed during the storage write.
     * A stop that is already over counts too: the reply was decided before it (COEX-004).
     */
    async function answeredAsStopped(msg, reply, job) {
        await syncStop();
        if (state.stopped) {
            await answerStopped(msg, reply);
            return true;
        }
        if (!job.endedByStop) {
            return false;
        }
        const restored = msg.type === "duet:submit:request" ? "TAB-1" : "GUARD-3";
        reply(noticeReply(state.loggedOut ? "TAB-2" : restored));
        return true;
    }

    // ---------------------------------------------------------------------------
    // Decisions that run when a request reaches the head of the queue
    // ---------------------------------------------------------------------------

    async function replyRevive(msg, tabId, docId, reply, targetScreenId) {
        // After a restore, only the user's own entry from the portal may revive (COEX-004).
        if (state.holdRevive && msg.reason !== "entry") {
            reply(noticeReply("GUARD-3"));
            return;
        }
        const target = typeof targetScreenId === "string" && targetScreenId ? targetScreenId : C.HOME;
        const job = await startJob("revive", tabId, { target, reply, docId });
        if (await answeredAsStopped(msg, reply, job)) {
            return;
        }
        reply({ type: "revive", jobId: job.jobId, targetScreenId: target });
    }

    async function runSubmit(tabId, docId, msg, reply) {
        const latest = state.latest;
        let decision = C.decideSubmit({
            pageGen: msg.pageGen,
            latestGen: latest ? latest.gen : -1,
            loggedOut: state.loggedOut,
            formId: msg.formId,
            stopGen: state.stopGen,
        });
        let rewrite = null;
        if (decision === "rewrite") {
            try {
                if (!latest || !latest.forms) {
                    throw new Error("No latest screen");
                }
                rewrite = C.rewriteTemplateFor(msg.formId, latest.forms[msg.formId]);
            } catch (error) {
                decision = "block";
            }
        }

        if (decision === "loggedOut") {
            reply(noticeReply("TAB-2"));
            return;
        }
        if (decision === "block") {
            reply(noticeReply("TAB-1"));
            return;
        }

        const actionName = String(msg.actionName == null ? "" : msg.actionName);
        const kind = C.isDownloadAction(actionName) ? "download" : "nav";
        const job = await startJob(kind, tabId, { docId });
        if (await answeredAsStopped(msg, reply, job)) {
            return;
        }
        const { jobId } = job;
        const menuTarget = C.screenIdFromActionName(actionName);
        if (menuTarget) {
            pendingTargets.set(tabId, menuTarget);
        }
        if (decision === "rewrite") {
            reply({ type: "rewrite", jobId, action: rewrite.action, viewKeyedName: rewrite.viewKeyedName });
        } else {
            reply({ type: "send", jobId });
        }
    }

    async function runOpen(tabId, docId, msg, reply) {
        const isEntry = msg.reason === "entry";
        if (isEntry && state.loggedOut) {
            await updateState((s) => {
                s.loggedOut = false;
            });
        }
        if (state.loggedOut) {
            reply(noticeReply("TAB-2"));
            return;
        }
        if (state.latest) {
            const plan = C.buildOpenPlan(isEntry ? C.HOME : msg.screenId, state.latest.forms);
            if (plan) {
                const job = await startJob("nav", tabId, { docId });
                if (await answeredAsStopped(msg, reply, job)) {
                    return;
                }
                pendingTargets.set(tabId, isEntry ? C.HOME : msg.screenId);
                reply({ type: "plan", jobId: job.jobId, plan });
                return;
            }
        }
        await replyRevive(msg, tabId, docId, reply, isEntry ? C.NOTICES_SCREEN : msg.screenId);
    }

    // ---------------------------------------------------------------------------
    // Message handlers (state mutations that are not queued, plus enqueuers)
    // ---------------------------------------------------------------------------

    async function onPageLoaded(msg, tabId, reply) {
        if (typeof msg.screenId !== "string" || !isPlainObject(msg.forms)) {
            reply({ type: "error", message: "Invalid page:loaded payload" });
            return;
        }
        let gen = 0;
        await updateState((s) => {
            gen = ++s.gen;
            s.holdRevive = false;
            s.latest = { gen, tabId, screenId: msg.screenId, forms: msg.forms };
        });
        reply({ type: "loaded", gen });
        await endNavJobOf(tabId, false);
    }

    async function onPageEntry(msg, tabId, reply) {
        if (!isPlainObject(msg.forms)) {
            reply({ type: "error", message: "Invalid page:entry payload" });
            return;
        }
        let gen = 0;
        await updateState((s) => {
            s.loggedOut = false;
            gen = ++s.gen;
            s.holdRevive = false;
            s.latest = { gen, tabId, screenId: C.ENTRY_SCREEN, forms: msg.forms };
        });
        reply({ type: "loaded", gen });
        await endNavJobOf(tabId, false);
    }

    async function onPageOther(msg, tabId, reply) {
        await updateState((s) => {
            s.latest = null;
        });
        reply({ type: "ok" });
        await endNavJobOf(tabId, true);
    }

    async function onPageError(msg, tabId, reply, docId) {
        // A menu action the tab just sent wins over the target the page guessed.
        const target = pendingTargets.get(tabId) || msg.targetScreenId || C.HOME;
        await endNavJobOf(tabId, false);
        if (msg.revived === true) {
            // The page we just revived toward is itself an error page: no second revival (loop guard).
            reply(noticeReply("GUARD-3"));
            return;
        }
        if (state.loggedOut) {
            reply(noticeReply("TAB-2"));
            return;
        }
        enqueue(tabId, docId, msg, reply, () => replyRevive(msg, tabId, docId, reply, target));
    }

    function onSubmitRequest(msg, tabId, reply, docId) {
        pendingTargets.delete(tabId);
        enqueue(tabId, docId, msg, reply, () => runSubmit(tabId, docId, msg, reply));
    }

    function onOpenRequest(msg, tabId, reply, docId) {
        enqueue(tabId, docId, msg, reply, () => runOpen(tabId, docId, msg, reply));
    }

    async function onReviveDone(msg, tabId, reply) {
        if (!active || active.kind !== "revive" || active.jobId !== msg.jobId || active.tabId !== tabId) {
            reply({ type: "stale" });
            return;
        }
        const job = active;
        const { jobId } = job;
        if (msg.result === "ssoExpired") {
            reply(noticeReply("GUARD-4"));
            await endActive(true);
            return;
        }
        if (msg.result !== "ok" || !isPlainObject(msg.forms)) {
            reply(noticeReply("GUARD-3"));
            await endActive(true);
            return;
        }
        const target = active.target || activeMeta.target || C.HOME;
        const plan = C.buildOpenPlan(target, msg.forms);
        if (!plan) {
            reply(noticeReply("GUARD-3"));
            await endActive(true);
            return;
        }
        await updateState((s) => {
            s.gen += 1;
            s.holdRevive = false;
            s.latest = { gen: s.gen, tabId: null, screenId: C.HOME, forms: msg.forms };
        });
        if (await answeredAsStopped(msg, reply, job)) {
            return;
        }
        await convertToNav();
        if (await answeredAsStopped(msg, reply, job)) {
            return;
        }
        reply({ type: "plan", jobId, plan });
    }

    async function onXhrLogout(msg, tabId, reply) {
        await updateState((s) => {
            s.loggedOut = true;
            s.latest = null;
        });
        reply({ type: "ok" });
    }

    async function onStateGet(msg, tabId, reply) {
        reply({ type: "state", tabId, loggedOut: state.loggedOut, hasLatest: state.latest !== null });
    }

    const HANDLERS = {
        "duet:page:loaded": onPageLoaded,
        "duet:page:entry": onPageEntry,
        "duet:page:other": onPageOther,
        "duet:page:error": onPageError,
        "duet:submit:request": onSubmitRequest,
        "duet:open:request": onOpenRequest,
        "duet:revive:done": onReviveDone,
        "duet:xhr:logout": onXhrLogout,
        "duet:state:get": onStateGet,
    };

    const DOCUMENT_BOUND_TYPES = new Set([
        "duet:page:loaded",
        "duet:page:entry",
        "duet:page:other",
        "duet:page:error",
        "duet:state:get",
        "duet:open:request",
        "duet:submit:request",
    ]);

    // These keep their handler while stopped: the first two queue and are answered at the head of the queue.
    const HANDLED_WHILE_STOPPED = new Set([
        "duet:submit:request",
        "duet:open:request",
        "duet:xhr:logout",
        "duet:state:get",
    ]);

    /**
     * A message from a new document of a tab invalidates what the tab's older documents left behind:
     * their queued requests are dropped, and a nav job addressed to the old document ends when the new
     * document starts a request of its own. page:* messages complete the job normally and state:get is
     * only the new document starting up, so neither ends it here.
     */
    async function reconcileDocument(tabId, docId, type) {
        if (!docId || !DOCUMENT_BOUND_TYPES.has(type)) {
            return;
        }
        dropQueuedFor(tabId, docId);
        const isRequest = type === "duet:open:request" || type === "duet:submit:request";
        if (
            isRequest &&
            active &&
            active.kind === "nav" &&
            active.tabId === tabId &&
            active.docId &&
            active.docId !== docId
        ) {
            await endActive(false);
        }
    }

    async function handleMessage(msg, sender, reply) {
        await stateReady;
        await sweepDeadline();
        await syncStop();
        const type = msg.type;
        const tabId = sender && sender.tab ? sender.tab.id : null;
        if (typeof tabId !== "number") {
            reply({ type: "error", message: "Sender is not a tab" });
            return;
        }
        // documentId exists on Chrome 106+; without it the staleness checks are skipped.
        const docId = sender && typeof sender.documentId === "string" && sender.documentId ? sender.documentId : null;
        log("message", type);
        if (!state.stopped) {
            await reconcileDocument(tabId, docId, type);
        } else if (!HANDLED_WHILE_STOPPED.has(type)) {
            await answerStopped(msg, reply);
            return;
        }
        await HANDLERS[type](msg, tabId, reply, docId);
    }

    function onMessage(msg, sender, sendResponse) {
        const reply = makeReply(sendResponse);
        handleMessage(msg, sender, reply).catch((error) => {
            log("handler failed");
            reply({ type: "error", message: "Internal error" });
        });
        return true;
    }

    /**
     * Registers the sender's listeners. Call once, at the top level of the Service Worker.
     * @param {{ coexReady: Promise<unknown> }} options
     */
    function start({ coexReady: ready }) {
        coexReady = ready;
        stateReady = loadState();
        void syncStop();
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === "local" && changes[Coex.COEX_KEY]) {
                void syncStop();
            }
        });
        DefficaRouter.register("duet", Object.keys(HANDLERS), onMessage);

        // Content scripts hold this port open while they wait; the activity itself keeps the SW alive.
        chrome.runtime.onConnect.addListener((port) => {
            if (port.name !== "duet:keepalive") {
                return;
            }
            port.onMessage.addListener(() => {});
        });

        chrome.tabs.onRemoved.addListener(async (tabId) => {
            await stateReady;
            pendingTargets.delete(tabId);
            dropQueuedFor(tabId);
            if (active && active.tabId === tabId) {
                await endActive(active.kind === "revive");
            }
        });
    }

    return Object.freeze({ start });
})();
