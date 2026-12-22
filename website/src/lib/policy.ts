import { Marked } from "marked";
import policy from "../../../docs/store/privacy-policy.md?raw";
import { REPOSITORY_URL } from "../config";
import { toGitHubUrl } from "./links";

/** Renders docs/store/privacy-policy.md, so the text is kept in one place only. */
export function renderPolicy(): string {
    const marked = new Marked({
        walkTokens(token) {
            if (token.type === "link") token.href = toGitHubUrl(token.href, "docs/store", REPOSITORY_URL);
        },
    });
    const html = marked.parse(policy, { async: false });
    return html
        .replaceAll("<table>", '<div class="prose__table" tabindex="0" role="region" aria-label="表"><table>')
        .replaceAll("</table>", "</table></div>");
}
