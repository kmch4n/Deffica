/**
 * Turns a relative link of a Markdown file in this repository into its GitHub URL.
 * Absolute URLs and in-page anchors stay as they are.
 */
export function toGitHubUrl(href: string, directory: string, repositoryUrl: string): string {
    if (href.startsWith("#") || /^[a-z][a-z\d+.-]*:/i.test(href)) return href;
    const resolved = new URL(href, `https://repository.invalid/${directory}/`);
    return `${repositoryUrl}/blob/main${resolved.pathname}${resolved.hash}`;
}
