// COEX-001: finds the original extensions by name and stores the result. Service Worker only.
const DefficaCoex = (() => {
    "use strict";

    const { COEX_KEY } = globalThis.DefficaCoexReader;
    const UNKNOWN = Object.freeze({ betterDuet: "unknown", betterEclass: "unknown" });

    // By exact name and never by ID: an unpacked extension has a different ID on every computer.
    const stateOf = (extensions, name) =>
        extensions.some((extension) => extension.name === name && extension.enabled === true) ? "enabled" : "absent";

    const classify = (extensions) => ({
        betterDuet: stateOf(extensions, "BetterDuet"),
        betterEclass: stateOf(extensions, "BetterE-class"),
    });

    const createDetector = ({ management, area }) => {
        let chain = Promise.resolve();

        const readState = async () => {
            try {
                return classify(await management.getAll());
            } catch {
                return UNKNOWN;
            }
        };

        const isStored = async (state) => {
            try {
                const value = (await area.get(COEX_KEY))[COEX_KEY];
                // The raw value is compared, so that one of another shape gets replaced.
                return value?.betterDuet === state.betterDuet && value?.betterEclass === state.betterEclass;
            } catch {
                return false;
            }
        };

        const run = async () => {
            const state = await readState();
            if (await isStored(state)) {
                return;
            }
            try {
                await area.set({ [COEX_KEY]: state });
            } catch {
                // COEX-001: nothing more to do. The previous value stays until a later detection can write.
            }
        };

        // One run at a time: a read that started earlier can never overwrite the result of a later event.
        const detect = () => {
            chain = chain.then(run);
            return chain;
        };

        const start = () => {
            const events = [
                management.onEnabled,
                management.onDisabled,
                management.onInstalled,
                management.onUninstalled,
            ];
            // The payload is ignored (onUninstalled has only an ID): every event re-reads the whole list.
            events.forEach((event) => event.addListener(() => detect()));
            return detect();
        };

        return Object.freeze({ detect, start });
    };

    return Object.freeze({ classify, createDetector });
})();

globalThis.DefficaCoex = DefficaCoex;
if (typeof module !== "undefined" && module.exports) {
    module.exports = DefficaCoex;
}
