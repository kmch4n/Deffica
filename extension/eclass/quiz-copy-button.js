// quiz-copy-button.js
// Add a copy button to quiz/survey pages to copy question and answers to clipboard

(async function () {
    "use strict";

    // COEX-003: do nothing while BetterE-class is enabled.
    const coex = await DefficaCoexReader.readCoex();
    if (coex.betterEclass === "enabled") return;

    console.log("[Deffica] Quiz copy button script initialized");

    // Declared before init() runs, which can happen synchronously below.
    let message = null;

    // Check if we're in the question frame
    if (window.name !== "question") {
        return;
    }

    // Wait for DOM to be ready
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

    function init() {
        // Try to add button immediately
        if (addCopyButton()) {
            return;
        }

        // If not found, wait for the element to appear (Vue app might be loading)
        const observer = new MutationObserver((mutations, obs) => {
            if (addCopyButton()) {
                obs.disconnect();
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
        });

        // Stop observing after 10 seconds
        setTimeout(() => observer.disconnect(), 10000);
    }

    function addCopyButton() {
        // Find the question element
        const questionElement = document.querySelector(".question.previewPlace, .question, .previewPlace");
        if (!questionElement) {
            return false;
        }

        // Check if button already exists
        if (questionElement.parentElement?.querySelector(".dfe-quiz-copy-btn")) {
            return true;
        }

        const controls = window.DefficaEclass && window.DefficaEclass.controls;
        if (!controls) return true;

        const wrapper = document.createElement("div");
        wrapper.className = "dfe-scope dfe-quiz-copy";
        const button = controls.createButton({
            icon: "clipboard",
            label: "問題をコピー",
            title: "この問題と選択肢をクリップボードにコピーします",
            onClick: () => copyQuizToClipboard(button),
        });
        button.classList.add("dfe-quiz-copy-btn");
        message = document.createElement("span");
        message.className = "dfe-message";
        message.setAttribute("role", "status");
        message.hidden = true;
        wrapper.append(button, message);

        // Insert above the question
        questionElement.parentElement.insertBefore(wrapper, questionElement);

        return true;
    }

    // Searches downwards by name. A frame that throws when touched is given up, the others are still searched.
    function findFrame(rootWindow, name, visited, depth = 0) {
        if (!rootWindow || visited.has(rootWindow) || depth > 6) return null;
        visited.add(rootWindow);

        try {
            if (rootWindow.name === name) return rootWindow;
            // QUIZ-001 (Q-QUIZ-3): the name can also resolve to an element of the page; take only a window.
            for (const candidate of [rootWindow.frames?.[name], rootWindow[name]]) {
                if (candidate && candidate.window === candidate) return candidate;
            }

            const frameCount = rootWindow.frames?.length || 0;
            for (let index = 0; index < frameCount; index++) {
                const nestedFrame = findFrame(rootWindow.frames[index], name, visited, depth + 1);
                if (nestedFrame) return nestedFrame;
            }
        } catch (_error) {
            return null;
        }
        return null;
    }

    // QUIZ-001 (Q-QUIZ-3): the answer frame is searched for as the export controller does it, from the
    // outermost of the frames up to 6 levels from this one, not only among the parent's children.
    function findAnswerFrame() {
        const roots = [];
        let current = window;
        for (let depth = 0; depth < 6; depth++) {
            roots.push(current);
            try {
                if (current === current.parent) break;
                current = current.parent;
            } catch (_error) {
                break;
            }
        }

        const visited = new Set();
        for (const root of roots.reverse()) {
            const frame = findFrame(root, "answer", visited);
            if (frame) return frame;
        }
        return null;
    }

    async function copyQuizToClipboard(button) {
        try {
            const answerFrame = findAnswerFrame();

            if (!answerFrame) {
                showNotification("解答フレームが見つかりません", "error");
                return;
            }

            // Extract question text from current document
            let questionText = "";
            try {
                questionText = DefficaEclass.quizText.getQuestionText(document);
            } catch (error) {
                console.error("[Deffica] Error accessing question text:", error);
            }

            // Extract answer options from answer frame
            const answers = [];
            try {
                const answerDoc = answerFrame.document;
                const answerElements = answerDoc.querySelectorAll(".seloptions tr");

                answerElements.forEach((row) => {
                    const prefixLabel = row.querySelector(".prefix label");

                    // Try multiple selectors for option label
                    let optionLabel = row.querySelector(".option-label label");
                    if (!optionLabel) {
                        optionLabel = row.querySelector(".option-label p, .option-label .content");
                    }
                    if (!optionLabel) {
                        optionLabel = row.querySelector(".option-label");
                    }

                    if (prefixLabel && optionLabel) {
                        const number = prefixLabel.textContent.trim();
                        const text = optionLabel.textContent.trim();
                        answers.push(`${number} ${text}`);
                    }
                });
            } catch (error) {
                console.error("[Deffica] Error accessing answer frame:", error);
            }

            // Format text
            let formattedText = "";
            if (questionText) {
                formattedText = questionText;
            }
            if (answers.length > 0) {
                formattedText += "\n" + answers.join("\n");
            }

            if (!formattedText) {
                showNotification("問題テキストが見つかりません", "error");
                return;
            }

            // Copy to clipboard
            await navigator.clipboard.writeText(formattedText);
            showNotification("コピーしました", "success");
        } catch (error) {
            console.error("[Deffica] Error copying quiz:", error);
            showNotification("コピーに失敗しました", "error");
        }
    }

    // Success shows only as the button's check mark; errors are explained next to the button.
    function showNotification(text, type = "success") {
        const controls = DefficaEclass.controls;
        const button = document.querySelector(".dfe-quiz-copy-btn");
        controls.setButtonState(button, type === "success" ? "success" : "error");
        controls.setMessage(message, "error", type === "success" ? "" : text);
    }
})();
