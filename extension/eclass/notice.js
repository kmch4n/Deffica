// notice.js
// Banner that says why Deffica's e-class features are stopped (COEX-003, ECORE-007).
// The only e-class content script that acts while BetterE-class is enabled, and it does nothing otherwise.
(async function () {
    "use strict";

    const NOTICE_ID = "dfe-notice";

    if (window !== window.top) return;

    const coex = await DefficaCoexReader.readCoex();
    const text = DefficaEclass.notices.stoppedText(coex.betterEclass);
    if (!text) return;

    // On a frameset page document.body is the <frameset> element, which cannot hold a banner (G-2).
    const body = document.body;
    if (!body || body.localName !== "body") return;
    if (document.getElementById(NOTICE_ID)) return;

    const createParagraph = (className, content) => {
        const paragraph = document.createElement("p");
        paragraph.className = className;
        paragraph.textContent = content;
        return paragraph;
    };

    const notice = document.createElement("div");
    notice.id = NOTICE_ID;
    // dfe-scope brings the --dfe-* variables of dfe-tokens.css.
    notice.className = "dfe-scope dfe-notice";
    notice.setAttribute("role", "status");

    const content = document.createElement("div");
    content.className = "dfe-notice-content";
    content.append(
        createParagraph("dfe-notice-title", "Deffica からのお知らせ"),
        createParagraph("dfe-notice-text", text),
    );

    const close = document.createElement("button");
    close.type = "button";
    close.className = "dfe-notice-close";
    close.setAttribute("aria-label", "お知らせを閉じる");
    close.textContent = "×";
    close.addEventListener("click", () => notice.remove());

    notice.append(content, close);
    body.insertBefore(notice, body.firstChild);
})();
