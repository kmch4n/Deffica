// Persistent UI state that is separate from user-facing extension settings.
(function () {
    "use strict";

    // BASE-002: Deffica's own keys; nothing is migrated from the page's localStorage or the original's keys.
    const STORAGE_PREFIX = "deffica:eclass:ui:";

    async function getState(key, defaultValue) {
        const storageKey = STORAGE_PREFIX + key;
        const result = await chrome.storage.local.get(storageKey);
        return Object.prototype.hasOwnProperty.call(result, storageKey) ? result[storageKey] : defaultValue;
    }

    async function setState(key, value) {
        await chrome.storage.local.set({ [STORAGE_PREFIX + key]: value });
    }

    globalThis.DefficaEclass = globalThis.DefficaEclass || {};
    globalThis.DefficaEclass.uiState = {
        getState,
        setState,
    };
})();
