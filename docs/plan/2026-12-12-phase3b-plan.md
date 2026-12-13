# Phase 3b (設定画面と設定) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The section "Maintainer steps" at the end is not for subagents.

**Goal:** Add the one settings screen (popup) that holds every switch of both services, and the e-class settings part (`eclass/utils/settings.js`) with its content-script row E1, so that the 17 unit-3b requirements reach `Implemented` (UI-002 and BASE-006 only after maintainer decisions D3 and D5; see Open questions).

**Architecture:** The popup is BetterE-class v1.8.4's popup moved to `extension/popup/`, with a service heading level added to the left column ("e-class", "DUET"), DUET categories written from SET-001 (BetterDuet's popup is a reference only), and the storage keys of BASE-002. e-class settings live in one object under `deffica:eclass:settings` (ECORE-001); DUET settings keep using `DefficaDuetCore.normalizeSettings` (SET-002). After an e-class switch is saved, the popup reloads or messages e-class tabs exactly as `EC:popup.js:37-47` does, unless BetterE-class is detected as enabled. The popup never touches DUET tabs. Popup behavior is tested in Node with a small fake DOM that parses the real `popup.html` (no npm dependency).

**Tech Stack:** Plain JavaScript (Manifest V3, Chrome 111+), Node.js built-ins and the built-in test runner, Prettier 3.3.3 through `npx`. No `package.json`, no npm dependency.

**Spec:**
- [implementation-plan.md](implementation-plan.md) (approved; it governs this plan): sections 1, 2, 3, 5, 6, 8, 9
- [architecture.md](../spec/architecture.md): BASE-006, UI-001, UI-002, UI-004, UI-005 (and BASE-005, COEX-001 for their 3b notes)
- [e-class architecture.md](../spec/services/eclass/architecture.md): ECORE-001, ECORE-002, ECORE-003
- e-class features: LOOK-001 ([appearance.md](../spec/services/eclass/features/appearance.md)), PAGE-001 ([course-page.md](../spec/services/eclass/features/course-page.md)), TOP-001 ([course-top.md](../spec/services/eclass/features/course-top.md)), DUE-001 ([deadlines.md](../spec/services/eclass/features/deadlines.md)), MSG-001 ([messages.md](../spec/services/eclass/features/messages.md)), FILE-001 ([files-and-attachments.md](../spec/services/eclass/features/files-and-attachments.md)), VIDEO-001 ([textbook-video.md](../spec/services/eclass/features/textbook-video.md))
- [DUET features/settings.md](../spec/services/duet/features/settings.md): SET-001, SET-002
- Issue #16, branch `phase3b/settings`

## Scope

| Requirement | In 3b | Status after 3b |
|---|---|---|
| ECORE-001 (e-class settings) | all criteria (test only) | `Implemented` |
| ECORE-002, LOOK-001, PAGE-001, TOP-001, DUE-001, MSG-001, FILE-001, VIDEO-001 (e-class categories and switch texts) | all criteria | `Implemented` after B1 |
| ECORE-003 (settings reach e-class tabs) | all criteria, plus the COEX-003 exception in its body | `Implemented` after B2 and B4 |
| UI-001, UI-004, UI-005 (the screen) | all criteria | `Implemented` after B1 |
| UI-002 (look of the screen) | all criteria; criterion 4 (Tab order) does not match the ported markup | stays `Accepted` until the maintainer decides D3 (open question 6, before Task 8); then `Implemented` after B1 |
| SET-001, SET-002 (DUET part of the screen) | all criteria | `Implemented` after B1 |
| BASE-006 | criteria 1 to 5 are already met by the 3a tests (no code change in `base/rulesets.js`); 3b adds criterion 7 (test and B2) and re-runs criterion 6 (B3) | `Implemented` after B2 and B3, if decision D5 is (a) |

What 3b still owes BASE-006: criteria 1 to 5 are Service Worker tests that 3a wrote (see the coverage table). Criterion 6 was run in 3a check A1 without recording the stored `protection` value, so B3 runs it again on the 3b head. Criterion 7 (「設定画面で設定を切り替えても、DUET のタブは再読み込みされない」) needs the popup and is new. Of the body bullets, 3b meets "e-class settings reach only e-class tabs, DUET tabs are never reloaded" (ECORE-003) and the e-class side of "content scripts watch only their own key" (`onSettingsChanged` watches only `deffica:eclass:settings`). DUET's content scripts arrive in unit 4, which must follow that bullet then; whether BASE-006 may be `Implemented` before that is open question 15. `extension/base/rulesets.js` and `extension/background.js` do not change.

Built in 3b but owned by other units (their status does not change here):
- **UI-003 (unit 5a).** ECORE-003's body already requires what UI-003 describes for the popup: only `*://eclass.doshisha.ac.jp/*` patterns in `chrome.tabs.query`, actions only after a successful save, no DUET tab touched, nothing while BetterE-class is enabled. 3b writes that code and its tests under the ECORE-003, SET-001 and BASE-006 IDs. UI-003 stays `Accepted` until 5a, whose dark-mode receiver makes its two real-Chrome criteria checkable (open question 4).
- **SET-003 (unit 4).** The popup half (lock `back` while `protection` is off) is built here only if the maintainer keeps it in 3b (open question 5, decided before Task 1).
- **COEX-003 (unit 5d).** Only the popup exception (no reload or message while `betterEclass === "enabled"`), because ECORE-003 states it.

Not in 3b: the NOTICE-COEX texts in the popup (5d), any e-class feature script, the dark-mode or schedule receivers (5a), `eclass:` types in the router (5c), Service Worker use of `eclass/utils/settings.js` (5c).

Where 3b leaves room:
- **5d notice slot.** Each panel gets the COEX notice between `<header class="panel-head">` and `<ul class="settings">`, outside every `.setting`, so search (which reads only `.setting` text) never matches it. 3b adds no element there.
- **5a.** UI-003's test criteria 1 to 3 (counted without its premise line 「次の条件は、どれも…」) are already the 3b tests named in Task 5; 5a re-runs them and adds the real-Chrome criteria 4 and 5.

## Global Constraints

