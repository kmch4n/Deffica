import manifest from "../../extension/manifest.json";

export const SITE_URL = "https://deffica.kmchan.jp";
export const REPOSITORY_URL = "https://github.com/kmch4n/Deffica";
export const ISSUES_URL = `${REPOSITORY_URL}/issues`;

export const STORE_URL = "https://chromewebstore.google.com/detail/deffica/knfonnfpahoicaeigiijlnfiododannf";
export const RELEASES_URL = `${REPOSITORY_URL}/releases`;

/** Where the main install buttons lead. The GitHub zip stays available as a second route (see index.astro). */
export const INSTALL = {
    url: STORE_URL,
    label: "Chrome ウェブストアで入手",
} as const;

export const VERSION: string = manifest.version;
export const MINIMUM_CHROME: string = manifest.minimum_chrome_version;
