import { defineConfig } from "astro/config";

export default defineConfig({
    site: "https://deffica.kmchan.jp",
    devToolbar: { enabled: false },
    vite: {
        // The demos reuse the extension's stylesheets, icons, manifest, and privacy policy.
        server: { fs: { allow: [".."] } },
    },
});
