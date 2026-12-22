# Deffica Project Guidelines

## Project Scope

- Deffica is an unofficial Manifest V3 Chrome extension for Doshisha University's learning services: e-class (WebClass, `eclass.doshisha.ac.jp`) and DUET (`duet.doshisha.ac.jp`), the student tutorial system. It merges BetterE-class and BetterDuet into one extension and replaces both.
- Support for testable is planned later but is out of scope. Keep the structure open to adding a service; do not build testable-specific parts.
- Work proceeds in stages (see `docs/plan/2026-12-10-foundation-design.md`, section 作業の段階). Stages 0–2 added no `extension/` code; they produced the spec and the checks that guard it (`tools/spec-lint.js` and its tests). Extension code starts in stage 3, and `extension/` now exists.
- Treat `extension/` as the distributable source and `extension/manifest.json` as the source of truth for permissions, URL matches, script order, frame scope, and runtime timing.
- The extension has no build step, no npm dependency, and no `package.json`. Write plain JavaScript and run tests with the Node.js built-in test runner. The one exception is `website/`, the public site: it uses Astro, TypeScript, and pnpm, and nothing outside `website/` may depend on it.
- Keep specs and user-facing documentation (README, CONTRIBUTING, SECURITY, templates) in Japanese. Keep code, identifiers, code comments, commit messages, and this file in English.
- Save files as UTF-8 without BOM with LF line endings (`.gitattributes` enforces LF). Format with Prettier using the repository `.prettierrc` (printWidth 120, tabWidth 4), but only the files CI checks: JavaScript in `tools/` and `tests/`, plus JavaScript, JSON, and CSS in `extension/`. Third-party files in `extension/vendor/` are not formatted. Never run Prettier on Markdown or YAML; `.prettierignore` excludes them and `extension/vendor/`.

## Spec-Driven Development

- `docs/spec/` is the single source of truth for behavior. Read `docs/spec/README.md` before any task that touches behavior.
- The spec has two layers: cross-service documents at the top (`docs/spec/product.md`, `docs/spec/architecture.md`) and per-service folders (`docs/spec/services/duet/`, `docs/spec/services/eclass/`).
- Requirement statuses are `Draft` → `Accepted` → `Implemented` (or `Deprecated`). Implement only requirements whose status is `Accepted`. Do not implement `Draft` requirements, even when the intent seems obvious.
- When a task needs behavior the spec does not define, stop and add an open question (`Q-<area>-<n>`) to the spec or propose a spec change instead of deciding it in code.
- When code and spec disagree, the spec wins. Either fix the code, or propose a spec change first and wait for approval.
- Requirement ID prefixes must be unique across the repository. Add a new prefix to the prefix table in `docs/spec/README.md` (要件 ID の接頭辞) before using it. Never reuse an ID. When referring to another service's requirement, name the service (for example "DUET の CORE-001").
- Cross-service principles are `G-1`, `G-2`, ...; DUET keeps its own `P-1`…`P-5` unchanged. Open questions (`Q-…`), observations (`E-…`), and notice texts (`NOTICE-<area>-<n>`, for example `NOTICE-TAB-1`) are local numbers, not requirement IDs. `NOTICE-001` and `NOTICE-002` are requirement IDs.
- Reference requirement IDs (for example `TAB-001`) in tests and in pull request descriptions. Every `Accepted` requirement needs at least one test or a documented manual check.
- After implementing, update the requirement's status to `Implemented` and record how it was verified, in the same change.
- `docs/spec/services/duet/platform.md` is the living record of DUET's own behavior. Whenever you observe DUET behavior (intended or not), add an entry to its observation log (`E-NNN`, date, steps, result) and update the body. Mark anything unverified as such. Keep existing `E-` numbers and contents unchanged.
- Check the spec shape with `node tools/spec-lint.js docs/spec` (silent with exit code 0 when clean). The same check runs inside `node --test tests/*.test.js` and in CI.

## Git Workflow

- Use one branch per unit of work, cut from `main`, and merge it through a pull request into `main`.
- Track each stage and each task with a GitHub Issue. Write Issue and pull request text in Japanese, and fill in `.github/pull_request_template.md` for pull requests.
- Commit messages use `[gitmoji] English subject`: present tense, first line at most 72 characters. When one commit covers several logical changes, list them as bullet points in the body. Split unrelated work into separate commits.
- Delete a branch, locally and on `origin`, once its pull request is merged or closed. Before deleting, confirm with `git branch --merged main` and `gh pr list` that nothing is lost, and never delete a branch that is unmerged or has an open pull request. Keep only `main` and the branches of work in progress.
- Do not add `Co-Authored-By` or any other AI attribution trailer.
- Stage files by name. Never run `git add .` or `git add -A`. Never stage `.superpowers/` or other local agent state.
- Never push to `main` directly, never force-push, and never merge a pull request. The maintainer merges.
- After each unit of work, have a fresh subagent audit it against the spec and the task before handing it to the maintainer. Fix findings in new commits.

