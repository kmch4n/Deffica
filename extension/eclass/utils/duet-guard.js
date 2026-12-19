// duet-guard.js
// ECORE-008: the check an e-class feature runs on a URL before it requests, saves or submits to it.
// Deffica also holds the DUET host permission, and one stray GET can log the user out of DUET.
// Only the URL text is checked, so a redirect to DUET is not seen (Q-ECORE-14).

(function () {
    "use strict";

    const DUET_HOST = "duet.doshisha.ac.jp";
    const DUET_REASON = "DUET の URL のため、保存もプレビューもしませんでした。";
    const UNREADABLE_REASON = "URL を読み取れなかったため、保存もプレビューもしませんでした。";

    /**
     * @param {string} url absolute, or relative to base
     * @param {string} [base] the absolute URL a relative url is resolved against
     * @returns {string|null} why the URL must not be used, or null when it may be
     */
    function refusalReason(url, base) {
        let hostname;
        try {
            hostname = (base ? new URL(url, base) : new URL(url)).hostname;
        } catch (_) {
            // It cannot be told apart from a DUET URL.
            return UNREADABLE_REASON;
        }
        // One trailing dot names the same host.
        return hostname.toLowerCase().replace(/\.$/, "") === DUET_HOST ? DUET_REASON : null;
    }

    globalThis.DefficaEclass = globalThis.DefficaEclass || {};
    globalThis.DefficaEclass.duetGuard = { refusalReason };
})();
