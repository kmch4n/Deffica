"use strict";

// Every file loaded here shares one global scope and exposes only its own global.
importScripts("base/router.js", "base/coex-reader.js", "base/coex.js", "duet/core.js");

DefficaRouter.install(chrome.runtime);

// COEX-001: every Service Worker start reads the list again, which covers onInstalled and onStartup.
// The promise resolves once this start's result is stored.
const coexReady = DefficaCoex.createDetector({
    management: chrome.management,
    area: chrome.storage.local,
}).start();
