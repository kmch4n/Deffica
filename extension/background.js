"use strict";

// Every file loaded here shares one global scope and exposes only its own global.
importScripts("base/router.js", "duet/core.js");

DefficaRouter.install(chrome.runtime);
