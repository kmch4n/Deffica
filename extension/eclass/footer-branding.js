// footer-branding.js
// Adds Deffica branding to the footer (LOOK-005)

(async function () {
    "use strict";

    // COEX-003: do nothing while BetterE-class is enabled.
    const coex = await DefficaCoexReader.readCoex();
    if (coex.betterEclass === "enabled") return;

    console.log("[Deffica] Footer branding script initialized");

    // Get version from manifest
    const version = chrome.runtime.getManifest().version;

    // Find the footer message
    const footerMessage = document.querySelector(".ft-footer_message");

    if (!footerMessage) {
        return;
    }

    // LOOK-005: running again must not add a second link.
    if (footerMessage.querySelector(".dfe-footer-link")) return;

    // Add Deffica branding as a quiet link that inherits the footer's colour,
    // matching "Powered by WebClass" next to it.
    const link = document.createElement("a");
    link.className = "dfe-footer-link";
    link.href = "https://github.com/kmch4n/Deffica";
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = `Deffica v${version}`;
    link.title = "Deffica - e-class と DUET を便利にする拡張機能";
    link.style.color = "inherit";

    footerMessage.append(" | ", link);
})();