- **Safety.** The popup writes only `deffica:eclass:settings`, `deffica:duet:settings` (in `chrome.storage.local`) and `deffica:base:popupCategory` (in the popup's `localStorage`). It never calls `chrome.tabs.*` for a DUET switch. Every `chrome.tabs.query` has a `url` inside `*://eclass.doshisha.ac.jp/*`. No new permission, host or external transmission (BASE-005, G-1). No real page content in fixtures: test tab URLs are `https://eclass.doshisha.ac.jp/webclass/`, `https://eclass.doshisha.ac.jp/webclass/course.php/course01/` and `https://duet.doshisha.ac.jp/gakusei/html/fb/fb010/FB01002G.html`.
- **Paths.** Popup: `extension/popup/popup.html`, `popup.css`, `popup.js`. e-class settings: `extension/eclass/utils/settings.js`. Inside `popup.html` every local reference is relative to `popup/` (`../icons/icon-128.png`, `../base/coex-reader.js`, `../eclass/utils/settings.js`, `../duet/core.js`).
- **Names** (implementation-plan section 4). Global `globalThis.DefficaEclass.settings` (was `BetterEclassUtils.settings`); `deffica:eclass:settings`; `deffica:base:popupCategory`; types `eclass:darkModeSettingChanged`, `eclass:scheduleSettingsChanged`; console prefix `[Deffica]`. The popup is outside BASE-003, so its classes (`shell`, `rail`, `category`, `setting`, `switch`, ...) keep their names.
- **No migration** (BASE-002). Drop `migrateFromSync`, the `betterEclass_` prefix and every `chrome.storage.sync` call (`EC:utils/settings.js:40,61-106,183-191`, `EC:popup.js:228-229`).
- **Fixed strings** are copied from the spec, one string per element, on one line with no line break inside the element, so `textContent` equals the spec text exactly. `popup.html` is not formatted by Prettier.
- **Modules.** Each new or changed file in `extension/`, `tools/` and `tests/` is UTF-8 without BOM, LF. Files loaded into one page share one global scope: `settings.js` stays an IIFE with no top-level name; `popup.js` keeps its top-level names (`EC:popup.js` style) and must not reuse `DefficaCoexReader` or `DefficaDuetCore`. No `type: "module"`.
- **Format.** 4 spaces, double quotes, printWidth 120. Never run Prettier on Markdown, YAML or HTML.
- **Source repositories** are read-only. Set `BD` and `EC` to the local BetterDuet and BetterE-class clones (ask the maintainer); do not write their absolute paths into any tracked file. `BD:` and `EC:` before a path mean `extension/` at v0.4.0 and v1.8.4; `EC tests/` means the repository's `tests/` at v1.8.4; numbers after a path are line numbers at those tags.
- **Verification before every task's last commit:** `node --test tests/*.test.js`, `node tools/spec-lint.js docs/spec`, `node --check` on changed JavaScript (including `tests/popup-dom.js`), `npx --yes prettier@3.3.3 --check "tools/**/*.js" "tests/**/*.js" "extension/**/*.{js,json,css}"`, JSON files parse, `git ls-files --eol` shows `i/lf w/lf` for new text files. Only the two commits of Task 2 are red by design (see below).
- **Scans of `extension/`** (any test that walks its files) skip `vendor/`, `icons/` and every top-level name starting with `_` (Chrome's `_metadata/`, as `tools/build-zip.js` does for BASE-007).
- **Commits:** `[gitmoji] English subject`, the emoji chosen with the `gitmoji` skill; no AI trailers; files staged by name (never `git add .` or `-A`, never `.superpowers/`); no push before Task 8.

## Review Focus

1. **A switch is shown but not wired to the storage the features read** (an id typo, a switch in the wrong panel, a key missing from `popupSettingKeys`). Expected: the switch ids of the e-class panels equal the keys of `DefficaEclass.settings.DEFAULT_SETTINGS`, the DUET ones equal `DefficaDuetCore.DEFAULT_SETTINGS`, and toggling each one changes exactly that item of its service key. Tests in Tasks 4 and 5.
2. **The popup writes a shape the readers do not read, or loses an item.** ECORE-001 turns BetterE-class's one-key-per-item writes into a read-modify-write of one object; two quick toggles could overwrite each other. And `DefficaDuetCore.readSettings` returns *effective* values (`back` forced off), so a popup that saved from it would write `back: false` while `protection` is off. Expected: e-class writes are serialized and keep every other item; DUET writes come from `normalizeSettings` and have exactly three items. Tests in Tasks 3 and 5.
3. **A settings change reloads or messages a DUET tab** (a query without `url`, a DUET switch wired to `applySettingChange`). Expected: no `chrome.tabs` call for DUET switches; every query pattern starts with `*://eclass.doshisha.ac.jp/`; the DUET tab in the fake tab list is never reloaded or messaged. Tests in Task 5, checks B2 and B3.
4. **The popup is opened while BetterDuet or BetterE-class is enabled.** Expected: switches still save; with BetterE-class `"enabled"` no e-class tab is reloaded or messaged; `"unknown"` and a missing result do not stop it (COEX-001); DUET switches never touch tabs anyway. Tests in Task 5, checks B3 and B4.
5. **Malformed stored values** (`deffica:eclass:settings` not an object, a non-boolean item; `deffica:duet:settings` with `"false"`; an unknown `deffica:base:popupCategory`; a throwing `localStorage`). Expected: e-class reads the defaults for a wrong-shaped value (Task 1 wording), DUET shows its defaults, the popup shows the first category and keeps working. Tests in Tasks 3 and 5.

## Commit order and red commits (implementation-plan section 5)

- Task 1 is a spec-only commit (needs the approval described there).
- Task 2 makes the verbatim-copy commit and the format-only commit. These two are the only red commits; both **fail tests by design**: `tests/eclass-settings.test.js` reads `extension/utils/settings.js` and `manifest.content_scripts[0]`, `tests/eclass-popup-settings.test.js` reads `extension/popup.html`, and neither exists at the new layout. The copy commit also fails the Prettier check (`popup.css`). Reviewers check these two commits only with the comparisons in Task 2 and do not report the red checks.
- The format commit holds `extension/popup/popup.css` only. Checked on 2026-12-12: of the copied files that CI's globs cover, only `popup.css` fails `prettier@3.3.3 --check` at width 120 (one custom property is joined onto one line); `popup.js`, `utils/settings.js` and the two tests pass. `popup.html` is outside the globs and stays unformatted.
- Task 3 turns both red files green: it deletes the manifest test from `tests/eclass-settings.test.js` (Task 6 rewrites it in `tests/manifest.test.js`) and points `tests/eclass-popup-settings.test.js` at `extension/popup/popup.html`. From Task 3 on every commit is green.
- `action.default_popup` and row E1 are added only in Task 6, so Chrome never loads a half-renamed popup. Load only the head of Task 6 or later into Chrome (section 5).
- Push only when the head is green (Task 8). The pull request is merged with a merge commit, not squashed.

---

### Task 1: Write the missing ECORE-001 behavior into the spec

**Files:**
- Modify: `docs/spec/services/eclass/architecture.md` (ECORE-001)

**Precondition:** the maintainer has answered decisions D1 and D2 (Open questions). D2 decides whether Tasks 4 and 5 build the SET-003 lock.

- [ ] **Step 1: Get the approval.** The maintainer approves the four bullets below, verbatim, as open question 1 (decision D1). Without that approval, stop here and ask. The approval covers exactly these bullets and nothing else; record its date (and any bullet the maintainer changed) in the pull request description.
  How each bullet relates to BetterE-class:
  - Bullet 2 (an item is returned as stored) matches the original (`EC:utils/settings.js:74-75`).
  - Bullet 4, the part "a missing item is passed as `undefined`", matches the original (`EC:utils/settings.js:153-169`, where Chrome gives `oldValue: undefined` for a key that did not exist).
  - **New decisions, no equivalent in the original (maintainer decides):** bullet 1 (a value that is not an object), because the original had no single object to be malformed; bullet 3 (a failed read before a write), because the original wrote one key without reading first (`EC:utils/settings.js:130-146`).
  - **Narrower than the original (maintainer decides):** bullet 4's "only the 13 items". The original passed every changed key that had its prefix (`EC:utils/settings.js:158-164`), known or not.
- [ ] **Step 2: Add the four bullets unchanged** (or as the maintainer changed them). The first two go at the end of the 「読み出し:」 list, the third at the end of the 「書き込み:」 list, and the fourth at the end of the 「変更の知らせ:」 list of ECORE-001. The status stays `Accepted`.

```markdown
- `deffica:eclass:settings` の値がオブジェクトでないとき（配列、`null`、文字列など）は、項目がないものとして読み、13個すべてを既定値にする
- オブジェクトにある項目は、値が真偽値でなくても、そのまま返す（BetterE-class の `utils/settings.js:74-75` と同じ）。値を書くのは設定画面だけで、設定画面は真偽値だけを書く
```

```markdown
- 書き込みの前の読み出しに失敗したときは、何も書かずに、保存の失敗として扱う（UI-002）
```

```markdown
- 前と後の値は、上の13個の項目だけを、保存されている値のまま（既定値で補わずに）比べる。値がオブジェクトでないときは、項目がないものとして比べる。項目がないときの値は `undefined` として渡す（BetterE-class で、項目ごとのキーがなかったときと同じ）
```

- [ ] **Step 3: Verify and commit.** `node tools/spec-lint.js docs/spec` is silent; `node --test tests/*.test.js` passes. Subject: `Define how ECORE-001 reads bad values and compares changes`.

### Task 2: Copy the BetterE-class popup and settings verbatim, then format

**Files:**
- Copy (`EC` v1.8.4): `extension/popup.html` → `extension/popup/popup.html`, `extension/popup.css` → `extension/popup/popup.css`, `extension/popup.js` → `extension/popup/popup.js`, `extension/utils/settings.js` → `extension/eclass/utils/settings.js`, `tests/settings.test.js` → `tests/eclass-settings.test.js`, `tests/popup-settings.test.js` → `tests/eclass-popup-settings.test.js`
- Not copied: `EC tests/debug-settings.test.js` (only its lines 31-36 are ported, in Task 5), any `BD:popup.*` file

- [ ] **Step 1: Verbatim copy.** Extract the six paths with `git -C "$EC" -c core.autocrlf=false -c core.eol=lf archive v1.8.4 <paths>` into a temporary directory outside the repository, copy them to the new paths, and run `git diff --no-index --exit-code <extracted> <new path>` for each (exit 0 for all). Subject: `Copy the BetterE-class popup and settings verbatim`.
- [ ] **Step 2: Confirm the expected failure.** `node --test tests/*.test.js` fails in `eclass-settings` (no `extension/utils/settings.js`, no `content_scripts`) and `eclass-popup-settings` (no `extension/popup.html`); all other files pass.
- [ ] **Step 3: Format commit.** Run `npx --yes prettier@3.3.3 --write extension/popup/popup.css` only. Then `npx --yes prettier@3.3.3 --check extension/popup/popup.js extension/eclass/utils/settings.js tests/eclass-settings.test.js tests/eclass-popup-settings.test.js` passes without changes. Reviewers re-run the same command on the parent commit and compare. Subject: `Format the copied popup stylesheet`.

### Task 3: The e-class settings part (ECORE-001)

**Files:**
- Modify: `extension/eclass/utils/settings.js`, `tests/eclass-settings.test.js`, `tests/eclass-popup-settings.test.js` (one path string)

**Interfaces:**
- Produces `globalThis.DefficaEclass.settings` (the IIFE sets `globalThis.DefficaEclass = globalThis.DefficaEclass || {}`; it must not touch `window`, so the Service Worker can load it in 5c):
  - `SETTINGS_KEY === "deffica:eclass:settings"`
  - `DEFAULT_SETTINGS`: the 13 items and values of `EC:utils/settings.js:8-37`, same order
  - `getSettings(keys?: string[] | null): Promise<object>`: returns only the requested keys (all 13 when `keys` is null; `EC:utils/settings.js:63,72`); reads `SETTINGS_KEY` once; an own property of the stored object is returned as stored, anything else is its default; a stored value that is not a plain object (array, `null`, string) counts as `{}`; on any failure logs `[Deffica] Failed to get settings:` and returns the defaults of the requested keys
  - `getSetting(key): Promise<unknown>`
  - `setSettings(partial: object): Promise<boolean>`: runs on one promise chain per page; each run reads the stored object, copies it (or `{}` for a wrong shape, keeping unknown items), assigns `partial`, and writes `{ [SETTINGS_KEY]: next }`; returns `false` without writing when the read fails, `false` when the write fails, else `true`; on either failure logs `[Deffica] Failed to set settings:` with the error (`EC:utils/settings.js:143`)
  - `setSetting(key, value): Promise<boolean>` = `setSettings({ [key]: value })`
  - `onSettingsChanged(callback): () => void`: listens to `chrome.storage.onChanged`; ignores other areas and changes without `SETTINGS_KEY`; compares `oldValue` and `newValue` (a wrong shape counts as `{}`) over the 13 keys only, with `!==`; calls `callback(changes, "local")` once with `{ [item]: { oldValue, newValue } }` for the changed items only, never with an empty object. Callers keep reading `changes.<item>.newValue` (`EC:course-toc-sidebar.js:40`)
  - Removed: `migrateFromSync`, `STORAGE_PREFIX`

- [ ] **Step 1: Rewrite the tests** in `tests/eclass-settings.test.js`. Keep the harness shape of `EC tests/settings.test.js:6-53` (fake areas in one `node:vm` context), point it at `extension/eclass/utils/settings.js` through `path.join(__dirname, ...)`, read `context.DefficaEclass.settings`, record every `sync.get`, `local.set` and `onChanged.addListener`/`removeListener` call, and let `get` and `set` be made to reject. Replace the five migration and prefix tests (`:55-99`) by the tests below. **Delete** the manifest test (`:101-109`) from this file in this task; Task 6 rewrites it in `tests/manifest.test.js` (implementation-plan section 6). In the same commit, change only the path string in `tests/eclass-popup-settings.test.js` (`EC tests/popup-settings.test.js:6`) from `"extension/popup.html"` to `"extension/popup/popup.html"` (the test runs from the repository root), so that file passes against the copied popup until Task 4 replaces it.

```js
// "ECORE-001: an empty storage gives the thirteen defaults"       getSettings() deepEqual the ECORE-001 table
//     (13 keys exactly: video 3 false, enableDirectDownload/enableNewTab/enableAttachmentTab/preventMessagePopup/
//     enableDeadlineHighlight/enableTocSidebar true, hideSaturday/hide67thPeriod/enableDarkMode/debugMode false)
// "ECORE-001: one stored item is used and the other twelve are defaults"   { enableDarkMode: true }
// "ECORE-001: a failing read returns the defaults and does not throw"      get rejects, and get throws:
//     getSettings() -> 13 defaults; getSetting("debugMode") -> false
// "ECORE-001, BASE-002: the originals' keys and chrome.storage.sync are not read"
//     local { betterEclass_enableDarkMode: true, enableDarkMode: true }, sync { enableDarkMode: true }:
//     enableDarkMode false; sync.get called 0 times; local.set called 0 times
// "ECORE-001: a stored value of the wrong shape reads as the defaults"     "x", [], null -> 13 defaults;
//     { enableDarkMode: "yes" } -> enableDarkMode "yes" (returned as stored)
// "ECORE-001: setSettings changes only the given item"    stored { enableDarkMode: true, extra: 1 };
//     setSettings({ hideSaturday: true }) -> true; one set call whose only key is deffica:eclass:settings, value
//     deepEqual { enableDarkMode: true, extra: 1, hideSaturday: true }
// "ECORE-001: two overlapping writes keep both items"     get resolves only after the test releases it; start
//     setSettings({ hideSaturday: true }) and setSettings({ enableDarkMode: true }) without awaiting; release;
//     final stored value has both true; the second get started after the first set finished
// "ECORE-001: a failed read or write is reported and a failed read writes nothing"
//     get rejects -> false and 0 set calls; set rejects -> false; a later setSettings still runs
// "ECORE-001: a change passes only the items that changed"
//     { hideSaturday: false, enableDarkMode: false } -> { hideSaturday: true, enableDarkMode: false }:
//     one call, args deepEqual [{ hideSaturday: { oldValue: false, newValue: true } }, "local"]
// "ECORE-001: other keys, other areas and unchanged items do not call back"
//     deffica:duet:settings only; deffica:eclass:ui:pinnedCourses only; the e-class key in area "session";
//     identical old and new; an unknown item only -> 0 calls
// "ECORE-001: a missing old value is passed as undefined"   oldValue undefined, newValue { hideSaturday: true }
//     -> [{ hideSaturday: { oldValue: undefined, newValue: true } }, "local"]
// "ECORE-001: the unsubscribe function removes the listener"
// "ECORE-001: settings.js runs without window"              vm context with only chrome: no throw,
//     DefficaEclass.settings.getSettings is a function
// "ECORE-001: extension/ has no storage.sync call and no betterEclass_ string"
//     every file under extension/ (skipping vendor/, icons/ and top-level "_" names): no /chrome\.storage\.sync/,
//     no /betterEclass_/
```

  The last test fails until Task 5 renames `popup.js` (`EC:popup.js:49`). Mark it with `{ todo: "popup.js is renamed in Task 5" }` here and remove the `todo` in Task 5.
- [ ] **Step 2: Run** `node --test tests/eclass-settings.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the interface by editing the copied file, changing nothing else: the key and the object read (replacing `:61-106`), the chained read-modify-write (replacing `:114-146`), the diffing listener (replacing `:153-177`), removing `migrateFromSync` (`:183-191`), the export (`:193-204`), the header comment (`:1-2`, which names BetterE-class; say "Settings of Deffica's e-class part"), and the console prefix.
- [ ] **Step 4: Run** all verification commands. Expected: all pass (the scan test shows as `todo`).
- [ ] **Step 5: Commit.** Subject: `Store the e-class settings in one Deffica key`.

### Task 4: The unified screen: markup, style and static tests

**Files:**
- Create: `tests/popup-dom.js` (helper; its name does not end in `.test.js`, so the test glob skips it), `tests/popup.test.js`
- Modify: `extension/popup/popup.html`, `extension/popup/popup.css`, `tests/eclass-popup-settings.test.js`

**Interfaces:**
- `tests/popup-dom.js` exports `parseHtml(source: string): FakeDocument` and `readPopup(): FakeDocument` (parses `extension/popup/popup.html`). Task 5 adds `loadPopup`.
  - The parser accepts the subset `popup.html` uses: `<!doctype>`, elements, double-quoted and bare attributes, text, the void elements `meta`, `link`, `img`, `input`, `br`, written with or without the self-closing `/>` (`EC:popup.html:4,5,7,13,29,78`), and start tags whose attributes span several lines (`EC:popup.html:22-29`). It throws on `<!--`, on `&` in text or attributes, and on a mismatched end tag, so a later markup change cannot silently fall outside the helper.
  - `FakeElement`: `tagName`, `id`, `getAttribute`/`setAttribute`/`removeAttribute`/`hasAttribute`, `classList.add/remove/contains/toggle(name, force?)`, `className`, `dataset` (reflects `data-*`, camelCase), `hidden` and `tabIndex` (reflect their attributes), `checked` (property, initially the presence of the attribute), `value`, `title`, `textContent` (get: all descendant text concatenated, no whitespace change; set: replaces the children), `children`, `parentElement`, `closest`, `querySelector`, `querySelectorAll`, `addEventListener`, `removeEventListener`, `dispatchEvent` (bubbles to ancestors and the document), `focus` (sets `document.activeElement`), `click` (dispatches `click`; when not `defaultPrevented` on a checkbox, flips `checked` and dispatches `change`). Browsers flip `checked` before the `click` listeners run and revert it on `preventDefault`; this helper flips it after them, so no `click` listener in `popup.js` may read `checked`.
  - Selectors: comma lists of compound selectors made of a tag, `.class`, `#id`, `[attr]`, `[attr="value"]`, joined by the descendant combinator. Anything else throws.
  - `FakeDocument`: `documentElement`, `getElementById`, `querySelector`, `querySelectorAll`, `addEventListener`, `dispatchEvent`, `activeElement`.
  - If `popup.js` needs more, extend the helper in the same commit and cover the addition in `tests/popup.test.js`.

- [ ] **Step 1: Write the failing static tests.** In `tests/popup.test.js` (all on `readPopup()`; `CORE = require("../extension/duet/core.js")`, e-class defaults from running `settings.js` in `node:vm`):

```js
// "UI-001: one popup page, and every category is under one service heading"
//     extension/ (skipping vendor/, icons/ and top-level "_" names) holds exactly one .html file,
//     popup/popup.html; the children of
//     nav.categories, in order, are: heading e-class, tabs video files top course appearance developer,
//     heading DUET, tabs protection links. A heading is .category-heading with data-service ("eclass"|"duet")
//     and textContent "e-class" | "DUET"; every .category[role="tab"] has data-service equal to the heading
//     before it; all data-category values differ
// "UI-001: each panel holds the switches of its own service only"   every section.panel has data-service equal
//     to its tab's; the input.switch ids of the eclass panels, in document order, equal
//     Object.keys(DefficaEclass.settings.DEFAULT_SETTINGS) as a set, the duet ones equal
//     Object.keys(CORE.DEFAULT_SETTINGS) as a set; each panel's aria-labelledby is its tab's id
// "UI-002: the two rail links are exact"         .rail-links a: 使い方 -> https://github.com/kmch4n/Deffica#readme,
//     不具合の報告 -> https://github.com/kmch4n/Deffica/issues/new/choose; both target="_blank", rel="noopener"
// "UI-002: every switch is a role=switch checkbox inside its label"   every input.switch: type="checkbox",
//     role="switch", closest("label") is not null and its for attribute equals the input id
// "UI-002: language, list label, width, focus, color scheme and motion"   html lang="ja"; nav aria-label=
//     "設定のカテゴリ", role="tablist", aria-orientation="vertical"; popup.css contains "width: 640px",
//     ":focus-visible", "@media (prefers-color-scheme: dark)", "@media (prefers-reduced-motion: reduce)"
// "UI-002: the status region and the search empty text exist"   p#status role="status"; p#searchEmpty hidden
// "UI-004: the search field"                     label[for="settingSearch"] text "設定を検索"; input#settingSearch
//     type="search", placeholder="設定を検索", autocomplete="off", spellcheck="false"
// "SET-001: the DUET categories hold their switches"   panel protection: [protection, back]; panel links: [links]
// "SET-001: DUET texts are exact"                category names 保護と操作, リンク; summaries
//     "DUET のログアウトを防ぐ仕組みと、ブラウザの「戻る」", "DUET の外のページへのリンクの開き方"; per switch
//     .setting-name, .setting-desc as in the SET-001 table; .setting-note "DUET の画面を次に移ったときから効きます"
//     on all three; .setting-warn of protection "オフにすると DUET 本来の動きに戻り、2つ目のタブや再読み込みでログアウトすることがあります"
// "SET-003: the back lock text is exact and hidden at first"   (only if open question 5 keeps the lock in 3b)
//     span#back-lock.setting-lock inside the back label, hidden, text "タブとセッションの保護がオフの間は使えません"
```

  In `tests/eclass-popup-settings.test.js`, replace `EC tests/popup-settings.test.js:5-26` by:

```js
// "ECORE-002: the e-class categories, in order, with their switches in order"
//     video [enableVideoAutoAdvance, enableVideoMute, enableVideoMergeDownload]; files [enableDirectDownload,
//     enableNewTab, enableAttachmentTab, preventMessagePopup]; top [enableDeadlineHighlight, hideSaturday,
//     hide67thPeriod]; course [enableTocSidebar]; appearance [enableDarkMode]; developer [debugMode]
// "ECORE-002: category names, summaries and the debugMode texts are exact"   the ECORE-002 table (tab
//     .category-name and panel .panel-title both equal the name; .panel-summary the summary); debugMode
//     name "デバッグモード", desc "コンソールに詳細なデバッグ情報を表示します", no .setting-note
// One test per requirement, each comparing .setting-name, .setting-desc and .setting-note (or its absence)
// with the requirement's table:
// "VIDEO-001: the three video switch texts"      no note on any
// "FILE-001: the three file switch texts"        note "切り替えると、開いている e-class のページを再読み込みします"
// "MSG-001: the message switch text"             same note
// "DUE-001: the deadline switch text"            same note
// "TOP-001: the two timetable switch texts"      no note
// "PAGE-001: the table-of-contents switch text"  note "切り替えると、開いているコースページを再読み込みします"
// "LOOK-001: the dark mode switch text"          .setting-name's own text (without .tag) trimmed "ダークモード",
//     .tag "Beta", desc "e-classをダークテーマで表示します", no note
```

- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Edit `popup.html`** (change nothing else in `EC:popup.html`):
  - `<title>Deffica の設定</title>` (`:6`; open question 8); brand image `../icons/icon-128.png`, brand name `Deffica` (`:13-15`)
  - inside `nav.categories`: `<div class="category-heading" role="presentation" data-service="eclass">e-class</div>` before the six e-class tabs, and `<div class="category-heading" role="presentation" data-service="duet">DUET</div>` followed by two tabs written like the e-class ones: `id="tab-protection"`, `aria-controls="panel-protection"`, `data-category="protection"`, name 保護と操作; `tab-links`, `panel-links`, `links`, name リンク. Every tab gets `data-service`
  - rail links: the two UI-002 URLs (`:60-61`)
  - every panel gets `data-service`; after the developer panel add the panels `panel-protection` and `panel-links` (`hidden`), structured like the e-class ones, with the SET-001 texts. Inside the protection label, between `.setting-desc` and `.setting-note`: `<span class="setting-warn" id="protection-warn">` with the SET-001 caution, and the input carries `aria-describedby="protection-warn"`; inside the back label (only if open question 5 keeps the lock in 3b): `<span class="setting-lock" id="back-lock" hidden>タブとセッションの保護がオフの間は使えません</span>` (markup as `BD:popup.html:66-104`, texts on one line)
  - scripts, in this order: `../base/coex-reader.js`, `../eclass/utils/settings.js`, `../duet/core.js`, `popup.js` (`:248-249`)
- [ ] **Step 4: Edit `popup.css`**: a `.category-heading` rule (`font-size: var(--text-2xs)`, `font-weight: 600`, `color: var(--color-muted)`, `padding: var(--space-sm) var(--space-xs) var(--space-3xs)`); from BetterDuet, `--color-warn` in both color schemes (`BD:popup.css:21,69`), the `.setting-warn` rule (`:322-326`); only if open question 5 keeps the lock in 3b, also its `.setting-lock` selector, `.setting-lock[hidden]` (`:328-330`) and the `aria-disabled` rules (`:332-348`). Keep `body` at 640 × 560 px (`EC:popup.css:91-92`; Issue #14) and `.categories { overflow-y: auto; }` (`:196-202`), so the eight categories and two headings scroll inside the rail.
- [ ] **Step 5: Run** all verification commands. Expected: PASS.
- [ ] **Step 6: Commit.** Subject: `Build the settings screen for both services`.

### Task 5: Popup behavior (UI-001, UI-002, UI-004, UI-005, ECORE-001, ECORE-003, SET-002, BASE-006)

**Files:**
- Modify: `extension/popup/popup.js`, `tests/popup-dom.js`, `tests/popup.test.js`, `tests/eclass-popup-settings.test.js`, `tests/eclass-settings.test.js` (remove the `todo`)

**Interfaces:**
- `tests/popup-dom.js` adds `loadPopup(options?): Promise<Harness>`:
  - options: `local` (initial `chrome.storage.local` items), `tabs` (default: `{ id: 1, url: "https://eclass.doshisha.ac.jp/webclass/" }`, `{ id: 2, url: "https://eclass.doshisha.ac.jp/webclass/course.php/course01/" }`, `{ id: 3, url: "https://duet.doshisha.ac.jp/gakusei/html/fb/fb010/FB01002G.html" }`), `sendMessageFails` (tab ids), `localStorage` (initial items, or `"throw"` to make every call throw)
  - it parses `popup.html`, runs every `<script src>` of the page in document order in one `node:vm` context (`window` and `globalThis` are the context; `document`, `chrome`, `localStorage`, `console`, fake `setTimeout`/`clearTimeout`), dispatches `DOMContentLoaded`, then settles
  - fake `chrome`: `runtime.getManifest()` returns `extension/manifest.json`; `runtime.onMessage.addListener` counts calls; `storage.local.get/set` (async; `set` fires `storage.onChanged`); `tabs.query({ url })` returns the tabs whose URL matches the Chrome match pattern (`*` scheme = `http` or `https`; `*` in host or path = any text); `tabs.reload(id)`; `tabs.sendMessage(id, message, callback?)` returns a promise that rejects for `sendMessageFails`
  - returns `{ document, chrome, storage: { items, sets, failSet }, calls: { query, reload, sendMessage }, localStorageItems, clock: { tick(ms) }, settle(), toggle(id), type(text), key(element, key) }`; `storage.failSet = true` makes later `set` calls reject; `toggle` clicks the switch and settles; `settle` waits until no promise job is pending

- [ ] **Step 1: Write the failing behavior tests.** In `tests/popup.test.js`:

```js
// "UI-001, UI-002: the rail shows Deffica and the manifest version"   .brand-name "Deffica"; #version "v0.1.0"
//     (= "v" + manifest.version)
// "UI-002: the count follows the switch at once"   appearance count "0/1", title "1項目中0項目がオン"; click
//     enableDarkMode; before settling: "1/1", title "1項目中1項目がオン"
// "UI-002: a failed e-class save reverts the switch and shows the message for about 4 s"   failSet; toggle
//     hideSaturday: checked false, aria-invalid "true", #status "設定を保存できませんでした。もう一度切り替えてください";
//     tick(3999) unchanged; tick(1) -> ""; toggling again with set working removes aria-invalid, #status stays ""
// "UI-002, SET-002: a failed DUET save reverts the switch the same way"   toggle links
// "UI-004: ダーク, ﾀﾞｰｸ and ダー ク find only the dark mode switch"   for each: visible switches (own .setting not
//     hidden and its panel not hidden) are exactly [enableDarkMode]; nav.categories has is-searching
// "UI-004: a word only in a DUET description shows that switch while an e-class category is open"
//     click tab video; type "休止" -> visible exactly [protection]
// "UI-004: the search covers the whole item text, as BetterE-class does"   (open question 16; ported as-is from
//     EC:popup.js:166-167) type "ログアウトすることがあります" (only in the protection .setting-warn) -> visible
//     exactly [protection]. If the maintainer narrows the search, this test changes with popup.js
// "UI-004: no match shows the message and Escape restores the category"   type "zzz": #searchEmpty not hidden,
//     text "「zzz」に一致する設定はありません"; Escape on the input: value "", #searchEmpty hidden, only the selected
//     panel visible with all its switches, is-searching removed
// "UI-004: choosing a category during a search clears it"   type "ダーク"; click tab files: value "", the four
//     files switches visible, other panels hidden
// "UI-004: arrow keys, Home and End move through both services as one list"   focus tab video; ArrowDown x5 ->
//     developer; ArrowDown -> protection; ArrowDown -> links; ArrowDown -> video; ArrowUp -> links; Home -> video;
//     End -> links. After each key the target is document.activeElement and its panel is the only one visible
// "UI-004: only the selected category is in the tab order"   after load and after each move above: the selected
//     tab tabIndex 0 and aria-selected "true", every other tab -1 and "false"
// "UI-005: the stored category is restored and each choice is stored"   localStorage
//     { "deffica:base:popupCategory": "links" } -> links selected; click appearance -> the item is "appearance";
//     no other localStorage key was written
// "UI-005: a missing, unknown or old-style key shows the first category"   {}, { "deffica:base:popupCategory":
//     "nope" }, { betterEclass_popupCategory: "links" } -> video selected, no exception
// "UI-005: a throwing localStorage still shows the first category and saves switches"   localStorage "throw":
//     video selected; toggle enableVideoMute -> stored deffica:eclass:settings.enableVideoMute true
// "SET-002: invalid stored DUET values show the defaults"   { protection: "false", back: 0 } -> all three checked
// "SET-002: the popup writes only the three DUET items"   local { "deffica:duet:settings": { protection: true,
//     back: true, links: true, extra: 1 } }; toggle links -> value deepEqual { protection: true, back: true,
//     links: false }; every set call's only key is deffica:duet:settings
// "SET-002: two quick DUET toggles are both saved"   click links and back without settling, then settle -> both false
// "SET-003: back is locked while protection is off and its stored value is kept"   (only if open question 5
//     keeps the lock in 3b) local { protection: false,
//     back: true, links: true }: back unchecked, aria-disabled "true", aria-describedby "back-lock", #back-lock
//     visible, count of protection "0/2"; click back: defaultPrevented, no set call; toggle protection -> back
//     checked, no aria-disabled, #back-lock hidden; stored back is true after every step
// "BASE-006, SET-001: a DUET switch touches no tab"   toggle protection, back, links: calls.query, calls.reload,
//     calls.sendMessage all empty (also UI-003 criterion 2, checked again in 5a)
// "BASE-006: an e-class switch never reloads or messages a DUET tab"   toggle each of the 13 switches twice:
//     tab 3 never in calls.reload or calls.sendMessage; every calls.query url starts with
//     "*://eclass.doshisha.ac.jp/" (also UI-003 criterion 1)
// "UI-001, BASE-002: a switch writes only its own service's key"   e-class switch -> set keys only
//     deffica:eclass:settings; DUET switch -> only deffica:duet:settings
// "BASE-001: the popup adds no runtime.onMessage listener"   count 0 after load
// "UI-001: popup.js declares each function name once"   the names captured by /^\s*(?:async\s+)?function\s+(\w+)/gm
//     in popup.js have no duplicates, and none of them is a global of the other three scripts of the page
//     (compare with the globals those scripts leave in the vm context, not a regex over their source: their
//     functions inside an IIFE are not global and do not count)
```

  (In this file and the next, "UI-003 criterion N" counts UI-003's acceptance criteria without its premise line.)

  In `tests/eclass-popup-settings.test.js` (coex absent unless stated: local `"deffica:base:coex": { betterDuet: "absent", betterEclass: "absent" }`):

```js
// "ECORE-001, ECORE-002: an empty storage shows every e-class switch at its default"   checked equals
//     DEFAULT_SETTINGS for all 13 (covers the 最初は criteria of LOOK-001, PAGE-001, TOP-001, DUE-001, MSG-001,
//     FILE-001, VIDEO-001)
// "ECORE-001: toggling hideSaturday keeps the stored enableDarkMode"   local { "deffica:eclass:settings":
//     { enableDarkMode: true } }; toggle hideSaturday -> stored { enableDarkMode: true, hideSaturday: true }
// "ECORE-002: the stored category appearance is restored"   localStorage appearance -> appearance selected
// "ECORE-003: enableNewTab reloads every e-class tab once"   calls.query deepEqual [{ url: "*://eclass.doshisha.ac.jp/*" }];
//     calls.reload deepEqual [1, 2]
// "ECORE-003: the five reload items reload e-class tabs only"   same for enableAttachmentTab,
//     enableDirectDownload, preventMessagePopup, enableDeadlineHighlight (fresh harness each)
// "ECORE-003: enableTocSidebar reloads course pages only"   query url "*://eclass.doshisha.ac.jp/webclass/course.php*";
//     reload [2]
// "ECORE-003: enableDarkMode sends the dark mode message and reloads nothing"   sendMessage to 1 and 2 with
//     { type: "eclass:darkModeSettingChanged", settings: { enableDarkMode: true } }; reload []
// "ECORE-003: hideSaturday sends both schedule values"   query url "*://eclass.doshisha.ac.jp/webclass/*";
//     message { type: "eclass:scheduleSettingsChanged", settings: { hideSaturday: true, hide67thPeriod: false } }
// "ECORE-003, VIDEO-001: the video switches and debugMode touch no tab"   each of the four: query, reload,
//     sendMessage empty
// "ECORE-003: a failed save reaches no tab"   failSet; toggle enableNewTab -> query and reload empty
// "ECORE-003: a failed message does not stop the next one or show an error"   sendMessageFails [1];
//     toggle enableDarkMode -> tab 2 still messaged; #status ""
// "ECORE-003: nothing reaches the tabs while BetterE-class is enabled"   coex { betterDuet: "absent",
//     betterEclass: "enabled" }; toggle enableNewTab, enableDarkMode, hideSaturday -> each saved; query, reload,
//     sendMessage empty (COEX-003's popup exception)
// "ECORE-003: an unknown or missing detection result does not stop it"   coex { ..., betterEclass: "unknown" },
//     and no coex key -> enableNewTab reloads [1, 2]
// "ECORE-003: every tabs.query in the popup names an e-class url"   source of extension/popup/*.js: the number
//     of "chrome.tabs.query(" equals the number of matches of /chrome\.tabs\.query\(\{\s*url:\s*"([^"]+)"/, and
//     every captured url starts with "*://eclass.doshisha.ac.jp/" (also UI-003 criterion 3)
// "ECORE-003: no textbook-only reload for debugMode"   ported from EC tests/debug-settings.test.js:31-36:
//     popup.js does not match /reloadTextbookPages/ or /txtbk_\*\.php/
```

- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Edit `popup.js`**, keeping the structure of `EC:popup.js`:
  - `settingsAPI = globalThis.DefficaEclass.settings` (`:2`); `LAST_CATEGORY_KEY = "deffica:base:popupCategory"` (`:49`); `popupSettingKeys`, `fallbackSettings` and `applySettingChange` keep their content (`:3-47`)
  - message types `eclass:darkModeSettingChanged` (`:262`) and `eclass:scheduleSettingsChanged` (`:279`); console messages keep their text; nothing else in `:238-317` changes
  - `initializeUI` (`:224-236`): drop `migrateFromSync`; after the e-class switches, load and render the DUET switches (below)
  - `setupSwitches` (`:200-221`): after a successful save, call `applySettingChange[key]` only when `isEclassStopped()` resolves `false`. `isEclassStopped` reads `DefficaCoexReader.COEX_KEY` from `chrome.storage.local` at that moment, runs it through `normalizeCoex`, and returns `betterEclass === "enabled"`; a failed read counts as `"unknown"` (not stopped). It does not wait for a missing key (open question 2)
  - DUET switches, written after `BD:popup.js:10-97` (reference, not copied). `popup.js` is one global scope, so a second function declaration with an e-class name (`loadSettings`, `setupSwitches`, `updateCounts`, `showError`, ...) would silently replace the first; the DUET part therefore uses only these new names: `duetSettingKeys`, `duetStored`, `loadDuetSettings`, `saveDuetSettings`, `renderDuet`, `setupDuetSwitches`, plus `isEclassStopped` above.
    - `const duetSettingKeys = Object.keys(DefficaDuetCore.DEFAULT_SETTINGS)`; `let duetStored = DefficaDuetCore.normalizeSettings(null)`
    - `loadDuetSettings()` reads `DefficaDuetCore.SETTINGS_KEY` and returns `normalizeSettings(value)` (defaults on failure); `saveDuetSettings(next)` writes `{ [SETTINGS_KEY]: next }` and returns `true`, or `false` on failure
    - `renderDuet()` sets each DUET switch to `effectiveSettings(duetStored)`; if open question 5 keeps the lock in 3b, it also sets or removes `aria-disabled="true"` and `aria-describedby="back-lock"` on `back` when `duetStored.protection` is false and toggles `#back-lock` `hidden` (`BD:popup.js:44-61`); then it calls `updateCounts()`
    - `setupDuetSwitches()`: with the lock, a `click` listener on `back` calls `preventDefault()` while `aria-disabled` is `"true"` (`BD:popup.js:78-83`); on `change`, keep `previous`, set `duetStored = { ...duetStored, [key]: input.checked }`, remove `aria-invalid`, `renderDuet()`, `await saveDuetSettings(duetStored)`; on failure restore `previous`, `renderDuet()`, set `aria-invalid="true"` and call `showError(...)` with the same text (`BD:popup.js:84-95`)
    - DUET switches never call `applySettingChange`, `chrome.tabs` or `isEclassStopped`
  - `DOMContentLoaded` (`:320-326`) calls, in this order: `restoreCategory()`, `setupCategories()`, `setupSearch()`, `setupSwitches()`, `setupDuetSwitches()`, `initializeUI()`; `initializeUI` ends with `duetStored = await loadDuetSettings(); renderDuet();`
  - the category, search and count functions (`:71-196`) do not change: they already treat all tabs, panels and `.setting` items of both services as one list
- [ ] **Step 4: Run** all verification commands, then `git grep -IinE "bd-|bec-|betterEclass|BetterE-class|betterduet|better-eclass" -- extension ":!extension/vendor"`: only the COEX-001 names and fields from 3a remain.
- [ ] **Step 5: Commit.** Subject: `Save both services' switches and reach e-class tabs only`.

### Task 6: Wire the manifest (UI-001, row E1)

**Files:**
- Modify: `extension/manifest.json`, `tests/manifest.test.js`

- [ ] **Step 1: Write the failing tests.** All in `tests/manifest.test.js`, because each reads `manifest.json` (implementation-plan section 6 gathers the manifest tests of `EC tests/settings.test.js` there). From `BD tests/manifest.test.js:58-75` and `EC tests/settings.test.js:101-109`:

```js
// "UI-001, SET-001: the toolbar icon opens popup/popup.html, and every file it loads exists"
//     action.default_popup === "popup/popup.html"; every (?:src|href)="([^"#:]+)" in it resolves from
//     extension/popup/ to an existing file inside extension/; the <script src> list deepEqual
//     ["../base/coex-reader.js", "../eclass/utils/settings.js", "../duet/core.js", "popup.js"]
// "SET-001: the popup has one role=switch checkbox per DUET setting, each inside its label"
//     for each key of core.DEFAULT_SETTINGS: <label class="setting-row" for="<key>"> and an input with that id
//     and role="switch"
// "ECORE-001: the e-class settings row comes first and runs in every frame at document_start"
//     content_scripts[0]: matches ["*://eclass.doshisha.ac.jp/*"], js ["base/coex-reader.js",
//     "eclass/utils/settings.js"], run_at "document_start", all_frames true, no css, no world; no other row
//     with an eclass match comes before it
// "COEX-001: the E1 scripts load in one content-script context and the reader waits for a later write"
//     run manifest.content_scripts[0].js in order in one node:vm context (window = context, fake chrome):
//     no exception, DefficaCoexReader and DefficaEclass.settings exist; readCoex with fake timers: nothing
//     stored, a value written at 3000 ms resolves with that value; nothing written -> pending at 4999 ms,
//     both "unknown" at 5000 ms
```

- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Edit `manifest.json`:** add `"default_popup": "popup/popup.html"` to `action`, and `content_scripts` with the single row E1: `{ "matches": ["*://eclass.doshisha.ac.jp/*"], "js": ["base/coex-reader.js", "eclass/utils/settings.js"], "run_at": "document_start", "all_frames": true }`. No other key changes.
- [ ] **Step 4: Run** all verification commands. The existing tests `"BASE-005: every content script match is on the two hosts"` and `"BASE-005: every referenced file exists"` now check the popup and E1.
- [ ] **Step 5: Commit.** Subject: `Open the settings screen from the toolbar and load the e-class settings`.

### Task 7: Documents

**Files:**
- Modify: `docs/DEVELOPMENT.md` (test table), `AGENTS.md` ("Where Things Are")

- [ ] **Step 1:** add to the DEVELOPMENT.md table (Japanese): `tests/eclass-settings.test.js`（e-class の設定の係、ECORE-001）, `tests/eclass-popup-settings.test.js`（設定画面の e-class のまとまりと、e-class のタブへの伝え方。ECORE-002、ECORE-003）, `tests/popup.test.js`（設定画面の枠組みと DUET のまとまり。UI-001、UI-002、UI-004、UI-005、SET-001、SET-002）, and a note that `tests/popup-dom.js` is the fake DOM used by the two popup tests, not a test file. Update the `tests/manifest.test.js` row (設定画面と行 E1).
- [ ] **Step 2:** in AGENTS.md "Where Things Are", add one line: `extension/popup/` — the settings screen for both services (UI-001); `tests/popup-dom.js` — the fake DOM for popup tests.
- [ ] **Step 3: Verify and commit.** Relative links resolve; all verification commands pass. Subject: `Document the settings screen tests`.

### Audit gate after Task 7 (controller)

- [ ] Have a fresh subagent audit the branch against the spec and this plan (AGENTS.md) and fix the findings in new commits. Only then does the maintainer run checks B1 to B5, and only after them Task 8 changes statuses. If anything under `extension/` changes after a check, run the affected checks again.

### Task 8: Record the results and push

**Precondition:** the audit gate is passed, the maintainer has done checks B1 to B5 on that head and reported the results, and the maintainer has answered decisions D3, D4 and D5 (Open questions). If a decision asks for a code or spec change in 3b, make it in new commits and repeat the audit gate and the affected checks first. A requirement whose manual check is not done or failed stays `Accepted`, and the unit is not finished.

**Files:**
- Modify: `docs/spec/architecture.md` (BASE-005 確認方法, BASE-006, UI-001, UI-002 only as open question 6 allows, UI-004, UI-005, COEX-001 確認方法), `docs/spec/services/eclass/architecture.md` (ECORE-001 to ECORE-003; the `tabs` row of 「確かめていないこと」), the seven e-class feature files (LOOK-001, PAGE-001, TOP-001, DUE-001, MSG-001, FILE-001, VIDEO-001; FILE's `tabs.create` row of 「確かめていないこと」), `docs/spec/services/duet/features/settings.md` (SET-001, SET-002)

- [ ] **Step 1: Set the statuses to `Implemented`** and write each 「確認方法」 line in Japanese: the test files and test names of the coverage table, and for each manual check the steps done and the observed result (not only "B1"), with the real date and Chrome version. Update each file's 最終更新 line. That is 17 requirements; for UI-002 and BASE-006, follow the answers to D3 and D5 (a D5 (b) keeps BASE-006 `Accepted` with a note that unit 4 finishes it, and the pull request says so).
  - **The `tests/spec.test.js` trap in `settings.md`:** its old-name check is case-insensitive (`OLD_DUET_NAMES`, `tests/spec.test.js:183-207`) and catches `betterduet`, `bd-`, `data-bd-link` and `--bd-` in any spelling, plus a bare lowercase `guard`. So the new lines must not name BetterDuet's popup category key, BetterDuet itself, or any `bd-` name, even in B1's result. Write the Deffica names (`deffica:base:popupCategory`, `duet_guard`) or describe the original in words (「元の拡張機能のカテゴリのキーは残っていない」).
- [ ] **Step 2: Rewrite the 3b notes the 3a records left.**
  - BASE-005 (stays `Implemented`): replace 「`chrome.tabs` の呼び出しが動くことは、段階 3b で確かめる」 with what B2 showed: `tabs.query` with an e-class URL and `tabs.reload` worked without the `tabs` permission; `tabs.sendMessage` to a tab without a receiver failed only with 「Receiving end does not exist」, not a permission error; delivery to a receiver is checked in 5a (UI-003); `tabs.create` with `index` (B2 step 6)
  - COEX-001 (stays `Implemented`): replace the last bullet of its 確認方法 with the 3b result: the E1 test name and B5; and say that "the written value decides the behavior" of an e-class feature is checked when 5a and 5d add the first scripts that read it (COEX-003's content-script test)
  - the `tabs` rows of 「確かめていないこと」 in e-class `architecture.md` and `files-and-attachments.md`: write what B2 confirmed and keep only what is still unconfirmed (delivery of `tabs.sendMessage`)
- [ ] **Step 3: Sweep names** as in Task 5 Step 4.
- [ ] **Step 4: Run** every verification command and the CI steps of `.github/workflows/test.yml`. Expected: all pass.
- [ ] **Step 5: Commit.** Subject: `Mark the unit 3b requirements as Implemented`.
- [ ] **Step 6: Push.** The controller checks the identity (`git config user.name`, `gh auth status`) and runs `git push -u origin phase3b/settings`. The controller opens the pull request with the repository template (Japanese, `Closes #16`); the maintainer merges with a merge commit.

---

## Acceptance criteria map

Test names refer to the files written above or, for BASE-006 criteria 1 to 5 and SET-002 criterion 1, to tests that already exist.

| Requirement, criterion | Verified by |
|---|---|
| ECORE-001, 1 to 5 (defaults, one item, failing read, originals and sync, change diff) | `tests/eclass-settings.test.js` |
| ECORE-001, 6 (popup keeps other items) | `tests/eclass-popup-settings.test.js` "toggling hideSaturday keeps the stored enableDarkMode" |
| ECORE-001, 7 (no `storage.sync`, no `betterEclass_`) | `tests/eclass-settings.test.js` |
| ECORE-002, 1 (order under the heading) | `tests/eclass-popup-settings.test.js`, `tests/popup.test.js` (UI-001), B1 |
| ECORE-002, 2 and 3 (ids, switch order, exact texts) | `tests/eclass-popup-settings.test.js` |
| ECORE-002, 4 (外観 remembered) | `tests/eclass-popup-settings.test.js`, B1 |
| ECORE-003, 1 to 7 | `tests/eclass-popup-settings.test.js`; real Chrome B2, and the COEX-003 exception B4 |
| LOOK-001, PAGE-001, TOP-001, DUE-001, MSG-001, FILE-001, VIDEO-001, texts | `tests/eclass-popup-settings.test.js` (one test each) |
| the same, "opening the category shows the switch(es), initially on/off" | `tests/eclass-popup-settings.test.js` (defaults), B1 |
| VIDEO-001, 3 (no reload or message) | `tests/eclass-popup-settings.test.js` |
| UI-001, 1 (one popup from the icon) | `tests/manifest.test.js`, `tests/popup.test.js`, B1 |
| UI-001, 2 and 3 (headings, no mixing) | `tests/popup.test.js`, B1 |
| UI-001, 4 (unique `data-category`, one heading each) | `tests/popup.test.js` |
| UI-001, 5 (a DUET switch changes only its key) | `tests/popup.test.js`, B1 |
| UI-002, 1 (two columns, name, version) | `tests/popup.test.js`, B1 |
| UI-002, 2 and 5 (links, switch markup) | `tests/popup.test.js` |
| UI-002, 3 (count `0/1` → `1/1`) | `tests/popup.test.js`, B1 |
| UI-002, 4 (Tab, focus ring, Space) | B1 records the actual Tab stops; whether they meet the criterion is open question 6 (UI-002 stays `Accepted` until then) |
| UI-002, 6 (failed save) | `tests/popup.test.js`, B1 |
| UI-002, 7 (dark and light) | static part in `tests/popup.test.js`, B1 |
| UI-004, 1 to 3, 5 (search, DUET word, empty text, arrows) | `tests/popup.test.js`, B1 |
| UI-004, 4 and 6 (category click clears, tab order) | `tests/popup.test.js` |
| UI-005, 1 and 2 (restore, unknown id) | `tests/popup.test.js`, B1 |
| UI-005, 3 and 4 (old key, throwing `localStorage`) | `tests/popup.test.js` |
| SET-001, 1 and 4 (order, `links` remembered) | `tests/popup.test.js`, B1 |
| SET-001, 2 and 3 (switches, exact texts) | `tests/popup.test.js`, `tests/manifest.test.js` |
| SET-002, 1 (reading) | existing `tests/core.test.js` "SET-002: settings are read as three booleans, defaulting to on", "SET-002: readSettings falls back to the defaults when storage fails" |
| SET-002, 2 (reopened state, three items) | `tests/popup.test.js`, B1 |
| BASE-006, 1 (e-class change, no call) | existing `tests/rulesets.test.js` "SET-007: an e-class settings change does nothing", `tests/service-worker.test.js` "SET-007: an e-class settings change makes no call" |
| BASE-006, 2 (protection on and off) | existing `tests/rulesets.test.js` "SET-007: protection decides duet_guard at startup and on change", `tests/service-worker.test.js` "SET-007: with BetterDuet absent, startup and a settings change follow protection" |
| BASE-006, 3 (BetterDuet enabled) | existing `tests/rulesets.test.js` "SET-007: BetterDuet enabled or unknown never enables duet_guard", `tests/service-worker.test.js` "SET-007: with BetterDuet enabled or unknown, nothing enables duet_guard" |
| BASE-006, 4 (BetterDuet absent again) | existing `tests/rulesets.test.js` "BASE-006: duet_guard follows protection once BetterDuet is absent again", `tests/service-worker.test.js` "BASE-006: a later detection result reaches the rulesets through storage" |
| BASE-006, 5 (BetterE-class) | existing `tests/rulesets.test.js` "BASE-006: BetterE-class decides eclass_headers" |
| BASE-006, 6 (reload with BetterDuet, protection kept) | B3 |
| BASE-006, 7 (no DUET tab reloaded) | `tests/popup.test.js` (two BASE-006 tests), B2 |

## Open questions

Not decided by the spec, or where the original differs from the spec. The maintainer decisions are listed first; the numbered notes after them give the details. Questions not in the decision list are recorded for the maintainer, and the plan follows the stated choice unless told otherwise.

### Maintainer decisions (answer these at once)

**Decided 2026-12-12 by the maintainer: "推奨で進めて" — the first option (the plan's recommendation) for D1 to D5.** That is D1 (a), D2 (a), D3 (a), D4 (a), D5 (a). For D3 (a) the plan takes the spec-change route: Task 8 rewrites UI-002 criterion 4 to say the two links sit between the categories and the switches, as in the original. For D4 (a) Task 8 adds the whole-item-text search range to UI-004. Record the date in the PR.

| # | Decide | Needed before | Options (plan's recommendation first) |
|---|---|---|---|
| D1 | ECORE-001 wording, Task 1 (note 1) | Task 1 | (a) approve the four bullets verbatim; (b) approve with changes; (c) reject. Sub-points to rule on: bullet 1 (malformed value) and bullet 3 (failed read before write) are new; bullet 4's "only the 13 items" is narrower than the original. Bullets 2 and 4's `undefined` match the original. Record the date in the PR |
| D2 | Where the SET-003 `back` lock is built (note 5) | Task 1 | (a) keep it in 3b: the DUET switches live in this popup, `BD:popup.js:44-83` does it as-is, and it uses no `chrome.tabs`; (b) move it to unit 4 |
| D3 | UI-002 criterion 4, Tab order (note 6) | Task 8 | (a) the ported order (links between categories and switches) is accepted, by a spec change or by reading the criterion that way; (b) change the markup to the spec's order (an improvement: an Issue, or 3b if the maintainer says so). Until decided UI-002 stays `Accepted` |
| D4 | Search range, UI-004 (note 16) | Task 8 | (a) port as-is: the whole item text, including the hidden lock text and the 注意; record it in the spec; (b) narrow to name, description and note (an improvement: an Issue) |
| D5 | BASE-006 before DUET content scripts exist (note 15) | Task 8 | (a) set it `Implemented` in 3b with a note that unit 4's DUET content scripts must also watch only `deffica:duet:settings`; (b) keep it `Accepted` until unit 4 |

### Notes

"Open question N" elsewhere in this plan means note N below.

1. ECORE-001 does not say how to read a stored value that is not an object or an item that is not a boolean, what to do when the read before a write fails, or whether the change notice compares raw or default-filled values. Proposed (Task 1, decision D1): a wrong shape reads as no items (new); an item is returned as stored (as `EC:utils/settings.js:74-75`); a failed read writes nothing and counts as a failed save (new; the original wrote without reading); the notice compares raw values of the 13 items only (narrower: the original passed every changed `betterEclass_` key, `EC:utils/settings.js:158-164`), passing `undefined` for a missing one (as the original's one-key-per-item storage produced).
2. COEX-001 gives the 5-second wait for a missing `deffica:base:coex` only to content scripts and the landing page. The popup reads the key once per e-class change, without waiting; a missing key counts as `"unknown"`, so e-class tabs are still reloaded or messaged.
3. ECORE-003 (3b) states COEX-003's popup exception, so 3b builds it; COEX-003 keeps its status until 5d, which also adds the notice text in the popup (slot: Scope, "Where 3b leaves room").
4. implementation-plan section 1 puts UI-003 in 5a, but ECORE-003 and BASE-006, both in 3b, require its popup behavior. 3b builds and tests that behavior under their IDs; UI-003's status and its two real-Chrome criteria wait for 5a. (The 3a plan's open question 7 named UI-003 for the `tabs` check; 3b does that check as B2 instead.)
5. The `back` lock (SET-003, unit 4) is popup code (decision D2, before Task 1). Recommended: build it in 3b, after `BD:popup.js:44-83` and `BD:popup.css:322-348`; SET-003's status changes in unit 4. If the maintainer moves it to unit 4, remove from Tasks 4 and 5 and from B1: the `span#back-lock.setting-lock` markup and its text 「タブとセッションの保護がオフの間は使えません」, the `.setting-lock` selector, `.setting-lock[hidden]` and `aria-disabled` CSS, the lock lines of `renderDuet` and the `click` listener in `setupDuetSwitches`, the two SET-003 tests in `tests/popup.test.js`, and the B1 lock step.
6. UI-002 criterion 4 says Tab moves 「検索欄、選んでいるカテゴリ、スイッチへ順に」. The ported markup's actual order is: search field, categories, the two rail links, switches (`EC:popup.html:59-62`). The plan does not interpret the spec: it keeps the markup (port as-is), B1 records the actual Tab stops, and the maintainer decides (D3) before Task 8. Until then UI-002 stays `Accepted` and is not listed as `Implemented`.
7. The spec asks for service headings inside one `role="tablist"` sequence (UI-001, UI-004). ARIA allows only tabs as tablist children; this plan uses `<div class="category-heading" role="presentation">` with `data-service`, and marks every tab and panel with `data-service` so the membership is testable.
8. The popup `<title>` is not in the spec (`EC:popup.html:6` reads 「BetterE-class 設定」). This plan uses 「Deffica の設定」, the `action.default_title` of PQ-4.
9. The popup height is not in the spec (Issue #14). This plan keeps BetterE-class's 640 × 560 px (`EC:popup.css:91-92`); the category list scrolls (`:196-202`) with eight categories and two headings.
10. The DUET switches' 補足 uses `.setting-note`, whose `::before` adds 「↻ 」, the reload mark (`EC:popup.css:365-367`), although UI-003 says the DUET 補足 is not about reloading. BetterDuet showed the same mark on the same text (`BD:popup.html:78`, `BD:popup.css:318-320`), so it is kept as-is.
11. BetterE-class's stylesheet has no style for a caution; the protection 注意 uses BetterDuet's `--color-warn` and `.setting-warn` (`BD:popup.css:21,69,322-326`).
12. implementation-plan section 1 lists ECORE-003 under 「テストと手動」, but every acceptance criterion of ECORE-003 is a test. This plan adds B2 and B4 as its manual checks.
13. The 3a record of COEX-001 promises a 3b re-check that "the written value decides the behavior" with a loaded content script. In 3b row E1 loads the reader but no script acts on the result, so 3b checks loading and the reader in the content-script context (Task 6 test, B5); the behavior check moves to the first e-class feature scripts (5a, 5d). Task 8 rewrites that line.
14. Whether E1 runs in every frame of a real page is checked only by the manifest test: a page with frames needs an e-class login, which the throw-away profile does not have. B5 records it as 未確認 unless the maintainer chooses to check it in a signed-in profile.
15. BASE-006's body says content scripts watch only their own service's key. 3b has only the e-class side (`onSettingsChanged` watches `deffica:eclass:settings`); DUET's content scripts come in unit 4. All seven acceptance criteria are covered in 3b (coverage table), so the plan proposes `Implemented` with that note; the maintainer decides (D5).
16. UI-004 says the search looks in each switch's name, description and note (「名前、説明、補足」). BetterE-class matches the whole `.setting` `textContent` (`EC:popup.js:166-167`), which also includes the `.tag` 「Beta」, the protection 注意 (`.setting-warn`) and, with D2 (a), the hidden `#back-lock` text, so 「使えません」 shows `back` even while the lock is hidden. The plan ports this as-is, pins it with the test "UI-004: the search covers the whole item text, as BetterE-class does", and B1 records it; the maintainer confirms (D4).

---

## Maintainer steps

Note (2026-12-13): at the maintainer's order, the checks ran partly in the maintainer's own Chrome profile and partly in a throw-away profile, not exactly as written below. The 確認方法 lines in `docs/spec/` record where each observation was made.

Not for subagents. Each numbered step has one approval point: an agent that helps with a step asks first and waits for a clear yes, and no approval carries over to the next step. Never record names, student IDs, grades, course names, tokens or query values.

**Rules for every step** (as in 3a, PQ-3): use a throw-away Chrome profile; load only the branch head with passing tests; never sign in to DUET or e-class in this profile, and never open a DUET page URL (`duet_guard` is on and the landing page has no script until unit 4); end every step by disabling Deffica. Use BetterDuet v0.4.0 and BetterE-class v1.8.4 extracted from their tags. Submit nothing, register nothing, mark nothing as read, log nothing out.

**Two traps across steps.** Every step ends with Deffica disabled, so every step starts from a freshly enabled Deffica, and a reload of Deffica inside a step has the same effect:
- Anything registered in the old Service Worker (the reload log) or in an old page context is gone. Chrome does not inject content scripts into tabs that were already open, and a content-script context from before the disable or reload is invalidated (`chrome.storage` fails with 「Extension context invalidated」).
- A Service Worker that starts runs detection and writes `deffica:base:coex` at once (`extension/background.js:8-13`), and any `chrome.storage` change (the `onChanged` listener of `extension/background.js:22`) can wake a stopped worker. Closing the Service Worker DevTools lets Chrome stop the worker, which also removes the reload log.

**Setup used by B2 to B5:**
- Service Worker DevTools: at the start of each of B2 to B5, after enabling Deffica, open its Service Worker DevTools (`chrome://extensions` → Deffica → Service Worker) and keep it open until the step ends. After a reload of Deffica inside a step, open the new worker's DevTools the same way.
- e-class tabs E-A and E-B: open `https://eclass.doshisha.ac.jp/webclass/` twice and do not sign in. If it leaves `eclass.doshisha.ac.jp` (for example to a sign-in host), use `https://eclass.doshisha.ac.jp/deffica-b2` instead, a path e-class does not have (an e-class GET is harmless, and row E1 matches every page of the host). Before using the tabs, confirm in the Service Worker DevTools that `await chrome.tabs.query({ url: "*://eclass.doshisha.ac.jp/*" })` lists both. Only if both URLs leave the host, record the steps that need e-class tabs as 未確認.
- DUET tab D: paste `https://duet.doshisha.ac.jp/deffica-landing` into the address bar (do not type it; autocomplete could pick a DUET page URL). It is a path DUET does not have and has no session effect (E-041).
- Reload log (B2 to B4): at the start of each step, and again after any reload of Deffica, in the current Service Worker DevTools run `chrome.tabs.onUpdated.addListener((id, info) => info.status === "loading" && console.log("loading", id))`, and note the IDs from `await chrome.tabs.query({ url: "*://eclass.doshisha.ac.jp/*" })` and `await chrome.tabs.query({ url: "*://duet.doshisha.ac.jp/*" })`.
- Popup DevTools: right-click inside the open popup → 検証.

### Acceptance checks (needed for Task 8)

- [ ] **B1 (UI-001, UI-002, UI-004, UI-005, ECORE-002, SET-001, SET-002, the seven switch requirements).** Both originals off. Enable Deffica. Pin Deffica and click its toolbar icon: one popup opens, the rail shows the icon, 「Deffica」 and `v0.1.0`, then the search field, 「e-class」 with its six categories, 「DUET」 with its two. Open every category and compare names, descriptions, notes and initial states with the spec. In 外観, turn ダークモード on: the count goes `0/1` → `1/1`; turn it off again. Press Tab from the search field and record every stop (open question 6); a focus ring is visible on each; Space toggles a switch (toggle it back). Search 「ダーク」, 「ﾀﾞｰｸ」, 「ダー ク」, 「休止」 and 「zzz」, then Escape. Also search 「ログアウトすることがあります」 (only in the protection 注意) and record which switches show (open question 16). Use the arrow keys, Home and End on the categories, across the two headings. Choose 外観, close, reopen: 外観 is selected and in the popup DevTools `localStorage.getItem("deffica:base:popupCategory")` is `"appearance"`, with no `betterEclass_popupCategory` or `betterduet:popupCategory`. Do the same with リンク (`"links"`). Toggle `links`, close and reopen: still toggled; `(await chrome.storage.local.get("deffica:duet:settings"))["deffica:duet:settings"]` has exactly `protection`, `back`, `links`. If open question 5 kept the lock in 3b: turn `protection` off: `back` is greyed out and cannot be toggled, the reason line shows; turn it on again. Failure: in the popup DevTools run `chrome.storage.local.set = () => Promise.reject(new Error("test"))` and confirm that `chrome.storage.local.set.toString()` now shows that function (if it does not, record UI-002 criterion 6 as checked by the test only); toggle one e-class and one DUET switch: each flips back, the message shows and disappears after about 4 s; close and reopen the popup. For UI-002 criterion 7, in the popup DevTools Rendering panel set "Emulate CSS media feature prefers-color-scheme" to `dark`, then `light`: the colors follow. This is DevTools emulation of `prefers-color-scheme`, not the OS setting; switching the OS color scheme instead (Windows: 設定 → 個人用設定 → 色 → 既定のアプリモード) is equally fine. Record which one was used. Restore every switch you changed. Disable Deffica.
- [ ] **B2 (ECORE-003, BASE-006 criterion 7, the BASE-005 `tabs` note).** Both originals off. Enable Deffica, open its Service Worker DevTools and register the reload log (Setup); tabs E-A, E-B, D. In the popup, toggle レポートを新しいタブで開く: the log shows `loading` for E-A and E-B only, never for D. Toggle it back. Toggle ダークモード on and off: no `loading`; no error in the popup or Service Worker DevTools. Toggle each DUET switch and back: no `loading` and D unchanged. Then in the popup DevTools: (1) `await chrome.tabs.query({ url: "*://eclass.doshisha.ac.jp/*" })` lists E-A and E-B; (2) `await chrome.tabs.reload(<E-A id>)` reloads E-A only; (3) `await chrome.tabs.sendMessage(<E-A id>, { type: "eclass:darkModeSettingChanged", settings: { enableDarkMode: false } }).catch((e) => e.message)` returns 「Could not establish connection. Receiving end does not exist.」 (no receiver until 5a), not a permission error. In the Service Worker DevTools: (4) `await chrome.tabs.create({ url: "https://eclass.doshisha.ac.jp/webclass/", active: true, index: 1 })` opens a tab at position 1 without error; close it. `chrome://extensions` shows no Deffica error. Disable Deffica.
- [ ] **B3 (BASE-006 criterion 6).** Enable Deffica, open its Service Worker DevTools and register the reload log (Setup). Enable BetterDuet; `deffica:base:coex` shows `betterDuet: "enabled"`. In the Deffica popup turn 「タブとセッションの保護」 off and on again, so that `deffica:duet:settings` is stored with `protection: true` (check it in the Service Worker DevTools). Press reload on Deffica in `chrome://extensions`. This destroys the old worker, its DevTools session and the reload log. Open the **new** worker's Service Worker DevTools and keep it open: `await chrome.declarativeNetRequest.getEnabledRulesets()` has no `duet_guard`, and the stored `deffica:duet:settings` still has `protection: true`. Register the reload log again in this DevTools. Then, with BetterDuet still on, reopen the popup, toggle `links` and back: the stored value follows, `duet_guard` is still absent, and the reload log shows nothing for D. Disable BetterDuet, then Deffica.
- [ ] **B4 (ECORE-003 with BetterE-class enabled).** Enable Deffica, open its Service Worker DevTools and register the reload log (Setup); tabs E-A, E-B. Enable BetterE-class; in the Service Worker DevTools `deffica:base:coex` shows `betterEclass: "enabled"`. Toggle レポートを新しいタブで開く in the Deffica popup: the stored `deffica:eclass:settings` changes, and the log shows no `loading`. Toggle it back. Disable BetterE-class, then Deffica.
- [ ] **B5 (COEX-001, row E1).** Both originals off. Enable Deffica, open its Service Worker DevTools and keep it open for the whole of B5, so the worker stays awake and does not restart and write `deffica:base:coex` back (Setup). Reload tab E-A (Chrome injects row E1 only into pages loaded after Deffica was enabled), then open DevTools on E-A and pick the 「Deffica」 context in the console: `typeof DefficaEclass.settings.getSettings` is `"function"` and `await DefficaCoexReader.readCoex()` returns the stored state. Then in that context run `await chrome.storage.local.remove("deffica:base:coex")` and check that `await chrome.storage.local.get("deffica:base:coex")` returns `{}` (if the key is back, the worker restarted: make sure its DevTools is open and remove it again). Then run `const p = DefficaCoexReader.readCoex(); setTimeout(() => chrome.storage.local.set({ "deffica:base:coex": { betterDuet: "absent", betterEclass: "absent" } }), 3000); await p`: it resolves with the written value after about 3 s. Remove the key again, check again that the get returns `{}`, and run `await DefficaCoexReader.readCoex()`: both `"unknown"` after about 5 s. If either read returns at once with `"absent"`, the worker rewrote the key; record the run as void and repeat it. Press reload on Deffica (the new worker's detection writes the key again; the E-A context is now invalidated, so run nothing more in it). Record the frame check as 未確認 (open question 14) unless done in a signed-in profile with the maintainer's approval. Disable Deffica.
