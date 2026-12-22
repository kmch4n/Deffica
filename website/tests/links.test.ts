import assert from "node:assert/strict";
import { test } from "node:test";
import { toGitHubUrl } from "../src/lib/links.ts";

const REPO = "https://github.com/kmch4n/Deffica";

test("a relative link becomes a GitHub link", () => {
    assert.equal(toGitHubUrl("../../SECURITY.md", "docs/store", REPO), `${REPO}/blob/main/SECURITY.md`);
    assert.equal(toGitHubUrl("release.md#top", "docs/store", REPO), `${REPO}/blob/main/docs/store/release.md#top`);
});

test("web, mail, and in-page links stay as they are", () => {
    for (const href of ["https://example.com/a", "mailto:a@example.com", "#contact"]) {
        assert.equal(toGitHubUrl(href, "docs/store", REPO), href);
    }
});
