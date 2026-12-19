// course-toc-sidebar.js
// Shows the course table of contents in the left column, below the timeline.
// Styles live in course-sidebars.css; colours and spacing come from dfe-tokens.css.

(async function () {
    "use strict";

    // COEX-003: do nothing while BetterE-class is enabled.
    const coex = await DefficaCoexReader.readCoex();
    if (coex.betterEclass === "enabled") return;

    // PAGE-002: running again must not add or wire anything twice.
    if (DefficaEclass.tocSidebarStarted) return;
    DefficaEclass.tocSidebarStarted = true;

    console.log("[Deffica] Course TOC sidebar initialized");

    let settings = {
        enableTocSidebar: true,
    };

    const settingsAPI = DefficaEclass.settings;
    const icons = DefficaEclass.icons;
    const getMaterialTypeIconName = DefficaEclass.getMaterialTypeIconName;
    const FLASH_MS = 1600;
    // Sections kept open around the one being read: the current section plus one on each side.
    const OPEN_WINDOW = 3;
    // The section being read is the last one whose top has passed this fraction of the viewport.
    const READING_LINE = 1 / 3;
    // Items the user opened or closed by hand; the scroll spy leaves them as they are.
    const userToggled = new WeakSet();

    settingsAPI.getSettings(["enableTocSidebar"]).then((items) => {
        settings = items;

        if (settings.enableTocSidebar) {
            if (document.readyState === "loading") {
                document.addEventListener("DOMContentLoaded", init);
            } else {
                init();
            }
        }
    });

    // Listen for settings changes
    settingsAPI.onSettingsChanged((changes) => {
        if (changes.enableTocSidebar) {
            settings.enableTocSidebar = changes.enableTocSidebar.newValue;

            // Reload the page to apply changes
            if (settings.enableTocSidebar) {
                location.reload();
            } else {
                // Remove sidebar if disabled
                const sidebar = document.getElementById("dfe-toc-sidebar");
                const hideOriginalStyles = document.getElementById("dfe-hide-original-toc");
                if (sidebar) sidebar.remove();
                if (hideOriginalStyles) hideOriginalStyles.remove();
            }
        }
    });

    function createElement(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text) element.textContent = text;
        return element;
    }

    function createIcon(name, className) {
        return icons ? icons.create(name, { size: 14, className }) : document.createTextNode("");
    }

    /**
     * Build the TOC block: a page-header title like e-class's own "タイムライン", optional
     * expand/collapse-all links, and the list container.
     * @param {string} title
     * @param {boolean} withExpandControls
     */
    function createSidebarShell(title, withExpandControls) {
        const sidebar = createElement("section", "dfe-scope dfe-toc");
        sidebar.id = "dfe-toc-sidebar";
        sidebar.setAttribute("aria-label", title);

        const header = createElement("div", "dfe-toc-sidebar-header");
        header.appendChild(createElement("h3", "page-header dfe-toc-sidebar-title", title));

        if (withExpandControls) {
            const controls = createElement("div", "dfe-toc-expand-controls");
            const expandAll = createElement("button", "dfe-toc-expand-all-btn", "すべて展開");
            const collapseAll = createElement("button", "dfe-toc-collapse-all-btn", "すべて閉じる");
            expandAll.type = "button";
            collapseAll.type = "button";
            controls.append(expandAll, collapseAll);
            header.appendChild(controls);
        }
        sidebar.appendChild(header);

        const content = createElement("div", "dfe-toc-sidebar-content");
        content.appendChild(createElement("ul", "dfe-toc-list"));
        sidebar.appendChild(content);
        return sidebar;
    }

    /**
     * Put the TOC at the end of the left column (after the timeline). Pages without that column
     * fall back to a panel fixed to the right edge.
     * @param {HTMLElement} sidebar
     */
    function placeSidebar(sidebar) {
        const column = document.querySelector(".col-sm-4.col-md-3");
        if (column) {
            column.appendChild(sidebar);
        } else {
            sidebar.classList.add("dfe-is-floating");
            document.body.appendChild(sidebar);
        }
    }

    /**
     * Read one e-class material row.
     * @param {Element} material - .list-group-item
     */
    function readMaterial(material) {
        const titleElement = material.querySelector("h4");
        if (!titleElement) return null;

        const hasLink = !!titleElement.querySelector("a");
        const isNew = !!titleElement.querySelector(".cl-contentsList_new");
        // Materials never opened have no "利用回数" (use count) line
        const isUnread = hasLink && !material.textContent.includes("利用回数");
        const categoryLabel = material.querySelector(".cl-contentsList_categoryLabel");
        const materialType = categoryLabel ? categoryLabel.textContent.trim() : "";

        let title = titleElement.textContent.trim();
        if (isNew && title.startsWith("New")) {
            title = title.replace(/^New\s*/, "").trim();
        }
        return { element: material, hasLink, isNew, isUnread, materialType, title };
    }

    function flash(element) {
        element.classList.add("dfe-flash");
        setTimeout(() => element.classList.remove("dfe-flash"), FLASH_MS);
    }

    /**
     * Build the sidebar link for a material. Locked materials stay readable but inert.
     * @param {ReturnType<typeof readMaterial>} material
     * @param {string} className - "dfe-toc-link" (flat list) or "dfe-toc-sublink" (inside a section)
     * @param {() => void} onActivate
     */
    function createMaterialLink(material, className, onActivate) {
        const link = createElement("a", className);
        link.href = "javascript:void(0)";

        const typeIcon = createIcon(
            getMaterialTypeIconName ? getMaterialTypeIconName(material.materialType) : "file",
            "dfe-toc-type-icon",
        );
        if (material.materialType && typeIcon.setAttribute) {
            typeIcon.setAttribute("aria-hidden", "false");
            typeIcon.setAttribute("role", "img");
            typeIcon.setAttribute("aria-label", material.materialType);
        }
        link.appendChild(typeIcon);

        const titleSpan = createElement("span", "dfe-toc-title", material.title);
        link.appendChild(titleSpan);

        if (material.isUnread) {
            const unreadDot = createElement("span", "dfe-unread-dot");
            unreadDot.title = "未読";
            unreadDot.setAttribute("role", "img");
            unreadDot.setAttribute("aria-label", "未読");
            link.appendChild(unreadDot);
        }
        if (material.isNew) {
            link.appendChild(createElement("span", "dfe-new-badge", "New"));
        }

        if (material.hasLink) {
            link.addEventListener("click", (event) => {
                event.preventDefault();
                material.element.scrollIntoView({ behavior: "smooth", block: "center" });
                flash(material.element);
                onActivate(link);
            });
        } else {
            link.classList.add("dfe-locked");
            link.setAttribute("aria-disabled", "true");
            link.title = "現在は利用できません";
            link.appendChild(createIcon("lock", "dfe-toc-lock-icon"));
            link.addEventListener("click", (event) => event.preventDefault());
        }
        return link;
    }

    function init() {
        // Find the TOC list in the modal
        const tocList = document.querySelector("ul.cm-sideNav_folders");

        if (!tocList) {
            return;
        }

        // Check if TOC is empty
        const tocItems = tocList.querySelectorAll("li");
        if (tocItems.length === 0) {
            createFlatSidebar();
            return;
        }

        const sidebar = createSidebarShell("目次", true);
        const newList = sidebar.querySelector(".dfe-toc-list");

        tocList.querySelectorAll("li").forEach((item) => {
            const link = item.querySelector("a");
            if (!link) return;

            const newItem = createElement("li", "dfe-toc-item");
            const header = createElement("div", "dfe-toc-item-header");
            const newLink = createElement("a", "dfe-toc-link", link.textContent);
            newLink.href = "javascript:void(0)";

            const onclickMatch = link.getAttribute("href").match(/switchQuestion\('([^']+)'\)/);
            if (!onclickMatch) {
                header.appendChild(newLink);
                newItem.appendChild(header);
                newList.appendChild(newItem);
                return;
            }

            const targetId = onclickMatch[1];
            const subListResult = createSubItems(targetId);

            if (!subListResult) {
                // No sub-items, just add the link
                newLink.addEventListener("click", (e) => {
                    e.preventDefault();
                    const targetElement = document.getElementById(targetId.replace("#", ""));
                    if (targetElement) {
                        targetElement.scrollIntoView({ behavior: "smooth", block: "start" });
                        sidebar.querySelectorAll(".dfe-toc-link").forEach((l) => l.classList.remove("dfe-active"));
                        newLink.classList.add("dfe-active");
                    }
                });
                header.appendChild(newLink);
                newItem.appendChild(header);
                newList.appendChild(newItem);
                return;
            }

            const { subList, hasNew, allLocked } = subListResult;
            const subListId = `dfe-toc-${targetId.replace(/[^\w-]/g, "")}`;
            subList.id = subListId;

            const toggleBtn = createElement("button", "dfe-toc-toggle");
            toggleBtn.type = "button";
            toggleBtn.setAttribute("aria-expanded", "false");
            toggleBtn.setAttribute("aria-controls", subListId);
            toggleBtn.setAttribute("aria-label", `${link.textContent.trim()}の教材を表示`);
            toggleBtn.appendChild(createIcon("chevronRight"));

            // Quiet status: "available" is the normal case and shows nothing.
            const status = createElement("span", "dfe-toc-status");
            if (hasNew) status.appendChild(createElement("span", "dfe-new-badge", "New"));
            if (allLocked) {
                newItem.classList.add("dfe-locked");
                const lock = createIcon("lock", "dfe-toc-lock-icon");
                if (lock.setAttribute) {
                    lock.setAttribute("aria-hidden", "false");
                    lock.setAttribute("role", "img");
                    lock.setAttribute("aria-label", "すべての教材が利用できません");
                }
                status.appendChild(lock);
                status.title = "すべての教材が利用できません";
            }

            header.append(toggleBtn, newLink, status);
            newItem.append(header, subList);

            toggleBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                userToggled.add(newItem);
                setItemExpanded(newItem, !newItem.classList.contains("dfe-expanded"));
            });
            newLink.addEventListener("click", (e) => {
                e.preventDefault();
                userToggled.add(newItem);
                setItemExpanded(newItem, !newItem.classList.contains("dfe-expanded"));
            });

            newList.appendChild(newItem);
        });

        placeSidebar(sidebar);

        // Setup scroll spy to highlight active section
        setupScrollSpy(sidebar);

        sidebar.querySelector(".dfe-toc-expand-all-btn").addEventListener("click", () => {
            sidebar.querySelectorAll(".dfe-toc-item").forEach((item) => {
                userToggled.add(item);
                setItemExpanded(item, true);
            });
        });
        sidebar.querySelector(".dfe-toc-collapse-all-btn").addEventListener("click", () => {
            sidebar.querySelectorAll(".dfe-toc-item").forEach((item) => {
                userToggled.add(item);
                setItemExpanded(item, false);
            });
        });

        // Hide the original TOC modal button
        hideOriginalToc();
    }

    // Expand or collapse a TOC item, animating its sub-list to its full height
    function setItemExpanded(item, expanded) {
        if (item.classList.contains("dfe-expanded") === expanded) return;
        item.classList.toggle("dfe-expanded", expanded);

        const toggle = item.querySelector(".dfe-toc-toggle");
        if (toggle) toggle.setAttribute("aria-expanded", String(expanded));

        const subList = item.querySelector(".dfe-toc-sublist");
        if (!subList) return;
        const { expand, collapse } = DefficaEclass.expandTransition;
        if (expanded) {
            expand(subList);
        } else {
            collapse(subList);
        }
    }

    function setupScrollSpy(sidebar) {
        // Get all sections on the page
        const sections = document.querySelectorAll("section.panel-default[id]");
        if (sections.length === 0) return;

        // Build a map of section IDs to TOC items
        const sectionMap = new Map();
        const tocItems = sidebar.querySelectorAll(".dfe-toc-item");

        tocItems.forEach((item) => {
            const tocLink = item.querySelector(".dfe-toc-link");
            if (tocLink) {
                // Try to find section ID from the original TOC structure
                const tocText = tocLink.textContent.trim();
                sections.forEach((section) => {
                    const sectionTitle = section.querySelector(".panel-title");
                    if (sectionTitle && sectionTitle.textContent.trim() === tocText) {
                        sectionMap.set(section.id, item);
                    }
                });
            }
        });

        // TOC items in page order, each with the section it points to.
        const entries = Array.from(sections)
            .map((section) => ({ section, item: sectionMap.get(section.id) }))
            .filter(({ item }) => item);
        if (entries.length === 0) return;

        let isScrolling = false;
        let currentIndex = -1;

        function findCurrentIndex() {
            // At the bottom of the page the last sections may never reach the reading line.
            if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2)
                return entries.length - 1;
            const line = window.innerHeight * READING_LINE;
            let index = 0;
            entries.forEach(({ section }, i) => {
                if (section.getBoundingClientRect().top <= line) index = i;
            });
            return index;
        }

        // Keep the window of open items fully inside the list, so three stay open at the ends too.
        function openRange(index) {
            const size = Math.min(OPEN_WINDOW, entries.length);
            const start = Math.max(0, Math.min(index - Math.floor(size / 2), entries.length - size));
            return [start, start + size - 1];
        }

        // Scroll only the sidebar's own column, never the page, to keep the current item visible.
        function revealInSidebar(item) {
            const column = sidebar.closest(".col-sm-4.col-md-3");
            if (!column || column.scrollHeight <= column.clientHeight) return;
            const header = item.querySelector(".dfe-toc-item-header") || item;
            const itemRect = header.getBoundingClientRect();
            const columnRect = column.getBoundingClientRect();
            if (itemRect.top < columnRect.top) column.scrollTop -= columnRect.top - itemRect.top + 8;
            else if (itemRect.bottom > columnRect.bottom) column.scrollTop += itemRect.bottom - columnRect.bottom + 8;
        }

        function updateActiveSection() {
            if (isScrolling) return;
            const index = findCurrentIndex();
            if (index === currentIndex) return;
            currentIndex = index;

            const [start, end] = openRange(index);
            entries.forEach(({ item }, i) => {
                item.classList.toggle("dfe-active-section", i === index);
                if (!userToggled.has(item)) setItemExpanded(item, i >= start && i <= end);
            });
            revealInSidebar(entries[index].item);
        }

        // Update at most once per frame while scrolling, not only after scrolling stops.
        let frame = 0;
        window.addEventListener(
            "scroll",
            () => {
                if (frame) return;
                frame = requestAnimationFrame(() => {
                    frame = 0;
                    updateActiveSection();
                });
            },
            { passive: true },
        );

        // Initial update
        updateActiveSection();

        // Prevent scroll spy during manual navigation
        sidebar.querySelectorAll(".dfe-toc-link, .dfe-toc-sublink").forEach((link) => {
            link.addEventListener("click", () => {
                isScrolling = true;
                setTimeout(() => {
                    isScrolling = false;
                    updateActiveSection();
                }, 1000);
            });
        });
    }

    function createFlatSidebar() {
        // Find all materials directly on the page (no parent sections)
        const materials = Array.from(document.querySelectorAll("section.panel-default .list-group-item"))
            .map(readMaterial)
            .filter(Boolean);
        if (materials.length === 0) {
            return;
        }

        const sidebar = createSidebarShell("教材一覧", false);
        const list = sidebar.querySelector(".dfe-toc-list");
        list.classList.add("dfe-flat-list");

        materials.forEach((material) => {
            const item = createElement("li", "dfe-toc-item");
            item.appendChild(
                createMaterialLink(material, "dfe-toc-link", (link) => {
                    sidebar.querySelectorAll(".dfe-toc-link").forEach((l) => l.classList.remove("dfe-active"));
                    link.classList.add("dfe-active");
                }),
            );
            list.appendChild(item);
        });

        placeSidebar(sidebar);

        // Hide the original TOC modal button
        hideOriginalToc();
    }

    function createSubItems(sectionId) {
        // Remove the # prefix and use getElementById instead of escaping the selector
        const section = document.getElementById(sectionId.replace("#", ""));
        if (!section) return null;

        const materials = Array.from(section.querySelectorAll(".list-group-item")).map(readMaterial).filter(Boolean);
        if (materials.length === 0) return null;

        const subList = createElement("ul", "dfe-toc-sublist");
        materials.forEach((material) => {
            const subItem = createElement("li", "dfe-toc-subitem");
            subItem.appendChild(
                createMaterialLink(material, "dfe-toc-sublink", (link) => {
                    document
                        .querySelectorAll("#dfe-toc-sidebar .dfe-toc-sublink")
                        .forEach((l) => l.classList.remove("dfe-active"));
                    link.classList.add("dfe-active");
                }),
            );
            subList.appendChild(subItem);
        });

        return {
            subList,
            hasNew: materials.some((material) => material.isNew),
            allLocked: materials.every((material) => !material.hasLink),
        };
    }

    function hideOriginalToc() {
        const hideStyle = document.createElement("style");
        hideStyle.id = "dfe-hide-original-toc";
        hideStyle.textContent = `
      /* Hide all original TOC lists */
      ul.cm-sideNav_folders {
        display: none !important;
      }

      /* Hide the original TOC modal button */
      button[data-target="#labelModal"],
      .modalBtn[data-target="#labelModal"] {
        display: none !important;
      }

      /* Hide the label modal itself */
      #labelModal {
        display: none !important;
      }

      /* Hide the parent container of the TOC if it becomes empty */
      .cm-sideNav_folders:empty {
        display: none !important;
      }
    `;
        document.head.appendChild(hideStyle);
    }
})();
