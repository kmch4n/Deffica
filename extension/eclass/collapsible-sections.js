// Make sections collapsible on the course list page
(function makeCollapsibleSections() {
    const LEGACY_STORAGE_KEY = "betterEclassCollapsedSections";
    const STATE_KEY = "collapsedSections";
    const uiState = window.BetterEclassUtils.uiState;
    let collapsedState = {};

    async function loadCollapsedState() {
        try {
            const saved = await uiState.migrateFromLocalStorage(LEGACY_STORAGE_KEY, STATE_KEY, {});
            collapsedState = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
            return collapsedState;
        } catch (error) {
            console.error("Failed to load collapsed state:", error);
            return {};
        }
    }

    function saveCollapsedState(sectionId, isCollapsed) {
        collapsedState[sectionId] = isCollapsed;
        uiState.setState(STATE_KEY, collapsedState).catch((error) => {
            console.error("Failed to save collapsed state:", error);
        });
    }

    // Turn the heading's contents into a disclosure button with the shared chevron
    // (same look as the course page's timeline heading; styles in bec-controls.css).
    function createToggleButton(headerElement, contentElement) {
        const icons = window.BetterEclassUtils.icons;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "bec-heading-toggle betterEclass-collapse-toggle";
        if (contentElement.id) button.setAttribute("aria-controls", contentElement.id);
        if (icons) button.appendChild(icons.create("chevronRight", { size: 14, className: "bec-heading-chevron" }));
        const label = document.createElement("span");
        label.append(...headerElement.childNodes);
        button.appendChild(label);
        headerElement.appendChild(button);
        return button;
    }

    function setExpanded(headerElement, button, expanded) {
        button.setAttribute("aria-expanded", String(expanded));
        headerElement.classList.toggle("is-collapsed", !expanded);
    }

    // Make a section collapsible
    function makeCollapsible(sectionId, headerElement, contentElement) {
        if (!headerElement || !contentElement) {
            return;
        }

        // Check if already made collapsible
        if (headerElement.classList.contains("betterEclass-collapsible-header")) {
            return;
        }

        const isCollapsed = collapsedState[sectionId] === true;

        contentElement.id = contentElement.id || `betterEclass-section-${sectionId}`;
        contentElement.classList.add("betterEclass-collapsible-content");
        headerElement.classList.add("bec-scope", "bec-collapsible-heading", "betterEclass-collapsible-header");
        const toggleButton = createToggleButton(headerElement, contentElement);
        setExpanded(headerElement, toggleButton, !isCollapsed);

        // Expanded content has no height limit, so content that grows later is never clipped
        if (isCollapsed) {
            contentElement.classList.add("collapsed");
            // An explicit start height lets the first expand animate
            contentElement.style.maxHeight = "0px";
        }

        toggleButton.addEventListener("click", () => {
            const { expand, collapse } = window.BetterEclassUtils.expandTransition;
            const isCurrentlyCollapsed = contentElement.classList.contains("collapsed");

            if (isCurrentlyCollapsed) {
                // Expand - remove collapsed class first to get correct scrollHeight
                contentElement.classList.remove("collapsed");
                expand(contentElement);
                saveCollapsedState(sectionId, false);
            } else {
                collapse(contentElement);
                contentElement.classList.add("collapsed");
                saveCollapsedState(sectionId, true);
            }
            setExpanded(headerElement, toggleButton, isCurrentlyCollapsed);
        });
    }

    // Make admin notices collapsible
    function makeAdminNoticesCollapsible() {
        const container = document.getElementById("UserTopInfo");
        if (!container) return;

        const h4 = container.querySelector("h4.page-header");
        const newsDiv = container.querySelector("#NewestInformations");

        if (h4 && newsDiv) {
            // Check if already wrapped
            if (newsDiv.parentElement.classList.contains("betterEclass-admin-notices-wrapper")) {
                return;
            }

            // Get the paragraph after newsDiv too
            const nextP = newsDiv.nextElementSibling;

            // Wrap content in a container
            const wrapper = document.createElement("div");
            wrapper.className = "betterEclass-admin-notices-wrapper";

            newsDiv.parentNode.insertBefore(wrapper, newsDiv);
            wrapper.appendChild(newsDiv);
            if (nextP && nextP.tagName === "P") {
                wrapper.appendChild(nextP);
            }

            makeCollapsible("adminNotices", h4, wrapper);
        }
    }

    // Make course schedule collapsible
    function makeCourseScheduleCollapsible() {
        const header = document.querySelector("h3.page-header");

        if (header && header.textContent.includes("参加している科目")) {
            // Check if already made collapsible
            if (header.classList.contains("betterEclass-collapsible-header")) {
                return;
            }

            // Find the next elements (form and schedule table)
            let contentElements = [];
            let nextElement = header.nextElementSibling;

            // Collect elements until the next h3 or end
            while (nextElement && nextElement.tagName !== "H3" && nextElement.tagName !== "H2") {
                contentElements.push(nextElement);
                nextElement = nextElement.nextElementSibling;
            }

            if (contentElements.length > 0) {
                // Wrap all content in a container
                const wrapper = document.createElement("div");
                wrapper.className = "betterEclass-course-schedule-wrapper";

                contentElements[0].parentNode.insertBefore(wrapper, contentElements[0]);
                contentElements.forEach((el) => wrapper.appendChild(el));

                makeCollapsible("courseSchedule", header, wrapper);
            }
        }
    }

    // Make "other courses" collapsible
    function makeOtherCoursesCollapsible() {
        // Find all h4 elements with "その他の科目" (not limited to sidebar)
        const headers = document.querySelectorAll("h4");

        headers.forEach((header) => {
            if (header.textContent.includes("その他の科目")) {
                // Check if already made collapsible
                if (header.classList.contains("betterEclass-collapsible-header")) {
                    return;
                }

                // Find the next elements (input, br, and div)
                let contentElements = [];
                let nextElement = header.nextElementSibling;

                // Collect the search input and courses list
                while (nextElement && contentElements.length < 3) {
                    if (
                        nextElement.tagName === "INPUT" ||
                        nextElement.tagName === "BR" ||
                        nextElement.tagName === "DIV"
                    ) {
                        contentElements.push(nextElement);

                        // Stop after finding the main courses div
                        if (nextElement.tagName === "DIV" && nextElement.id === "courses_list_left") {
                            break;
                        }
                    }
                    nextElement = nextElement.nextElementSibling;
                }

                if (contentElements.length > 0) {
                    // Wrap all content in a container
                    const wrapper = document.createElement("div");
                    wrapper.className = "betterEclass-other-courses-wrapper";

                    contentElements[0].parentNode.insertBefore(wrapper, contentElements[0]);
                    contentElements.forEach((el) => wrapper.appendChild(el));

                    makeCollapsible("otherCourses", header, wrapper);
                }
            }
        });
    }

    // Make semester filter collapsible
    function makeSemesterFilterCollapsible() {
        const headers = document.querySelectorAll("h4");

        headers.forEach((header) => {
            if (header.textContent.includes("表示する学期")) {
                // Check if already made collapsible
                if (header.classList.contains("betterEclass-collapsible-header")) {
                    return;
                }

                // Find the next div element
                const nextDiv = header.nextElementSibling;

                if (nextDiv && nextDiv.tagName === "DIV") {
                    makeCollapsible("semesterFilter", header, nextDiv);
                }
            }
        });
    }

    // Initialize
    async function init() {
        await loadCollapsedState();

        // Wait for DOM to be ready
        setTimeout(() => {
            makeAdminNoticesCollapsible();
            makeCourseScheduleCollapsible();
            makeOtherCoursesCollapsible();
            makeSemesterFilterCollapsible();
        }, 500);
    }

    // Run when DOM is ready
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            void init();
        });
    } else {
        void init();
    }
})();
