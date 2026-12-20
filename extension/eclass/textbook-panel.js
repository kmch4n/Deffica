// textbook-panel.js
// Action panel shown above the table of contents in txtbk_show_chapter.php.
// Groups the current section's file actions, the merge-all-videos action, and progress/messages
// in one place so the TOC rows themselves stay untouched. Styles live in textbook-panel.css.

(function () {
    "use strict";

    const PANEL_ID = "dfe-textbook-panel";
    const icons = window.DefficaEclass && window.DefficaEclass.icons;
    let messageTimer = null;

    function createElement(tag, className, attributes = {}) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
        return element;
    }

    // Buttons come from utils/controls.js so every injected page shares one button style.
    const { createButton, setButtonState } = DefficaEclass.controls;

    function getPanel() {
        return document.getElementById(PANEL_ID);
    }

    function ensurePanel() {
        const existing = getPanel();
        if (existing) return existing;

        const toc = document.querySelector("#TOCLayout");
        if (!toc || !toc.parentElement) return null;

        const panel = createElement("section", "dfe-scope dfe-panel", {
            id: PANEL_ID,
            // FILE-007: the name this extension gives the panel.
            "aria-label": "Deffica: 教材の操作",
        });
        panel.hidden = true;

        const current = createElement("div", "dfe-panel__section", { "data-dfe-role": "current" });
        current.hidden = true;
        const title = createElement("p", "dfe-panel__title");
        const actions = createElement("div", "dfe-panel__actions", { role: "group", "aria-label": "この節の資料" });
        current.append(title, actions);

        const merge = createElement("div", "dfe-panel__section", { "data-dfe-role": "merge" });
        merge.hidden = true;

        const status = createElement("div", "dfe-panel__status");
        const progress = createElement("div", "dfe-progress", { "data-dfe-role": "progress" });
        progress.hidden = true;
        const track = createElement("div", "dfe-progress__track", {
            role: "progressbar",
            "aria-valuemin": "0",
            "aria-valuemax": "100",
        });
        track.appendChild(createElement("div", "dfe-progress__bar"));
        const progressText = createElement("p", "dfe-progress__text");
        progress.append(track, progressText);
        const message = createElement("p", "dfe-message", { role: "status", "data-dfe-role": "message" });
        message.hidden = true;
        status.append(progress, message);

        panel.append(current, merge, status);
        toc.parentElement.insertBefore(panel, toc);
        return panel;
    }

    function updateVisibility() {
        const panel = getPanel();
        if (!panel) return;
        const visible = Array.from(panel.querySelectorAll("[data-dfe-role]")).some(
            (element) =>
                !element.hidden && ["current", "merge", "progress", "message"].includes(element.dataset.dfeRole),
        );
        panel.hidden = !visible;
    }

    /**
     * Show the actions for the current section, or hide that part when there are none.
     * @param {string|null} title
     * @param {HTMLButtonElement[]} buttons
     */
    function setCurrentActions(title, buttons) {
        const panel = ensurePanel();
        if (!panel) return;
        const current = panel.querySelector('[data-dfe-role="current"]');
        const titleElement = current.querySelector(".dfe-panel__title");
        const actions = current.querySelector(".dfe-panel__actions");

        actions.replaceChildren(...buttons);
        titleElement.textContent = title || "";
        titleElement.title = title || "";
        current.hidden = buttons.length === 0;
        updateVisibility();
    }

    /**
     * @param {HTMLButtonElement|null} button
     */
    function setMergeAction(button) {
        const panel = ensurePanel();
        if (!panel) return;
        const merge = panel.querySelector('[data-dfe-role="merge"]');
        merge.replaceChildren(...(button ? [button] : []));
        merge.hidden = !button;
        updateVisibility();
    }

    /**
     * @param {{ratio?: number, text: string}} progress - Omit ratio for an indeterminate bar
     */
    function showProgress({ ratio, text }) {
        const panel = ensurePanel();
        if (!panel) return;
        const progress = panel.querySelector('[data-dfe-role="progress"]');
        const track = progress.querySelector(".dfe-progress__track");
        const bar = progress.querySelector(".dfe-progress__bar");
        const indeterminate = typeof ratio !== "number";

        progress.dataset.dfeIndeterminate = String(indeterminate);
        if (indeterminate) {
            track.removeAttribute("aria-valuenow");
            bar.style.removeProperty("transform");
        } else {
            const clamped = Math.max(0, Math.min(1, ratio));
            track.setAttribute("aria-valuenow", String(Math.round(clamped * 100)));
            bar.style.transform = `scaleX(${clamped})`;
        }
        track.setAttribute("aria-valuetext", text);
        progress.querySelector(".dfe-progress__text").textContent = text;
        progress.hidden = false;
        updateVisibility();
    }

    function hideProgress() {
        const panel = getPanel();
        if (!panel) return;
        panel.querySelector('[data-dfe-role="progress"]').hidden = true;
        updateVisibility();
    }

    /**
     * @param {"info"|"success"|"error"} tone
     * @param {string} text
     * @param {{autoHideMs?: number}} [options] - Errors stay until replaced; others hide after 5 s by default
     */
    function showMessage(tone, text, { autoHideMs = tone === "error" ? 0 : 5000 } = {}) {
        const panel = ensurePanel();
        if (!panel) return;
        const message = panel.querySelector('[data-dfe-role="message"]');
        if (messageTimer) clearTimeout(messageTimer);

        message.dataset.dfeTone = tone;
        message.setAttribute("role", tone === "error" ? "alert" : "status");
        const content = [];
        if (icons && tone !== "info") content.push(icons.create(tone === "error" ? "alert" : "check", { size: 14 }));
        const span = document.createElement("span");
        span.textContent = text;
        content.push(span);
        message.replaceChildren(...content);
        message.hidden = false;
        updateVisibility();

        if (autoHideMs > 0) {
            messageTimer = setTimeout(clearMessage, autoHideMs);
        }
    }

    function clearMessage() {
        const panel = getPanel();
        if (!panel) return;
        const message = panel.querySelector('[data-dfe-role="message"]');
        message.hidden = true;
        message.replaceChildren();
        updateVisibility();
    }

    window.DefficaEclass = window.DefficaEclass || {};
    window.DefficaEclass.textbookPanel = {
        createButton,
        setButtonState,
        setCurrentActions,
        setMergeAction,
        showProgress,
        hideProgress,
        showMessage,
        clearMessage,
    };
})();
