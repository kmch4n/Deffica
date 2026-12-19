(function () {
    "use strict";

    const settingsAPI = DefficaEclass.settings;
    let DEBUG = false;
    let pendingStyleFixFrame = null;
    let styleScanCount = 0;
    let darkModeActive = false;
    // Element -> Map(attribute name -> { original, written }) for every attribute dark mode rewrote
    const trackedAttributes = new Map();

    const DARK_COLORS = {
        bg: {
            primary: "#0d1117",
            secondary: "#161b22",
            tertiary: "#21262d",
            hover: "#30363d",
        },
        text: {
            primary: "#c9d1d9",
            secondary: "#8b949e",
            link: "#58a6ff",
            linkVisited: "#a371f7",
        },
        border: {
            primary: "#30363d",
            secondary: "#21262d",
        },
        accent: {
            blue: "#58a6ff",
            red: "#ff7b72",
            green: "#7ee787",
            yellow: "#d29922",
            orange: "#ffa657",
        },
    };

    // LOOK-002: every rule is conditioned on html.dfe-dark, and :where() adds no specificity, so the same
    // rules win as before. Scrollbar and inline style rules are written twice (descendant and self) so they
    // still reach the html element and its scrollbar.
    function createDarkModeStyles() {
        const style = document.createElement("style");
        style.id = "dfe-dark-mode";
        style.textContent = `
      /* Base elements */
      html:where(.dfe-dark),
      :where(html.dfe-dark) body {
        background-color: ${DARK_COLORS.bg.primary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Links - GitHub style with subtle underline for accessibility */
      /* .dfe-scope UI is themed through dfe-tokens.css instead */
      :where(html.dfe-dark) a:not(.dfe-scope *),
      :where(html.dfe-dark) a:link:not(.dfe-scope *),
      :where(html.dfe-dark) a:visited:not(.dfe-scope *) {
        color: ${DARK_COLORS.text.primary} !important;
        text-decoration: none !important;
        border-bottom: 1px dotted ${DARK_COLORS.text.secondary} !important;
        transition: all 0.2s ease !important;
      }
      :where(html.dfe-dark) a:hover:not(.dfe-scope *),
      :where(html.dfe-dark) a:focus:not(.dfe-scope *),
      :where(html.dfe-dark) a:active:not(.dfe-scope *) {
        color: ${DARK_COLORS.accent.blue} !important;
        border-bottom-style: solid !important;
        border-bottom-color: ${DARK_COLORS.accent.blue} !important;
      }

      /* Remove underline from navigation links */
      :where(html.dfe-dark) .navbar a,
      :where(html.dfe-dark) .nav a,
      :where(html.dfe-dark) .breadcrumb a {
        border-bottom: none !important;
      }

      /* Tables */
      :where(html.dfe-dark) table {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) table td,
      :where(html.dfe-dark) table th {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) table tr:hover td {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
      }

      /* Panels and cards */
      :where(html.dfe-dark) .panel,
      :where(html.dfe-dark) .panel-default,
      :where(html.dfe-dark) .panel-body,
      :where(html.dfe-dark) .panel-heading {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Navbar - dark theme with subtle accent */
      :where(html.dfe-dark) .navbar-default {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .navbar-default .navbar-brand {
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .navbar-default .navbar-brand a {
        color: ${DARK_COLORS.accent.blue} !important;
        font-weight: 600 !important;
      }
      :where(html.dfe-dark) .navbar-default .navbar-nav > li > a {
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .navbar-default .navbar-nav > li > a:hover,
      :where(html.dfe-dark) .navbar-default .navbar-nav > li > a:focus {
        background-color: ${DARK_COLORS.bg.hover} !important;
        color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) .navbar-default .navbar-nav > .active > a,
      :where(html.dfe-dark) .navbar-default .navbar-nav > .active > a:hover,
      :where(html.dfe-dark) .navbar-default .navbar-nav > .active > a:focus {
        background-color: ${DARK_COLORS.bg.hover} !important;
        color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) .navbar-toggle {
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .navbar-toggle .icon-bar {
        background-color: ${DARK_COLORS.text.primary} !important;
      }

      /* Navbar dropdown menus */
      :where(html.dfe-dark) .navbar .dropdown-menu {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .navbar .dropdown-menu > li > a {
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .navbar .dropdown-menu > li > a:hover,
      :where(html.dfe-dark) .navbar .dropdown-menu > li > a:focus {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) .navbar .dropdown-menu .divider {
        background-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Footer */
      :where(html.dfe-dark) footer,
      :where(html.dfe-dark) .ft-footer {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
        color: ${DARK_COLORS.text.secondary} !important;
      }
      :where(html.dfe-dark) .ft-footer_message {
        color: ${DARK_COLORS.text.secondary} !important;
      }

      /* Information boxes */
      :where(html.dfe-dark) .info-list li,
      :where(html.dfe-dark) .infopkg {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Course tree */
      :where(html.dfe-dark) .courseTree,
      :where(html.dfe-dark) .courseTree li,
      :where(html.dfe-dark) .courseLevelOne,
      :where(html.dfe-dark) .courseLevelOne li,
      :where(html.dfe-dark) .courseLevelTwo,
      :where(html.dfe-dark) .courseLevelTwo li {
        background-color: transparent !important;
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Inputs and textareas */
      :where(html.dfe-dark) input[type="text"],
      :where(html.dfe-dark) input[type="password"],
      :where(html.dfe-dark) input[type="email"],
      :where(html.dfe-dark) input[type="number"],
      :where(html.dfe-dark) input[type="search"],
      :where(html.dfe-dark) textarea,
      :where(html.dfe-dark) select {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) input::placeholder,
      :where(html.dfe-dark) textarea::placeholder {
        color: ${DARK_COLORS.text.secondary} !important;
      }

      /* Buttons */
      :where(html.dfe-dark) .btn:not(.dfe-scope *),
      :where(html.dfe-dark) button:not(.dfe-scope *) {
        background-color: ${DARK_COLORS.bg.hover} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .btn:hover:not(.dfe-scope *),
      :where(html.dfe-dark) button:hover:not(.dfe-scope *) {
        background-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .btn-primary {
        background-color: ${DARK_COLORS.accent.blue} !important;
        border-color: ${DARK_COLORS.accent.blue} !important;
        color: #0d1117 !important;
      }
      :where(html.dfe-dark) .btn-primary:hover {
        background-color: #479de8 !important;
      }

      /* Alerts */
      :where(html.dfe-dark) .alert {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .alert-info {
        background-color: rgba(88, 166, 255, 0.1) !important;
        border-color: ${DARK_COLORS.accent.blue} !important;
        color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) .alert-warning {
        background-color: rgba(210, 153, 34, 0.1) !important;
        border-color: ${DARK_COLORS.accent.yellow} !important;
        color: ${DARK_COLORS.accent.yellow} !important;
      }
      :where(html.dfe-dark) .alert-danger {
        background-color: rgba(255, 123, 114, 0.1) !important;
        border-color: ${DARK_COLORS.accent.red} !important;
        color: ${DARK_COLORS.accent.red} !important;
      }

      /* Modals */
      :where(html.dfe-dark) .modal,
      :where(html.dfe-dark) .modal-dialog,
      :where(html.dfe-dark) .modal-content {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .modal-header,
      :where(html.dfe-dark) .modal-body,
      :where(html.dfe-dark) .modal-footer {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .modal-title {
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .modal-backdrop {
        background-color: #000000 !important;
      }

      /* Breadcrumbs */
      :where(html.dfe-dark) .breadcrumb {
        background-color: ${DARK_COLORS.bg.secondary} !important;
      }

      /* Schedule table */
      :where(html.dfe-dark) .schedule-table td {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Side blocks */
      :where(html.dfe-dark) .side_block,
      :where(html.dfe-dark) .sideblock,
      :where(html.dfe-dark) .side-block {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Deadline warning - keep red emphasis (the highlight chip is themed through dfe-tokens.css) */
      :where(html.dfe-dark) .course-contents-info:not(.dfe-deadline-chip) {
        color: ${DARK_COLORS.accent.red} !important;
        font-weight: bold !important;
        background-color: rgba(255, 123, 114, 0.15) !important;
        border: 1px solid ${DARK_COLORS.accent.red} !important;
      }

      /* List groups */
      :where(html.dfe-dark) .list-group-item {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Wells */
      :where(html.dfe-dark) .well {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Course tree titles and backgrounds */
      :where(html.dfe-dark) .courseTree-levelTitle {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .courseLevelTwo li .title {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .courseLevelTwo li h5 {
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .courseList li {
        background-color: ${DARK_COLORS.bg.secondary} !important;
      }

      /* Course links and info */
      :where(html.dfe-dark) .course-title a,
      :where(html.dfe-dark) .course-data-box-normal a {
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .course-title a:hover,
      :where(html.dfe-dark) .course-data-box-normal a:hover {
        color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) .course-info,
      :where(html.dfe-dark) .course-memo,
      :where(html.dfe-dark) .course-message {
        color: ${DARK_COLORS.text.secondary} !important;
      }

      /* Side block titles */
      :where(html.dfe-dark) .side-block-title,
      :where(html.dfe-dark) #UserTopInfo .page-header {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Schedule table enhancements */
      :where(html.dfe-dark) .schedule-table thead td,
      :where(html.dfe-dark) .schedule-table thead th {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .schedule-table thead th.active {
        color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) .schedule-table tbody td {
        background-color: ${DARK_COLORS.bg.secondary} !important;
      }
      :where(html.dfe-dark) .schedule-table tbody td.active {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
      }
      :where(html.dfe-dark) .schedule-table tbody td.blank,
      :where(html.dfe-dark) .schedule-table tbody td.active-blank {
        background-color: ${DARK_COLORS.bg.primary} !important;
      }
      :where(html.dfe-dark) .schedule-table-class_order {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Schedule list for mobile */
      :where(html.dfe-dark) .schedule-list .class-order {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .list-group-label-item {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Admin notices section */
      :where(html.dfe-dark) #UserTopInfo,
      :where(html.dfe-dark) #NewestInformations,
      :where(html.dfe-dark) #AjaxInfoBox,
      :where(html.dfe-dark) .infopkg {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) #UserTopInfo .page-header {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Info list */
      :where(html.dfe-dark) .info-list,
      :where(html.dfe-dark) .info-list li {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .info-list li.head {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .info-list li.odd,
      :where(html.dfe-dark) .info-list li.eve {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .info-list .exhibitionInfo {
        color: ${DARK_COLORS.text.secondary} !important;
      }
      :where(html.dfe-dark) .info-list a {
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .info-list a:hover {
        color: ${DARK_COLORS.accent.blue} !important;
      }

      /* Dropdown menus */
      :where(html.dfe-dark) .dropdown-menu {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .dropdown-menu > li > a {
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .dropdown-menu > li > a:hover,
      :where(html.dfe-dark) .dropdown-menu > li > a:focus {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) .dropdown-menu .divider {
        background-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Fix white backgrounds from inline styles */
      :where(html.dfe-dark) [style*="background: #fff"],
      :where(html.dfe-dark)[style*="background: #fff"],
      :where(html.dfe-dark) [style*="background: #ffffff"],
      :where(html.dfe-dark)[style*="background: #ffffff"],
      :where(html.dfe-dark) [style*="background-color: #fff"],
      :where(html.dfe-dark)[style*="background-color: #fff"],
      :where(html.dfe-dark) [style*="background-color: #ffffff"],
      :where(html.dfe-dark)[style*="background-color: #ffffff"],
      :where(html.dfe-dark) [style*="background-color: white"],
      :where(html.dfe-dark)[style*="background-color: white"],
      :where(html.dfe-dark) [style*="background: white"],
      :where(html.dfe-dark)[style*="background: white"] {
        background-color: ${DARK_COLORS.bg.secondary} !important;
      }

      /* Fix specific inline background colors */
      :where(html.dfe-dark) [style*="background-color: #eaf4fc"],
      :where(html.dfe-dark)[style*="background-color: #eaf4fc"],
      :where(html.dfe-dark) [style*="background-color: #f8f8f8"],
      :where(html.dfe-dark)[style*="background-color: #f8f8f8"],
      :where(html.dfe-dark) [style*="background-color: #f9f9f9"],
      :where(html.dfe-dark)[style*="background-color: #f9f9f9"],
      :where(html.dfe-dark) [style*="background-color: #f7f7f7"],
      :where(html.dfe-dark)[style*="background-color: #f7f7f7"],
      :where(html.dfe-dark) [style*="background-color: #f0f0f0"],
      :where(html.dfe-dark)[style*="background-color: #f0f0f0"] {
        background-color: ${DARK_COLORS.bg.secondary} !important;
      }

      /* Fix white borders from inline styles */
      :where(html.dfe-dark) [style*="border: solid #fff"],
      :where(html.dfe-dark)[style*="border: solid #fff"],
      :where(html.dfe-dark) [style*="border: solid #ffffff"],
      :where(html.dfe-dark)[style*="border: solid #ffffff"],
      :where(html.dfe-dark) [style*="border-color: #fff"],
      :where(html.dfe-dark)[style*="border-color: #fff"],
      :where(html.dfe-dark) [style*="border-color: #ffffff"],
      :where(html.dfe-dark)[style*="border-color: #ffffff"],
      :where(html.dfe-dark) [style*="border-color: white"],
      :where(html.dfe-dark)[style*="border-color: white"] {
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* HTML table attributes */
      :where(html.dfe-dark) table[bordercolor="#ffffff"],
      :where(html.dfe-dark) table[bordercolor="#fff"],
      :where(html.dfe-dark) table[bordercolor="white"] {
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) table[bgcolor="#ffffff"],
      :where(html.dfe-dark) table[bgcolor="#fff"],
      :where(html.dfe-dark) table[bgcolor="white"],
      :where(html.dfe-dark) td[bgcolor="#ffffff"],
      :where(html.dfe-dark) td[bgcolor="#fff"],
      :where(html.dfe-dark) td[bgcolor="white"],
      :where(html.dfe-dark) tr[bgcolor="#ffffff"],
      :where(html.dfe-dark) tr[bgcolor="#fff"],
      :where(html.dfe-dark) tr[bgcolor="white"] {
        background-color: ${DARK_COLORS.bg.secondary} !important;
      }

      /* Images and icons - ensure they remain visible */
      :where(html.dfe-dark) img {
        opacity: 0.9;
      }

      /* Code blocks */
      :where(html.dfe-dark) pre,
      :where(html.dfe-dark) code {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Scrollbars */
      :where(html.dfe-dark) ::-webkit-scrollbar,
      :where(html.dfe-dark)::-webkit-scrollbar {
        width: 12px;
        height: 12px;
      }
      :where(html.dfe-dark) ::-webkit-scrollbar-track,
      :where(html.dfe-dark)::-webkit-scrollbar-track {
        background: ${DARK_COLORS.bg.primary};
      }
      :where(html.dfe-dark) ::-webkit-scrollbar-thumb,
      :where(html.dfe-dark)::-webkit-scrollbar-thumb {
        background: ${DARK_COLORS.bg.hover};
        border-radius: 6px;
      }
      :where(html.dfe-dark) ::-webkit-scrollbar-thumb:hover,
      :where(html.dfe-dark)::-webkit-scrollbar-thumb:hover {
        background: ${DARK_COLORS.border.primary};
      }

      /* Timeline (course.php specific) */
      :where(html.dfe-dark) .timeline-action {
        background-color: transparent !important;
      }
      :where(html.dfe-dark) .timeline-messages {
        background-color: transparent !important;
      }
      :where(html.dfe-dark) .timeline-post-form {
        background-color: ${DARK_COLORS.bg.secondary} !important;
      }

      /* Tab navigation */
      :where(html.dfe-dark) .nav-tabs {
        border-bottom-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .nav-tabs > li > a {
        color: ${DARK_COLORS.text.primary} !important;
        background-color: transparent !important;
        border-color: transparent !important;
      }
      :where(html.dfe-dark) .nav-tabs > li > a:hover {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
        color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) .nav-tabs > li.active > a,
      :where(html.dfe-dark) .nav-tabs > li.active > a:hover,
      :where(html.dfe-dark) .nav-tabs > li.active > a:focus {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
        border-bottom-color: transparent !important;
        color: ${DARK_COLORS.accent.blue} !important;
      }

      /* Tab content */
      :where(html.dfe-dark) .tab-content {
        background-color: transparent !important;
      }
      :where(html.dfe-dark) .tab-pane {
        background-color: transparent !important;
      }

      /* Form controls */
      :where(html.dfe-dark) .form-control {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .form-control:focus {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        border-color: ${DARK_COLORS.accent.blue} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Labels and badges */
      :where(html.dfe-dark) .label {
        background-color: ${DARK_COLORS.bg.hover} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .badge {
        background-color: ${DARK_COLORS.accent.blue} !important;
        color: ${DARK_COLORS.bg.primary} !important;
      }

      /* Page header */
      :where(html.dfe-dark) .page-header {
        border-bottom-color: ${DARK_COLORS.border.primary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Close button */
      :where(html.dfe-dark) .close {
        color: ${DARK_COLORS.text.primary} !important;
        opacity: 0.6 !important;
      }
      :where(html.dfe-dark) .close:hover {
        color: ${DARK_COLORS.text.primary} !important;
        opacity: 1 !important;
      }

      /* Navbar active items - fix blue text */
      :where(html.dfe-dark) .navbar-default .navbar-nav > .active > a {
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Scroll highlight animation - use dark yellow instead of light yellow */
      :where(html.dfe-dark) [style*="background-color: rgb(255, 243, 205)"],
      :where(html.dfe-dark)[style*="background-color: rgb(255, 243, 205)"],
      :where(html.dfe-dark) [style*="background-color:#fff3cd"],
      :where(html.dfe-dark)[style*="background-color:#fff3cd"] {
        background-color: rgba(210, 153, 34, 0.3) !important;
      }

      /* Message page specific styles */
      :where(html.dfe-dark) .pkgtitle.bgc_main {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) dt.bgc_main {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) th.bgc_main {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .bgc_main {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Message editinfo table */
      :where(html.dfe-dark) table.editinfo {
        background-color: transparent !important;
      }
      :where(html.dfe-dark) table.editinfo th {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) table.editinfo td {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) table.editinfo tr.opsection td {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) table.editinfo input,
      :where(html.dfe-dark) table.editinfo textarea,
      :where(html.dfe-dark) table.editinfo select {
        background-color: ${DARK_COLORS.bg.hover} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }

      /* Message list styles */
      :where(html.dfe-dark) .msg table {
        background-color: transparent !important;
      }
      :where(html.dfe-dark) .msg table th {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) .msg table td {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border-color: ${DARK_COLORS.border.primary} !important;
      }
      :where(html.dfe-dark) .msg table tr:hover td {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
      }

      /* Message header compose */
      :where(html.dfe-dark) .msg .header_compose td {
        background-color: ${DARK_COLORS.bg.secondary} !important;
        color: ${DARK_COLORS.text.primary} !important;
      }

      /* Sort icons in message table headers */
      :where(html.dfe-dark) .sorticon {
        color: ${DARK_COLORS.text.secondary} !important;
      }

      /* Checkboxes - dark mode styling */
      :where(html.dfe-dark) input[type="checkbox"] {
        appearance: none !important;
        -webkit-appearance: none !important;
        width: 16px !important;
        height: 16px !important;
        border: 2px solid ${DARK_COLORS.border.primary} !important;
        border-radius: 3px !important;
        background-color: ${DARK_COLORS.bg.hover} !important;
        cursor: pointer !important;
        position: relative !important;
        vertical-align: middle !important;
      }
      :where(html.dfe-dark) input[type="checkbox"]:hover {
        border-color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) input[type="checkbox"]:checked {
        background-color: ${DARK_COLORS.accent.blue} !important;
        border-color: ${DARK_COLORS.accent.blue} !important;
      }
      :where(html.dfe-dark) input[type="checkbox"]:checked::after {
        content: "✓" !important;
        position: absolute !important;
        top: -2px !important;
        left: 2px !important;
        color: ${DARK_COLORS.bg.primary} !important;
        font-size: 12px !important;
        font-weight: bold !important;
      }

      /* Message page table rows */
      :where(html.dfe-dark) #MsgBox,
      :where(html.dfe-dark) #MsgBox tbody,
      :where(html.dfe-dark) #MsgBox thead {
        background-color: transparent !important;
      }
      :where(html.dfe-dark) #MsgBox tr,
      :where(html.dfe-dark) #MsgBox tr.odd,
      :where(html.dfe-dark) #MsgBox tr.eve {
        background-color: ${DARK_COLORS.bg.secondary} !important;
      }
      :where(html.dfe-dark) #MsgBox td {
        background-color: transparent !important;
        color: ${DARK_COLORS.text.primary} !important;
      }
      :where(html.dfe-dark) #MsgBox tr:hover,
      :where(html.dfe-dark) #MsgBox tr:hover td {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
      }
      :where(html.dfe-dark) #MsgBox td[bgcolor="#EEEEEE"],
      :where(html.dfe-dark) #MsgBox td[bgcolor="#161b22"] {
        background-color: ${DARK_COLORS.bg.secondary} !important;
      }

      /* Message page buttons (削除, 既読にする, ダウンロード) */
      :where(html.dfe-dark) .msg input[type="submit"],
      :where(html.dfe-dark) form[name="condition"] input[type="submit"] {
        background-color: ${DARK_COLORS.bg.hover} !important;
        color: ${DARK_COLORS.text.primary} !important;
        border: 1px solid ${DARK_COLORS.border.primary} !important;
        padding: 6px 12px !important;
        border-radius: 4px !important;
        cursor: pointer !important;
        transition: all 0.2s !important;
      }
      :where(html.dfe-dark) .msg input[type="submit"]:hover,
      :where(html.dfe-dark) form[name="condition"] input[type="submit"]:hover {
        background-color: ${DARK_COLORS.bg.tertiary} !important;
        border-color: ${DARK_COLORS.accent.blue} !important;
      }

      /* Message page header area */
      :where(html.dfe-dark) .msg table[align="center"],
      :where(html.dfe-dark) form[name="condition"] > table,
      :where(html.dfe-dark) form[name="condition"] table {
        background-color: transparent !important;
      }
      :where(html.dfe-dark) .msg table[align="center"] td,
      :where(html.dfe-dark) form[name="condition"] > table td,
      :where(html.dfe-dark) form[name="condition"] table td,
      :where(html.dfe-dark) form[name="condition"] td {
        background-color: transparent !important;
      }

      /* Message page dimgray text */
      :where(html.dfe-dark) .dimgray {
        color: ${DARK_COLORS.text.secondary} !important;
      }

      /* Message page - force all tables and cells to be dark */
      :where(html.dfe-dark) form[enctype="multipart/form-data"] table,
      :where(html.dfe-dark) form[enctype="multipart/form-data"] tbody,
      :where(html.dfe-dark) form[enctype="multipart/form-data"] tr,
      :where(html.dfe-dark) form[enctype="multipart/form-data"] td:not([class*="bgc_"]) {
        background-color: transparent !important;
      }

      /* Message page specific - white background override */
      :where(html.dfe-dark) body table,
      :where(html.dfe-dark) body table tbody,
      :where(html.dfe-dark) body table tr {
        background-color: transparent !important;
      }
      :where(html.dfe-dark) body table td:not(.bgc_main):not([bgcolor]) {
        background-color: transparent !important;
      }
    `;
        return style;
    }

    // Every pattern starts at a declaration boundary ("(^|;)\s*") so that, for example, the text
    // "color:" rule cannot match the tail of "background-color:" or "border-color:".
    function rewriteInlineStyle(style) {
        const { bg, border, text } = DARK_COLORS;
        return (
            style
                // Background colors
                .replace(/(^|;)(\s*)background:\s*#ffffff(?![0-9a-fA-F])/gi, `$1$2background: ${bg.secondary}`)
                .replace(/(^|;)(\s*)background:\s*#fff(?![0-9a-fA-F])/gi, `$1$2background: ${bg.secondary}`)
                .replace(/(^|;)(\s*)background:\s*white\b(?!-)/gi, `$1$2background: ${bg.secondary}`)
                .replace(
                    /(^|;)(\s*)background-color:\s*#ffffff(?![0-9a-fA-F])/gi,
                    `$1$2background-color: ${bg.secondary}`,
                )
                .replace(/(^|;)(\s*)background-color:\s*#fff(?![0-9a-fA-F])/gi, `$1$2background-color: ${bg.secondary}`)
                .replace(/(^|;)(\s*)background-color:\s*white\b(?!-)/gi, `$1$2background-color: ${bg.secondary}`)
                .replace(/(^|;)(\s*)background-color:\s*#eaf4fc/gi, `$1$2background-color: ${bg.tertiary}`)
                .replace(/(^|;)(\s*)background-color:\s*#f8f8f8/gi, `$1$2background-color: ${bg.tertiary}`)
                .replace(/(^|;)(\s*)background-color:\s*#f9f9f9/gi, `$1$2background-color: ${bg.secondary}`)
                .replace(/(^|;)(\s*)background-color:\s*#f7f7f7/gi, `$1$2background-color: ${bg.secondary}`)
                .replace(/(^|;)(\s*)background-color:\s*#f0f0f0/gi, `$1$2background-color: ${bg.secondary}`)
                // Scroll highlight animation - yellow background
                .replace(/(^|;)(\s*)background-color:\s*#fff3cd/gi, "$1$2background-color: rgba(210, 153, 34, 0.3)")
                .replace(
                    /(^|;)(\s*)background-color:\s*rgb\(255,\s*243,\s*205\)/gi,
                    "$1$2background-color: rgba(210, 153, 34, 0.3)",
                )
                // Border colors
                .replace(/(^|;)(\s*)border:\s*(\d+px\s+)?solid\s+#ffffff/gi, `$1$2border: $3solid ${border.primary}`)
                .replace(
                    /(^|;)(\s*)border:\s*(\d+px\s+)?solid\s+#fff(?![0-9a-fA-F])/gi,
                    `$1$2border: $3solid ${border.primary}`,
                )
                .replace(
                    /(^|;)(\s*)border:\s*(\d+px\s+)?solid\s+white\b(?!-)/gi,
                    `$1$2border: $3solid ${border.primary}`,
                )
                .replace(/(^|;)(\s*)border-color:\s*#ffffff/gi, `$1$2border-color: ${border.primary}`)
                .replace(/(^|;)(\s*)border-color:\s*#fff(?![0-9a-fA-F])/gi, `$1$2border-color: ${border.primary}`)
                .replace(/(^|;)(\s*)border-color:\s*white\b(?!-)/gi, `$1$2border-color: ${border.primary}`)
                // Text colors - only fix black text
                .replace(/(^|;)(\s*)color:\s*#000000(?![0-9a-fA-F])/gi, `$1$2color: ${text.primary}`)
                .replace(/(^|;)(\s*)color:\s*#000(?![0-9a-fA-F])/gi, `$1$2color: ${text.primary}`)
                .replace(/(^|;)(\s*)color:\s*black\b/gi, `$1$2color: ${text.primary}`)
        );
    }

    // Remember the value before our first write and our latest write, so turning dark mode off can
    // restore the page without a reload.
    function recordAttributeWrite(element, name, previousValue) {
        let attributes = trackedAttributes.get(element);
        if (!attributes) {
            attributes = new Map();
            trackedAttributes.set(element, attributes);
        }
        const entry = attributes.get(name);
        // A value that differs from our last write came from the page, so it becomes the new original
        if (!entry || previousValue !== entry.written) {
            attributes.set(name, { original: previousValue, written: element.getAttribute(name) });
        } else {
            entry.written = element.getAttribute(name);
        }
    }

    function setTrackedAttribute(element, name, value) {
        const previousValue = element.getAttribute(name);
        element.setAttribute(name, value);
        recordAttributeWrite(element, name, previousValue);
    }

    function trackStyleMutation(element, mutate) {
        const previousValue = element.getAttribute("style");
        mutate(element.style);
        recordAttributeWrite(element, "style", previousValue);
    }

    function restoreTrackedAttributes() {
        trackedAttributes.forEach((attributes, element) => {
            attributes.forEach((entry, name) => {
                // Keep values the page changed after our write
                if (element.getAttribute(name) !== entry.written) return;
                if (entry.original === null) {
                    element.removeAttribute(name);
                } else {
                    element.setAttribute(name, entry.original);
                }
            });
        });
        trackedAttributes.clear();
    }

    function pruneDetachedElements() {
        trackedAttributes.forEach((_attributes, element) => {
            if (!element.isConnected) trackedAttributes.delete(element);
        });
    }

    function fixInlineStyles(trigger = "manual") {
        // Delayed scans scheduled before dark mode was turned off must not re-apply it
        if (!darkModeActive) return;
        pruneDetachedElements();

        const startedAt = performance.now();
        let scannedElements = 0;
        const allElements = document.querySelectorAll("*[style]");
        scannedElements += allElements.length;

        allElements.forEach((element) => {
            const style = element.getAttribute("style");
            if (!style) return;

            // Skip navbar bar itself but allow dropdown menus to be styled
            if (element.closest(".navbar-header, .navbar-brand, .navbar-toggle")) return;
            // Allow navbar dropdown menus and user icon to be processed
            const isNavbarDropdown = element.closest(".navbar .dropdown-menu");
            const isNavbarImage = element.tagName === "IMG" && element.closest(".navbar");
            if (!isNavbarDropdown && !isNavbarImage && element.closest(".navbar-nav > li > a")) return;

            const newStyle = rewriteInlineStyle(style);

            if (newStyle !== style) {
                setTrackedAttribute(element, "style", newStyle);
            }
        });

        // Fix HTML attributes
        const elementsWithBorderColorAttr = document.querySelectorAll("[bordercolor]");
        scannedElements += elementsWithBorderColorAttr.length;
        elementsWithBorderColorAttr.forEach((element) => {
            const borderColor = element.getAttribute("bordercolor");
            if (
                borderColor &&
                (borderColor.toLowerCase() === "#ffffff" ||
                    borderColor.toLowerCase() === "#fff" ||
                    borderColor.toLowerCase() === "white")
            ) {
                setTrackedAttribute(element, "bordercolor", DARK_COLORS.border.primary);
                trackStyleMutation(element, (style) => {
                    style.borderColor = DARK_COLORS.border.primary;
                });
            }
        });

        const elementsWithBgColorAttr = document.querySelectorAll("[bgcolor]");
        scannedElements += elementsWithBgColorAttr.length;
        elementsWithBgColorAttr.forEach((element) => {
            const bgColor = element.getAttribute("bgcolor");
            const lowerBgColor = bgColor ? bgColor.toLowerCase() : "";
            if (["#ffffff", "#fff", "white", "#eeeeee", "#eee"].includes(lowerBgColor)) {
                setTrackedAttribute(element, "bgcolor", DARK_COLORS.bg.secondary);
                trackStyleMutation(element, (style) => {
                    style.backgroundColor = DARK_COLORS.bg.secondary;
                });
            }
        });

        // Fix computed white backgrounds
        const whiteBackgroundSelectors = [
            ".infopkg",
            ".info-list li",
            ".schedule-table td",
            ".courseTree li",
            ".courseLevelOne li",
            ".courseLevelTwo li",
            ".panel",
            ".panel-body",
            ".list-group-item",
            ".well",
            // Message page specific
            "table",
            "tbody",
            "tr",
            "td",
        ];

        whiteBackgroundSelectors.forEach((selector) => {
            const elements = document.querySelectorAll(selector);
            scannedElements += elements.length;
            elements.forEach((el) => {
                const computedStyle = window.getComputedStyle(el);
                const bgColor = computedStyle.backgroundColor;

                if (bgColor === "rgb(255, 255, 255)" || bgColor === "white") {
                    // Skip if it has bgc_main class or specific bgcolor attribute
                    if (!el.classList.contains("bgc_main") && !el.hasAttribute("bgcolor")) {
                        trackStyleMutation(el, (style) => {
                            style.backgroundColor = "transparent";
                        });
                    }
                }
            });
        });

        styleScanCount += 1;
        if (DEBUG) {
            console.debug("[Deffica] Dark mode DOM scan", {
                trigger,
                scan: styleScanCount,
                elements: scannedElements,
                durationMs: Number((performance.now() - startedAt).toFixed(2)),
            });
        }
    }

    function scheduleInlineStyleFix(trigger) {
        if (!darkModeActive || pendingStyleFixFrame !== null) return;
        pendingStyleFixFrame = requestAnimationFrame(() => {
            pendingStyleFixFrame = null;
            fixInlineStyles(trigger);
        });
    }

    async function checkDarkModeEnabled() {
        try {
            const settings = await settingsAPI.getSettings(["enableDarkMode", "debugMode"]);
            DEBUG = settings.debugMode;
            return settings.enableDarkMode;
        } catch (error) {
            console.error("[Deffica] Failed to load dark mode setting:", error);
            return false;
        }
    }

    async function applyDarkMode() {
        // Check if this is a message page
        const isMessagePage =
            window.location.href.includes("msg_editor.php") || window.location.href.includes("msg_viewer.php");

        if (isMessagePage) {
            // Show warning banner for message pages
            showMessagePageWarning();
            return;
        }

        darkModeActive = true;
        // Lets dfe-tokens.css switch the extension's own UI to its dark palette
        document.documentElement.classList.add("dfe-dark");

        // Inject styles immediately to prevent white flash
        if (!document.getElementById("dfe-dark-mode")) {
            const styleElement = createDarkModeStyles();
            (document.head || document.documentElement).appendChild(styleElement);
        }

        // Fix inline styles immediately and on delay
        fixInlineStyles("initial");
        setTimeout(() => scheduleInlineStyleFix("delayed-100ms"), 100);
        setTimeout(() => scheduleInlineStyleFix("delayed-500ms"), 500);
        setTimeout(() => scheduleInlineStyleFix("delayed-1000ms"), 1000);

        // Watch for dynamic changes
        if (!DefficaEclass.darkModeObserver) {
            DefficaEclass.darkModeObserver = new MutationObserver(() => {
                scheduleInlineStyleFix("mutation");
            });

            DefficaEclass.darkModeObserver.observe(document.documentElement, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ["style", "border", "bordercolor", "bgcolor"],
            });
        }
    }

    function showMessagePageWarning() {
        if (document.getElementById("dfe-dark-mode-warning")) return;

        const banner = document.createElement("div");
        banner.id = "dfe-dark-mode-warning";
        banner.style.cssText = `
      position: fixed;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      background-color: ${DARK_COLORS.bg.secondary};
      color: ${DARK_COLORS.text.primary};
      border: 1px solid ${DARK_COLORS.accent.yellow};
      padding: 8px 16px;
      border-radius: 4px;
      font-size: 13px;
      z-index: 10000;
      font-family: inherit;
    `;
        banner.setAttribute("role", "status");
        banner.textContent = "ダークモードはメッセージページに対応していません";

        document.body.appendChild(banner);

        // Auto-hide after 5 seconds
        setTimeout(() => {
            banner.style.transition = "opacity 0.5s";
            banner.style.opacity = "0";
            setTimeout(() => banner.remove(), 500);
        }, 5000);
    }

    function removeDarkMode() {
        darkModeActive = false;
        document.documentElement.classList.remove("dfe-dark");

        // Stop observing first so the restore below does not schedule another scan
        if (DefficaEclass.darkModeObserver) {
            DefficaEclass.darkModeObserver.disconnect();
            DefficaEclass.darkModeObserver = null;
        }
        if (pendingStyleFixFrame !== null) {
            cancelAnimationFrame(pendingStyleFixFrame);
            pendingStyleFixFrame = null;
        }

        const styleElement = document.getElementById("dfe-dark-mode");
        if (styleElement) {
            styleElement.remove();
        }

        restoreTrackedAttributes();
    }

    // Initialize: Apply CSS immediately if enabled, to prevent white flash
    (async function initDarkMode() {
        // COEX-003: do nothing while BetterE-class is enabled.
        const coex = await DefficaCoexReader.readCoex();
        if (coex.betterEclass === "enabled") return;

        // Listen for settings changes
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            if (message.type === "eclass:darkModeSettingChanged") {
                checkDarkModeEnabled().then((enabled) => {
                    if (enabled) {
                        applyDarkMode();
                    } else {
                        removeDarkMode();
                    }
                });
            }
        });

        settingsAPI.onSettingsChanged((changes) => {
            if (changes.debugMode) DEBUG = changes.debugMode.newValue;
        });

        const enabled = await checkDarkModeEnabled();
        if (enabled) {
            // Apply dark mode immediately
            applyDarkMode();
        }
    })();
})();