## Where Things Are

- `docs/spec/` — the spec (source of truth). `README.md` holds the workflow, the requirement format, and the prefix table.
- `docs/spec/product.md` — purpose, scope, non-goals, and the cross-service principles (`G-1`, `G-2`).
- `docs/spec/architecture.md` — terms, components, and the cross-service requirements (`BASE`, `UI`, `COEX`). Until stage 1, it holds open questions (`Q-BASE-…`, `Q-UI-…`, `Q-COEX-…`) instead of requirements.
- `docs/spec/services/duet/` — the DUET spec imported from BetterDuet (`product.md` with P-1…P-5, `architecture.md`, `platform.md`, `features/`).
- `docs/spec/services/eclass/README.md` — the inventory of BetterE-class features. The e-class requirements are written in stage 1.
- `docs/plan/` — design documents and implementation plans. They are not specs; when they disagree with `docs/spec/`, the spec wins.
- `tools/spec-lint.js` — the spec shape checker (Node built-ins only). Usage: `node tools/spec-lint.js docs/spec`.
- `tools/build-zip.js` — writes the release zip of `extension/` to `release/deffica-<version>.zip` (BASE-007; Node built-ins only). Usage: `node tools/build-zip.js`.
- `tests/` — tests for the Node.js built-in test runner.
- `extension/duet/` — the DUET features (stage 4): `background.js` (the only sender of DUET requests), `core.js`, `rules.json`, and `content/` (early hook, page watcher, landing page, links, notices).
- `extension/eclass/` — the e-class features: the settings helper (`utils/settings.js`), header rules (`rules.json`), and the features of stages 5a to 5d (content scripts, their `utils/` parts, CSS, and the save worker). Stage 5b holds the message, quiz, textbook video, attachment-opening, and submitted-report link (`content.js`, FILE-003) features; `utils/duet-guard.js` is the ECORE-008 URL check. Stage 5c holds saving and previewing (`background.js`, the save worker that the root `background.js` loads; `attachment-opener.js` and `quiz-attachment-buttons.js`), the textbook panel and table of contents buttons (`textbook-panel.js`, `textbook-chapter-buttons.js`, `textbook-loadit-extractor.js`), video saving (`textbook-video-download.js`, `utils/hls-mp4.js`, with `extension/vendor/mux.js/`), and deadline fetching (`utils/deadline-api.js`). Stage 5d holds the banner shown while BetterE-class is enabled (`notice.js`, the only e-class content script that acts then; `utils/notices.js` holds its text, shared with the popup). Only `background.js`, `attachment-opener.js`, `utils/hls-mp4.js`, and `utils/deadline-api.js` call `fetch`, each after the ECORE-008 check: a manifest row that loads one of them must load `utils/duet-guard.js` before it. `tests/eclass-dom.js` — the fake page for the e-class screen tests (not a test file).
- `docs/store/` — the release procedure and the documents for the Chrome Web Store review (privacy policy, permission reasons, listing). Change `permissions.md` before adding a permission, and `privacy-policy.md` before storing or sending new data. The maintainer submits; agents never tag, publish, or submit. Agents may prepare a draft GitHub release (notes in `docs/store/release-notes/`, zip attached); the maintainer publishes it, which creates the tag.
- `extension/popup/` — the settings screen for both services (UI-001). `tests/popup-dom.js` — the fake DOM for the popup tests (not a test file).
- `website/` — the public site for https://deffica.kmchan.jp/ (static; publish only the contents of `website/dist/`). It is not part of the extension and has no requirement IDs. `src/demo/` holds the two demos: `*-model.ts` is the state (tested in `website/tests/`), `*-view.ts` draws it. The demos reuse stylesheets and icons from `extension/`, and `/privacy/` is rendered from `docs/store/privacy-policy.md`, so changes there change the site. `src/config.ts` holds the install link. The design is in `docs/plan/2026-12-22-website-design.md`. The maintainer publishes; agents never deploy.
- `.github/workflows/test.yml` — CI: tests, syntax check, Prettier check, JSON syntax, spec shape. Steps for `extension/` run only once it exists. A separate `website` job type-checks, tests, and builds the site.

## Source Repositories

