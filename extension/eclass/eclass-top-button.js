// eclass-top-button.js
// Adds e-class top page button next to scroll Top button and centers both buttons

(async function () {
    "use strict";

    // COEX-003: do nothing while BetterE-class is enabled.
    const coex = await DefficaCoexReader.readCoex();
    if (coex.betterEclass === "enabled") return;

    // PAGE-005: running again must add neither a second button nor a second listener.
    if (document.querySelector(".dfe-eclass-top-button")) return;

    // Debug mode - loaded from settings
    let DEBUG = false;
    const settingsAPI = DefficaEclass.settings;

    // Load debug mode setting
    settingsAPI.getSetting("debugMode").then((debugMode) => {
        DEBUG = debugMode;
    });
    settingsAPI.onSettingsChanged((changes) => {
        if (changes.debugMode) DEBUG = changes.debugMode.newValue;
    });

    console.log("[Deffica] E-class top button script initialized");

    // Find the scroll Top button
    const topButton = document.querySelector('button[onclick="scrollGoTop()"]');

    if (!topButton) {
        return;
    }

    // Get the parent container
    const container = topButton.parentElement;

    if (!container) {
        if (DEBUG) console.log("[Deffica] Parent container not found");
        return;
    }

    // Center the container more precisely
    // The container is inside a Bootstrap column, so we need to compensate
    container.style.textAlign = "center";
    container.style.display = "flex";
    container.style.justifyContent = "center";
    container.style.gap = "10px";
    container.style.marginBottom = "1em";
    container.style.width = "100%";
    container.style.paddingLeft = "0";
    container.style.paddingRight = "0";

    // Move buttons slightly to the left to account for the Bootstrap grid offset
    container.style.transform = "translateX(-60px)";

    // Create e-class top button
    const eclassTopButton = document.createElement("button");
    eclassTopButton.type = "button";
    eclassTopButton.className = "btn btn-default dfe-eclass-top-button";
    eclassTopButton.textContent = "E-class Top";

    eclassTopButton.addEventListener("click", () => {
        window.location.href = "https://eclass.doshisha.ac.jp/webclass/";
    });

    // Insert the e-class top button after the scroll Top button
    topButton.parentNode.insertBefore(eclassTopButton, topButton.nextSibling);
})();
