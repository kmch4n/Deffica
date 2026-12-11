// COEX-001: reads the detection result that the Service Worker stores.
const DefficaCoexReader = (() => {
    "use strict";

    const COEX_KEY = "deffica:base:coex";
    const WAIT_MS = 5000;
    const STATES = Object.freeze(["enabled", "absent", "unknown"]);

    const stateOf = (value) => (STATES.includes(value) ? value : "unknown");

    const normalizeCoex = (value) => ({
        betterDuet: stateOf(value?.betterDuet),
        betterEclass: stateOf(value?.betterEclass),
    });

    // Resolves with the stored result. While the key does not exist yet, waits up to WAIT_MS for it to be written.
    const readCoex = (deps = {}) =>
        new Promise((resolve) => {
            let cleanUp = () => {};
            const finish = (value) => {
                resolve(normalizeCoex(value));
                cleanUp();
            };

            try {
                const {
                    area = chrome.storage.local,
                    onChanged = chrome.storage.onChanged,
                    setTimeout: startTimer = globalThis.setTimeout,
                    clearTimeout: stopTimer = globalThis.clearTimeout,
                } = deps;
                const listener = (changes, areaName) => {
                    const value = changes[COEX_KEY]?.newValue;
                    if (areaName === "local" && value !== undefined) {
                        finish(value);
                    }
                };
                // Subscribe before reading, so a write between the two is not lost.
                onChanged.addListener(listener);
                const timer = startTimer(() => finish(undefined), WAIT_MS);
                cleanUp = () => {
                    onChanged.removeListener(listener);
                    stopTimer(timer);
                };
                area.get(COEX_KEY).then(
                    (items) => {
                        if (items[COEX_KEY] !== undefined) {
                            finish(items[COEX_KEY]);
                        }
                    },
                    () => finish(undefined),
                );
            } catch {
                finish(undefined);
            }
        });

    return Object.freeze({ COEX_KEY, WAIT_MS, normalizeCoex, readCoex });
})();

globalThis.DefficaCoexReader = DefficaCoexReader;
if (typeof module !== "undefined" && module.exports) {
    module.exports = DefficaCoexReader;
}
