// FILE-004: opens attachment links in a new tab instead of e-class's small popup window.
(async function () {
    "use strict";

    // COEX-003: do nothing while BetterE-class is enabled.
    const coex = await DefficaCoexReader.readCoex();
    if (coex.betterEclass === "enabled") return;

    // Debug mode - loaded from settings
    let DEBUG = false;

    let settings = {
        enableAttachmentTab: true,
    };
    const settingsAPI = DefficaEclass.settings;

    // Load settings
    settingsAPI.getSettings(["enableAttachmentTab", "debugMode"]).then((result) => {
        try {
            settings.enableAttachmentTab = result.enableAttachmentTab;
            DEBUG = result.debugMode;

            init();
        } catch (error) {
            console.error("Failed to load attachment settings:", error);
        }
    });

    settingsAPI.onSettingsChanged((changes) => {
        if (changes.debugMode) DEBUG = changes.debugMode.newValue;
    });

    function init() {
        // Wait for page to load
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", () => {
                setTimeout(processAttachments, 100);
            });
        } else {
            setTimeout(processAttachments, 100);
        }
    }

    function processAttachments() {
        // Find all attachment links (type 1: with filedownload onclick)
        const attachmentLinks = document.querySelectorAll('a[onclick*="filedownload"]');

        attachmentLinks.forEach((link) => {
            try {
                const href = link.getAttribute("href");
                const onclickAttr = link.getAttribute("onclick");

                if (!href || !onclickAttr) return;

                // Prevent popup window from opening
                if (settings.enableAttachmentTab) {
                    // Add click event listener to prevent default popup behavior
                    link.addEventListener(
                        "click",
                        function (e) {
                            e.preventDefault();
                            e.stopPropagation();
                            // Open in new tab directly
                            window.open(href, "_blank", "noopener,noreferrer");
                        },
                        true,
                    ); // Use capture phase to intercept before onclick

                    // Also remove onclick attribute as backup
                    link.removeAttribute("onclick");
                }
            } catch (error) {
                console.error("Error processing attachment link:", error);
            }
        });
    }
})();
