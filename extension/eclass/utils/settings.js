// settings.js
// Settings of Deffica's e-class part

(function () {
    "use strict";

    // All extension settings with their default values
    const DEFAULT_SETTINGS = {
        // File viewing and download features
        enableNewTab: true,
        enableAttachmentTab: true,
        enableDirectDownload: true,

        // Textbook video features
        enableVideoAutoAdvance: false,
        enableVideoMute: false,
        enableVideoMergeDownload: false,

        // Message tool features
        preventMessagePopup: true,

        // Deadline features
        enableDeadlineHighlight: true,

        // Course page features
        enableTocSidebar: true,

        // Schedule customization
        hideSaturday: false,
        hide67thPeriod: false,

        // UI features
        enableDarkMode: false,

        // Developer options
        debugMode: false,
    };

    // The one storage key that holds every e-class setting
    const SETTINGS_KEY = "deffica:eclass:settings";

    function hasOwn(object, key) {
        return Object.prototype.hasOwnProperty.call(object, key);
    }

    // A stored value that is not a plain object (array, null, string) counts as an empty object
    function toObject(value) {
        return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
    }

    /**
     * Get a single setting value
     * @param {string} key - Setting key
     * @returns {Promise<any>} Setting value
     */
    async function getSetting(key) {
        const settings = await getSettings([key]);
        return settings[key];
    }

    /**
     * Get multiple settings
     * @param {string[]} keys - Array of setting keys. If not provided, returns all settings
     * @returns {Promise<Object>} Object with setting key-value pairs
     */
    async function getSettings(keys = null) {
        try {
            const keysToGet = keys || Object.keys(DEFAULT_SETTINGS);
            const result = await chrome.storage.local.get([SETTINGS_KEY]);
            const stored = toObject(result[SETTINGS_KEY]);
            const settings = {};

            keysToGet.forEach((key) => {
                settings[key] = hasOwn(stored, key) ? stored[key] : DEFAULT_SETTINGS[key];
            });

            return settings;
        } catch (error) {
            console.error("[Deffica] Failed to get settings:", error);
            // Return defaults for requested keys
            const defaults = {};
            const keysToGet = keys || Object.keys(DEFAULT_SETTINGS);
            keysToGet.forEach((key) => {
                defaults[key] = DEFAULT_SETTINGS[key];
            });
            return defaults;
        }
    }

    /**
     * Set a single setting value
     * @param {string} key - Setting key
     * @param {any} value - Setting value
     * @returns {Promise<boolean>} Success status
     */
    async function setSetting(key, value) {
        return setSettings({ [key]: value });
    }

    // Writes run one after another so that two overlapping read-modify-write runs keep both changes
    let writeQueue = Promise.resolve();

    async function writeSettings(partial) {
        try {
            const result = await chrome.storage.local.get([SETTINGS_KEY]);
            const next = Object.assign({}, toObject(result[SETTINGS_KEY]), partial);
            await chrome.storage.local.set({ [SETTINGS_KEY]: next });
            return true;
        } catch (error) {
            console.error("[Deffica] Failed to set settings:", error);
            return false;
        }
    }

    /**
     * Set multiple settings
     * @param {Object} partial - Object with setting key-value pairs
     * @returns {Promise<boolean>} Success status
     */
    function setSettings(partial) {
        const run = writeQueue.then(() => writeSettings(partial));
        writeQueue = run;
        return run;
    }

    /**
     * Listen for setting changes
     * @param {Function} callback - Function to call when settings change. Receives (changes, area)
     * @returns {Function} Unsubscribe function
     */
    function onSettingsChanged(callback) {
        const listener = (changes, area) => {
            if (area !== "local") return;
            if (!changes || !hasOwn(changes, SETTINGS_KEY)) return;

            // Compare the old and new object item by item over the known items only
            const change = changes[SETTINGS_KEY] || {};
            const oldSettings = toObject(change.oldValue);
            const newSettings = toObject(change.newValue);
            const filteredChanges = {};
            Object.keys(DEFAULT_SETTINGS).forEach((key) => {
                const oldValue = hasOwn(oldSettings, key) ? oldSettings[key] : undefined;
                const newValue = hasOwn(newSettings, key) ? newSettings[key] : undefined;
                if (oldValue !== newValue) {
                    filteredChanges[key] = { oldValue, newValue };
                }
            });

            if (Object.keys(filteredChanges).length > 0) {
                callback(filteredChanges, area);
            }
        };

        chrome.storage.onChanged.addListener(listener);

        // Return unsubscribe function
        return () => {
            chrome.storage.onChanged.removeListener(listener);
        };
    }

    // Export to the global scope for content scripts, the settings page and the Service Worker (no window)
    globalThis.DefficaEclass = globalThis.DefficaEclass || {};
    globalThis.DefficaEclass.settings = {
        SETTINGS_KEY,
        DEFAULT_SETTINGS,
        getSetting,
        getSettings,
        setSetting,
        setSettings,
        onSettingsChanged,
    };
})();
