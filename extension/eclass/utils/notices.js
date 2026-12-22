// notices.js
// Text that says why Deffica's e-class features are stopped. The page banner and the settings screen share it.
(function () {
    "use strict";

    // NOTICE-COEX-2, verbatim from the table of COEX-005.
    const STOPPED_TEXT =
        "BetterE-class が有効になっているため、Deffica の e-class の機能を止めています。Deffica を使うには、Chrome の拡張機能の管理画面（chrome://extensions）で BetterE-class を無効にしてください。無効にしたあと、e-class のページを開き直すと Deffica が動きます。";

    /**
     * The text to show for a detection result, or null while the e-class features run (COEX-003).
     * @param {string} betterEclass - "enabled", "absent" or "unknown"
     * @returns {string|null}
     */
    function stoppedText(betterEclass) {
        return betterEclass === "enabled" ? STOPPED_TEXT : null;
    }

    globalThis.DefficaEclass = globalThis.DefficaEclass || {};
    globalThis.DefficaEclass.notices = { stoppedText };
})();
