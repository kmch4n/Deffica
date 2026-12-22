"use strict";

// Every file loaded here shares one global scope and exposes only its own global.
importScripts(
    "base/router.js",
    "eclass/utils/settings.js",
    "eclass/utils/duet-guard.js",
    "eclass/background.js",
    "base/coex-reader.js",
    "base/coex.js",
    "duet/core.js",
    "duet/background.js",
    "base/rulesets.js",
);

DefficaRouter.install(chrome.runtime);

// COEX-001: every Service Worker start reads the list again, which covers onInstalled and onStartup.
// The promise resolves once this start's result is stored.
const coexReady = DefficaCoex.createDetector({
    management: chrome.management,
    area: chrome.storage.local,
}).start();

// CORE-003: the only sender of DUET requests.
DefficaDuetSender.start({ coexReady });

// SET-007, BASE-006: the only place that switches the rulesets.
const rulesetSync = DefficaRulesets.createRulesetSync({
    dnr: chrome.declarativeNetRequest,
    area: chrome.storage.local,
    ready: coexReady,
    readSettings: DefficaDuetCore.readSettings,
});
DefficaRulesets.listen({ runtime: chrome.runtime, onChanged: chrome.storage.onChanged }, rulesetSync.sync);
// Every start, also one that fires neither event and detects no change.
rulesetSync.sync();