- BetterE-class and BetterDuet are read-only references for porting. Never edit, commit to, or push to them from a Deffica task.
  - BetterE-class v1.8.4 — https://github.com/kmch4n/BetterE-class
  - BetterDuet v0.4.0 — https://github.com/kmch4n/BetterDuet
- Ask the maintainer where the local clones are, or read them from GitHub.
- Real-DUET verification tooling was copied from BetterDuet v0.4.0 into this repository: `docs/DEVELOPMENT.md` (manual and agent-driven verification on real e-class and DUET), `tools/chrome-ext.ps1` (load, reload, and toggle unpacked extensions in the user's Chrome via UI Automation), and `experiments/probe/` (request-logging probe extension; keep it disabled unless investigating).

## Change Safety

### All services

- Follow the cross-service principles in `docs/spec/product.md`: G-1 (data never leaves the service it came from; store only what a feature needs, inside the browser) and G-2 (when an assumption about the page breaks, do nothing and fall back to the service's own behavior).
- Do not add Chrome permissions, broaden host permissions, or add external data transmission without the maintainer's explicit approval.
- e-class and DUET pages contain names, student IDs, grades, course lists, assignments, and messages. Do not paste real page content into issues, commits, fixtures, or logs; anonymize fixtures.
- Prefer narrow DOM selectors with graceful fallbacks because e-class and DUET markup is external and can change without notice.
- Make injected UI idempotent so repeated initialization or DOM mutations do not create duplicates.
- Prefix injected class names, IDs, storage keys, and message types so they do not collide with BetterE-class or BetterDuet running in the same browser (see `docs/spec/architecture.md`, Q-BASE-2, Q-BASE-3, Q-BASE-8).
- Do not edit generated `_metadata` or archived `release/` packages unless the task explicitly requires it.
- Once `extension/` exists, update `extension/manifest.json` when adding, removing, or reordering injected scripts.

### DUET

- DUET keeps one server-side "current view" per session. Any request that does not match it invalidates the whole session (see `docs/spec/services/duet/platform.md`).
- Never send a GET request to a DUET page URL or a POST from a stale view. Either one logs the user out of every tab. A tab reload is a GET.
- All requests to DUET must go through the single serialized path defined in the DUET spec (P-1). Never send ad-hoc requests from feature code.
- Do not add background crawling, periodic fetching, keep-alive traffic, or bulk fetching of DUET pages. Requests must stay tied to an action the user took (P-2).
- Never trigger state-changing DUET operations (course registration, withdrawal, survey submission, contact changes, message replies) during verification without the user's explicit approval for that specific action.

### e-class

- Background requests to e-class are allowed (for example, the deadline list fetches each course's deadline data when the top page loads), but they must stay tied to an e-class page load or a user action. Do not add periodic or independent crawling. DUET's P-1, P-2, and P-4 do not apply to e-class.
- When a settings change reloads tabs, reload only e-class tabs. Never reload DUET tabs; a reload sends a GET to DUET and logs the user out.
- Textbook and quiz features depend on same-origin frames and `postMessage`; preserve origin checks and do not assume a single frame nesting level.
- Never trigger state-changing e-class operations (assignment submission, quiz answer submission, sending messages, marking messages as read in bulk) during verification without the user's explicit approval for that specific action.

## Verification

- Run `node --test tests/*.test.js` (it includes the spec shape check).
- Run `node tools/spec-lint.js docs/spec` after any change under `docs/spec/`.
- Run `node --check` on every changed JavaScript file.
- Parse changed JSON files to confirm valid syntax. Validate changed YAML with `npx --yes js-yaml <file>`.
- Run Prettier as a check on the same globs as CI: `npx --yes prettier@3.3.3 --check "tools/**/*.js" "tests/**/*.js" "extension/**/*.{js,json,css}"`. Do not pass Markdown or YAML files to Prettier, and do not introduce a package manager solely for formatting.
- After a change under `website/`, or to a file it reuses, run `pnpm check`, `pnpm test`, and `pnpm build` in `website/`. The site must send no request to another origin and must show no real e-class or DUET data.
- Confirm new and changed files are LF with `git ls-files --eol`.
- When `extension/` exists and the change affects behavior:
  - Load `extension/` in the user's Chrome and test the affected real page of each affected service. For DUET, include multi-tab states when relevant; for e-class, include the relevant frames and settings states.
  - Follow `docs/DEVELOPMENT.md` for checks on real e-class and DUET.
  - Never print page text that may contain personal data (names, student IDs, grades, course names); read only the fields you need, such as the breadcrumb or error markers.
  - If real e-class or DUET access is unavailable, clearly report which behavior remains manually unverified.
