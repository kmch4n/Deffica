// SET-007, BASE-006: keeps the rulesets in step with the settings and coexistence. Service Worker only.
const DefficaRulesets = (() => {
    "use strict";

    const { GUARD_RULESET_ID, SETTINGS_KEY } = globalThis.DefficaDuetCore;
    const { COEX_KEY, normalizeCoex } = globalThis.DefficaCoexReader;
    const ECLASS_RULESET_ID = "eclass_headers";

    // The table of BASE-006. Coexistence comes first: duet_guard needs BetterDuet to be known as absent, while
    // eclass_headers stops only when BetterE-class is known to be enabled.
    const planRulesets = (settings, coex) => {
        const states = [
            [GUARD_RULESET_ID, settings.protection && coex.betterDuet === "absent"],
            [ECLASS_RULESET_ID, coex.betterEclass !== "enabled"],
        ];
        return {
            enableRulesetIds: states.filter(([, enabled]) => enabled).map(([id]) => id),
            disableRulesetIds: states.filter(([, enabled]) => !enabled).map(([id]) => id),
        };
    };

    // `ready` settles once this start's detection is stored; a value from an earlier start may be out of date.
    const createRulesetSync = ({ dnr, area, ready, readSettings }) => {
        let chain = Promise.resolve();

        const readCoexState = async () => {
            try {
                return normalizeCoex((await area.get(COEX_KEY))[COEX_KEY]);
            } catch {
                return normalizeCoex(undefined);
            }
        };

        const run = async () => {
            try {
                await ready;
                const [settings, coex] = await Promise.all([readSettings(area), readCoexState()]);
                await dnr.updateEnabledRulesets(planRulesets(settings, coex));
            } catch {
                // The rulesets stay as they are until the next sync.
            }
        };

        // One run at a time, and each reads the values anew: an older value never lands last.
        const sync = () => {
            chain = chain.then(run);
            return chain;
        };

        return Object.freeze({ sync });
    };

    // Chrome starts the Service Worker at browser launch only for an onStartup listener added synchronously.
    const listen = ({ runtime, onChanged }, sync) => {
        runtime.onInstalled.addListener(() => sync());
        runtime.onStartup.addListener(() => sync());
        onChanged.addListener((changes, areaName) => {
            if (areaName === "local" && (SETTINGS_KEY in changes || COEX_KEY in changes)) {
                sync();
            }
        });
    };

    return Object.freeze({ ECLASS_RULESET_ID, planRulesets, createRulesetSync, listen });
})();

globalThis.DefficaRulesets = DefficaRulesets;
if (typeof module !== "undefined" && module.exports) {
    module.exports = DefficaRulesets;
}
