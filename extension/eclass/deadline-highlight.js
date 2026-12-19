// Style e-class's deadline notices ("締切が近い課題があります。") as a compact chip
(async function highlightDeadlineWarnings() {
    // COEX-003: do nothing while BetterE-class is enabled.
    const coex = await DefficaCoexReader.readCoex();
    if (coex.betterEclass === "enabled") return;

    // Settings
    let settings = {
        enableDeadlineHighlight: true,
    };

    // Load settings
    async function loadSettings() {
        try {
            const result = await DefficaEclass.settings.getSettings(["enableDeadlineHighlight"]);
            settings = result;
            return result;
        } catch (error) {
            console.error("Failed to load settings:", error);
            return settings;
        }
    }

    const CHIP_CLASSES = ["dfe-scope", "dfe-deadline-chip"];

    // Mark e-class's deadline notices so deadline-highlight.css styles them; unmark when disabled
    function applyHighlight() {
        const selector = settings.enableDeadlineHighlight
            ? ".course-contents-info:not(.dfe-deadline-chip)"
            : ".course-contents-info.dfe-deadline-chip";
        document.querySelectorAll(selector).forEach((warning) => {
            CHIP_CLASSES.forEach((className) => warning.classList.toggle(className, settings.enableDeadlineHighlight));
        });
    }

    // Initialize
    async function init() {
        await loadSettings();
        applyHighlight();
        if (!settings.enableDeadlineHighlight) return;

        // Watch for dynamically added deadline warnings
        const observer = new MutationObserver(applyHighlight);
        observer.observe(document.documentElement, {
            childList: true,
            subtree: true,
        });
    }

    // Run when DOM is ready
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
