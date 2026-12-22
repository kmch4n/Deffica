import manifest from "../../extension/manifest.json";

export const SITE_URL = "https://deffica.kmchan.jp";
export const REPOSITORY_URL = "https://github.com/kmch4n/Deffica";
export const ISSUES_URL = `${REPOSITORY_URL}/issues`;

/**
 * Where the install buttons lead. Once the Chrome Web Store page is public, switch both values, and rewrite
 * the install steps and the update question in src/pages/index.astro, which describe the GitHub zip.
 */
export const INSTALL = {
    url: `${REPOSITORY_URL}/releases`,
    label: "GitHub から入手する",
} as const;

export const VERSION: string = manifest.version;
export const MINIMUM_CHROME: string = manifest.minimum_chrome_version;
