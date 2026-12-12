# Phase 3a (土台) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The section "Maintainer steps" at the end is not for subagents.

**Goal:** Create `extension/` with the cross-service foundation (manifest, message router, coexistence detection, ruleset sync, release zip) and bring the DUET verification tooling into this repository.

**Architecture:** A classic (non-module) Service Worker `extension/background.js` loads small parts from `base/` and `duet/core.js` with `importScripts` and wires them; each part takes its `chrome.*` dependencies as arguments, so node tests drive it with fakes. DUET code and rules are ported from BetterDuet v0.4.0 (verbatim copy, then renames); `eclass/rules.json`, mux.js and the icons come from BetterE-class v1.8.4. No content script, popup or e-class code is added in this unit.

**Tech Stack:** Plain JavaScript (Manifest V3, Chrome 111+), Node.js built-ins and the built-in test runner, Prettier 3.3.3 through `npx`. No `package.json`, no npm dependency.

**Spec:**
- [implementation-plan.md](implementation-plan.md) (approved; it governs this plan): sections 1, 2, 3, 5, 6, 8, 9
- [architecture.md](../spec/architecture.md): BASE-001, BASE-002, BASE-004 to BASE-007, COEX-001
- [DUET features/settings.md](../spec/services/duet/features/settings.md): SET-007
- Issue #10, branch `phase3a/foundation`

## Scope

| Requirement | In 3a | Status after 3a |
|---|---|---|
| BASE-005 (manifest) | all criteria | `Implemented` |
| BASE-007 (release zip) | all criteria | `Implemented` |
| COEX-001 (detection) | all criteria | `Implemented` |
| SET-007 (ruleset at startup) | all criteria | `Implemented` |
| BASE-001 (router) | the router and its node criteria; the download criterion waits for 5c | unchanged (`Accepted`) |
| BASE-002, BASE-004, BASE-006 | only the parts 3a builds (key name, rulesets, coexistence priority) | unchanged (`Accepted`) |

Not in 3a: `content_scripts`, `action.default_popup`, `popup/`, BetterDuet's `background.js` and content scripts, any e-class JavaScript, `vendor/` use.

## Global Constraints

- **Safety.** No code in this unit sends anything to DUET or e-class. No new permission, host or external transmission beyond BASE-005 (G-1). Never reload or message a DUET tab.
- **Manifest values** (BASE-005, PQ-4):
  - `name` `Deffica`, `version` `0.1.0` (`1.0.0` comes in stage 6), `minimum_chrome_version` `"111"`
  - `description` `同志社大学の e-class と DUET を使いやすくする Chrome 拡張機能` (PQ-4: README's first sentence, shortened)
  - `action.default_title` `Deffica の設定`
  - `permissions` exactly `storage`, `declarativeNetRequest`, `downloads`, `clipboardWrite`, `management` (no `tabs`)
  - `host_permissions` exactly `*://eclass.doshisha.ac.jp/*`, `*://duet.doshisha.ac.jp/*`
  - icons: BetterE-class's set (until stage 6)
- **Names.** Ruleset IDs `duet_guard`, `eclass_headers` (BASE-004); `deffica:duet:settings`, `deffica:base:coex` (BASE-002, COEX-001); `/deffica-landing`; `?deffica=sso`.
- **`deffica:base:coex`** lives in `chrome.storage.local` (COEX-001), not `storage.session`. Value: `{ "betterDuet": <state>, "betterEclass": <state> }`, `<state>` is `"enabled"`, `"absent"` or `"unknown"`. No extension names, IDs or other list items are stored.
- **Detection** is by exact `name` (`BetterDuet`, `BetterE-class`) and `enabled === true`, never by ID (COEX-001).
- **Modules.** Each file in `extension/` and `tools/` is UTF-8 without BOM, LF. Files the Service Worker loads share one global scope: each wraps its code so that its only top-level name is its own global, set on `globalThis` and also exported through `module.exports` when `module` exists (the pattern of `core.js`). No `type: "module"`.
- **Format.** 4 spaces, double quotes, printWidth 120. Never run Prettier on Markdown or YAML.
- **Source repositories** are read-only. Set `BD` and `EC` to the local BetterDuet and BetterE-class clones (ask the maintainer); do not write their absolute paths into any tracked file. `BD:` and `EC:` before a path mean `extension/` at v0.4.0 and v1.8.4 (as in implementation-plan section 1); numbers after a path are line numbers at those tags.
- **Verification before every task's last commit:** `node --test tests/*.test.js`, `node tools/spec-lint.js docs/spec`, `node --check` on changed JavaScript, `npx --yes prettier@3.3.3 --check "tools/**/*.js" "tests/**/*.js" "extension/**/*.{js,json,css}"` (from Task 2 on), `git ls-files --eol` shows `i/lf w/lf` for new text files.
- **Commits:** `[gitmoji] English subject` (use the `gitmoji` skill), no AI trailers, files staged by name, no push before Task 7.

## Review Focus

1. **Service Worker starts with a stale or missing `deffica:base:coex` while BetterDuet is enabled** (fresh install, or BetterDuet enabled while Deffica was off). Expected: no sync enables `duet_guard` before this start's detection has finished, and one sync runs after it. Test in Task 5.
2. **Two `chrome.management` events in quick succession, the older `getAll()` resolving last.** Expected: the stored result reflects the newer list. Test in Task 4.
3. **A duplicate top-level name or a wrong `importScripts` path.** The Service Worker would not register and `duet_guard` would stay at the manifest default (on). `require()` tests do not see it. Test in Task 3 (`node:vm`, one shared context).
4. **A malformed stored value** (not an object, unknown state string). Expected: that field reads as `"unknown"`, so DUET stops and e-class keeps working. Test in Task 4.
5. **`updateEnabledRulesets` rejects once.** Expected: later syncs still run and apply. Test in Task 5.

## Commit order and red commits (implementation-plan section 5)

- Only Task 2 ports extension code. It is one task with several commits and ends green.
- Its two verbatim-copy commits **fail tests by design** (paths and names do not match yet), and the BetterE-class copy commit also fails the CI Prettier check (`mux-mp4.min.js`, until Step 7 adds it to `.prettierignore`). Reviewers check these commits only with the byte comparison in Task 2 Step 1 and do not report the red checks.
- Section 5's format-only commit is **empty in 3a**: every copied file that CI's Prettier globs cover (`extension/`, `tools/**/*.js`, `tests/**/*.js`) already passes (checked 2026-12-11), except `mux-mp4.min.js`, which `.prettierignore` excludes. Files under `experiments/` are outside those globs. Task 2 Step 3 proves it; no empty commit is made.
- Push only when the head is green (Task 7). The pull request is merged with a merge commit, not squashed.

---

### Task 1: Verification tooling (implementation-plan section 8)

**Files:**
- Create from `BD` v0.4.0: `docs/DEVELOPMENT.md`, `tools/chrome-ext.ps1`, `experiments/README.md`, `experiments/probe/{background,bridge,main-world}.js`, `experiments/probe/manifest.json` (same paths as in BetterDuet)
- Modify: `AGENTS.md`

**Interfaces:**
- Produces: `pwsh tools/chrome-ext.ps1 -Action list|status|load|reload|enable|disable [-Name <name>] [-Path <dir>]`; the probe extension named `Deffica Probe`; `docs/DEVELOPMENT.md` (Japanese), which Task 6 extends with the test table.

- [ ] **Step 1: Copy verbatim.** `git -C "$BD" -c core.autocrlf=false -c core.eol=lf archive v0.4.0 <the 7 paths> | tar -x -C <repo root>`. Do not copy from BetterDuet's working tree (it has CRLF files). Pass check: extract the same 7 paths into a temporary directory outside the repository and run `git diff --no-index --exit-code <extracted> <repo file>` for each (exit 0). Commit: `[🔨] Copy the verification tooling from BetterDuet`.
- [ ] **Step 2: Adapt `docs/DEVELOPMENT.md`** (stays Japanese):
  - product name and `-Name` examples become Deffica / `Deffica Probe`; the load example uses a placeholder path to `extension`
  - remove the section 「現在の状態」 (BetterDuet's release history)
  - the test commands match AGENTS.md and CI; the test table lists only `tests/spec.test.js` for now
  - links become `spec/README.md`, `spec/services/duet/platform.md`, `spec/services/duet/product.md`
  - add a section 「e-class での確認」: load `extension/`, reload e-class tabs; check textbook and quiz frames and the settings states; observe requests with DevTools; never submit assignments or quiz answers, send messages or bulk-mark messages as read without approval; never print names, student IDs or course names
  - add the 3a to stage 4 rule (PQ-3): `duet_guard` is on but the landing page has no script, so disable Deffica after every check; only if it cannot be disabled, keep BetterDuet enabled
- [ ] **Step 3: Adapt the tool, the probe and the experiments README.** Header examples in `chrome-ext.ps1` (`tools/chrome-ext.ps1:11-14` at v0.4.0; line 14 holds a literal TAB inside the example path, so write that path as `C:\path\to\extension`); probe `name` `Deffica Probe`; `bdProbe` identifiers (`dataset.bdProbe`, `__bdProbeEvents`, `bdProbeSuppressPopstate`) become `dfdProbe`; the README link becomes `../docs/spec/services/duet/platform.md`. Permissions of the probe stay unchanged.
- [ ] **Step 4: Update `AGENTS.md`.** In "Source Repositories", replace the bullet "Real-DUET verification tooling stays in BetterDuet until stage 1 copies it into Deffica" with the three paths now in this repository (probe disabled unless investigating). In "Verification", replace the bullet "Until the DUET verification tooling is copied in, ..." with a pointer to `docs/DEVELOPMENT.md`.
- [ ] **Step 5: Verify.** `git grep -inE "betterduet probe|bdProbe" -- experiments tools docs/DEVELOPMENT.md` finds nothing; every relative link in the two Markdown files resolves; `node -e 'JSON.parse(require("fs").readFileSync("experiments/probe/manifest.json","utf8"))'` and `node --check` on the three probe scripts pass; `node --test tests/*.test.js` passes (19 tests).
- [ ] **Step 6: Commit.** `[🔨] Adapt the verification tooling to Deffica`.

### Task 2: Port the DUET core and rules, add the manifest

**Files:**
- Copy (`BD` v0.4.0): `extension/core.js` → `extension/duet/core.js`, `extension/rules.json` → `extension/duet/rules.json`, `tests/core.test.js`, `tests/rules.test.js`, `tests/manifest.test.js` (same names)
- Copy (`EC` v1.8.4): `extension/rules.json` → `extension/eclass/rules.json`, `extension/vendor/mux.js/{mux-mp4.min.js,LICENSE}`, `extension/icons/icon-{16,32,48,128}.png` (same paths)
- Create: `extension/manifest.json`, `extension/background.js`
- Modify: `.prettierignore`, `AGENTS.md`

**Interfaces:**
- Produces:
  - `globalThis.DefficaDuetCore` (= `module.exports` of `extension/duet/core.js`): `SETTINGS_KEY === "deffica:duet:settings"`, `GUARD_RULESET_ID === "duet_guard"`, `DEFAULT_SETTINGS`, `readSettings(area): Promise<{ protection: boolean, back: boolean, links: boolean }>` (defaults when `get` fails)
  - `extension/background.js`, loading `importScripts("duet/core.js")`; Tasks 3 to 5 extend it

- [ ] **Step 1: Two verbatim-copy commits, one per source repository.** Extract with `git -c core.autocrlf=false -c core.eol=lf archive <tag> <paths>` into a temporary directory outside the repository, copy to the new paths, then run `git diff --no-index --exit-code <extracted> <new path>` for every file (exit 0 for all). Subjects: `[🚚] Copy the BetterDuet core, rules and tests verbatim`, then `[🚚] Copy the BetterE-class rules, mux.js and icons verbatim`.
- [ ] **Step 2: Confirm the expected failure.** `node --test tests/*.test.js` fails in `core`, `rules` and `manifest` (cannot find `../extension/core.js`).
- [ ] **Step 3: Confirm that no format commit is needed.** `npx --yes prettier@3.3.3 --check extension/duet/core.js extension/duet/rules.json extension/eclass/rules.json tests/core.test.js tests/rules.test.js tests/manifest.test.js` passes.
- [ ] **Step 4: Rename (implementation-plan section 4), changing nothing else.**
  - `duet/core.js`: global `DefficaDuetCore` (the const, the `globalThis` line, the export; `BD:core.js:9,447-449`), `LANDING_PATH = "/deffica-landing"` (`:54`), `SSO_RETRY_URL` ending `?deffica=sso` (`:57`), `SETTINGS_KEY` (`:101`), `GUARD_RULESET_ID` (`:103`)
  - `duet/rules.json`: both `regexSubstitution` targets, `/deffica-landing` (`BD:rules.json:7,30`), and the allow rule's `urlFilter`, `?deffica=sso` (`:20`); IDs, priorities and conditions stay
  - `tests/core.test.js`: require `../extension/duet/core.js` (line 3), global name (line 15)
  - `tests/rules.test.js`: the paths to `core.js` and `rules.json` (lines 7, 9, 74) and the three literal landing URLs (lines 42, 53, 87)
- [ ] **Step 5: Rewrite `tests/manifest.test.js`** for both services. Tests and assertions:

```js
// "CORE-008: manifest_version is 3"            manifest_version === 3, name === "Deffica", version === "0.1.0"
// "BASE-005: permissions are exactly the five" sorted equality; no "tabs"
// "BASE-005: host permissions are exactly the two services"   sorted equality
// "BASE-005, CORE-009: minimum Chrome is 111"  === "111"
// "BASE-005: every content script match is on the two hosts"  over manifest.content_scripts ?? []
// "BASE-004: one enabled ruleset per service"  ids are exactly duet_guard, eclass_headers; both enabled
// "BASE-004: rule IDs are kept"                duet_guard file -> [1, 2, 3]; eclass_headers file -> [1, 2]
// "BASE-005: every referenced file exists"     service_worker, icons, action.default_icon, ruleset paths,
//                                              content_scripts js/css ?? [], default_popup if present; never skipped
// "SET-007: the toggled ruleset is in the manifest"  some resource id === DefficaDuetCore.GUARD_RULESET_ID
```

  Dropped here and added later: the MAIN-world test (`BD tests/manifest.test.js:40-46`, unit 4) and the two popup tests (`:58-75`, 3b). Do not look up a ruleset by array index.
- [ ] **Step 6: Create `extension/manifest.json` and `extension/background.js`.** Manifest keys: `manifest_version`, the Global Constraints values, `icons` (16/32/48/128), `action` (`default_icon` 16 and 32, `default_title`; no `default_popup`; icon keys and paths as in `EC:manifest.json:7-17`), `background.service_worker` `"background.js"`, `declarative_net_request.rule_resources` = `duet_guard` (`duet/rules.json`) then `eclass_headers` (`eclass/rules.json`), both `"enabled": true`. No `content_scripts` key. `background.js` only does the `importScripts` of `duet/core.js`.
- [ ] **Step 7: Add `extension/vendor/` to `.prettierignore`.** In `AGENTS.md`, update "Project Scope" (`extension/` now exists) and note that `extension/vendor/` is not formatted.
- [ ] **Step 8: Verify** with all commands of Global Constraints (all tests pass), and `git grep -IinE "bd-|bec-|betterduet|better-?e-?class" -- extension ":!extension/vendor"` finds nothing.
- [ ] **Step 9: Commit.** `[🏗️] Rename the ported files and add the Deffica manifest`.

### Task 3: Message router (BASE-001)

**Files:**
- Create: `extension/base/router.js`, `tests/router.test.js`, `tests/service-worker.test.js`
- Modify: `extension/background.js`

**Interfaces:**
- Produces:
  - `globalThis.DefficaRouter = { createRouter, register, dispatch, install }`; `register`, `dispatch` and `install` act on one default router
  - `createRouter(): { register, dispatch }`
  - `register(service: "duet"|"eclass"|"base", types: string[], handler: (message, sender, sendResponse) => boolean|void): void`; throws on an unknown service, a type not starting with `<service>:`, or a second registration of a service
  - `dispatch(message: unknown, sender, sendResponse): boolean`; returns `handler(...) === true`; an unknown message returns `false` without calling `sendResponse`
  - `install(runtime): void`, the only `runtime.onMessage.addListener` call in the Service Worker
  - In `tests/service-worker.test.js`: `loadServiceWorker(fake)`, which evaluates `background.js` in one `node:vm` context where `importScripts(...paths)` runs each file from `extension/` in the same context, and `fakeChrome()` (Tasks 4 and 5 extend it)

- [ ] **Step 1: Write the failing tests** in `tests/router.test.js`, with a DUET handler (`["duet:ping"]`) and an e-class handler (`["eclass:downloadDirect"]`) registered:

```js
// "BASE-001: an eclass: message reaches only the e-class handler"  called once, its sendResponse value arrives, DUET not called
// "BASE-001: a registered duet: type reaches only the DUET handler"
// "BASE-001: unknown messages get no reply"  for undefined, {}, {type: 1}, {type: "downloadDirect"},
//     {type: "other:ping"}, {type: "eclass:unknown"}: returns false, sendResponse and handlers never called
// "BASE-001: register rejects a foreign prefix and a second registration"  assert.throws
// "BASE-001: only the router listens to runtime.onMessage"  scan background.js plus every importScripts target:
//     .js files only, regex /onMessage\.addListener/: exactly one match, in base/router.js;
//     no .js file under extension/popup/ matches
```

  and in `tests/service-worker.test.js`: `"BASE-001: background.js loads its parts and registers one message listener"` (no exception, `fake.runtime.onMessage` has exactly one listener).
- [ ] **Step 2: Run** `node --test tests/router.test.js tests/service-worker.test.js`. Expected: FAIL (`base/router.js` does not exist).
- [ ] **Step 3: Implement `extension/base/router.js`**; `background.js` adds it to `importScripts` and calls `DefficaRouter.install(chrome.runtime)` at top level. 3a registers no service.
- [ ] **Step 4: Run** all verification commands. Expected: PASS.
- [ ] **Step 5: Commit.** `[✨] Add the message router`.

### Task 4: Coexistence detection and reader (COEX-001)

**Files:**
- Create: `extension/base/coex-reader.js`, `extension/base/coex.js`, `tests/coex-reader.test.js`, `tests/coex.test.js`
- Modify: `docs/spec/architecture.md` (COEX-001), `extension/background.js`, `tests/service-worker.test.js`

**Interfaces:**
- Consumes: `loadServiceWorker(fake)`, `fakeChrome()` (Task 3)
- Produces:
  - `type CoexState = { betterDuet: "enabled"|"absent"|"unknown", betterEclass: "enabled"|"absent"|"unknown" }`
  - `globalThis.DefficaCoexReader` (`base/coex-reader.js`; Service Worker now, content scripts from 3b):
    - `COEX_KEY === "deffica:base:coex"`, `WAIT_MS === 5000`
    - `normalizeCoex(value: unknown): CoexState` (a missing or invalid field is `"unknown"`)
    - `readCoex(deps?: { area, onChanged, setTimeout, clearTimeout }): Promise<CoexState>`; defaults are `chrome.storage.local`, `chrome.storage.onChanged` and the global timers; never rejects
  - `globalThis.DefficaCoex` (`base/coex.js`; Service Worker only):
    - `classify(extensions: Array<{ name: string, enabled: boolean }>): CoexState` (only `"enabled"` or `"absent"`)
    - `createDetector({ management, area }): { detect(): Promise<void>, start(): Promise<void> }`; neither promise rejects. `start` adds the listeners for `onEnabled`, `onDisabled`, `onInstalled`, `onUninstalled` synchronously and returns the first `detect()`
- `coex.js` reads `COEX_KEY` from `globalThis.DefficaCoexReader`; its test requires the reader first.

- [ ] **Step 1: Write the missing behavior into the spec first** (AGENTS.md: the spec says it before code decides it). The maintainer approves this wording together with this plan (open questions 3 and 4); without that approval, stop here and ask. Add these two bullets, unchanged, to COEX-001 in `docs/spec/architecture.md`, at the end of the 「結果の保存:」 list. The status stays `Accepted`. Run `node tools/spec-lint.js docs/spec` and commit: `[📝] Define how COEX-001 handles bad and unsaved values`.

```markdown
- 保存した値が上の形でないとき（オブジェクトでない、項目がない、状態が3つのどれでもない）は、その項目を `"unknown"` として読む
- `deffica:base:coex` の書き込みに失敗したときは、追加の処理をしない。前の値が残るので、次に検知して書けるまで、ルールセットは前の値で決まる。前の値の `betterDuet` が `"absent"` のままだと、BetterDuet が有効でも `duet_guard` が有効のままになることがある
```

- [ ] **Step 2: Write the failing tests** in `tests/coex.test.js` (fake `management.getAll` and fake `area`):

```js
// "COEX-001: an enabled BetterDuet is detected by name"   {betterDuet: "enabled", betterEclass: "absent"}
// "COEX-001: BetterE-class is detected the same way"      {betterDuet: "absent", betterEclass: "enabled"}
// "COEX-001: disabled, re-cased or suffixed names are absent"
//     BetterDuet/enabled:false, betterduet, "BetterDuet (fork)" -> betterDuet "absent"
// "COEX-001: one enabled entry among duplicates wins"     "enabled"
// "COEX-001: the id does not matter"                      two lists differing only in id give deepEqual results
// "COEX-001: a failing getAll stores unknown for both"    rejects and throws
// "COEX-001: every management event re-reads the list"    all four; onUninstalled receives only an id string
// "COEX-001: only a changed result is written"            a second detect() with the same list makes no further
//     set call; a detect() with a changed list makes exactly one more
// "COEX-001: the newest list wins when reads overlap"     first getAll resolves after the second was requested
// "COEX-001: chrome.management stays in the Service Worker, and no extension ID is written"
//     /chrome\.management/ over .js files only (manifest.json holds the permission string), vendor/ excluded:
//     matches only in background.js and its importScripts targets; /\b[a-p]{32}\b/ matches nothing in any
//     extension/ file outside vendor/ and icons/; neither base/coex-reader.js nor any js file listed in
//     manifest.content_scripts ?? [] matches /chrome\.management/
```

  In `tests/coex-reader.test.js` (fake timers passed through `deps`):

```js
// "COEX-001: a stored value is returned at once"
// "COEX-001: a value written 3 s later decides"            resolves with the written value
// "COEX-001: nothing within 5 s means unknown for both"    pending at 4999 ms, unknown at 5000 ms
// "COEX-001: a failing read means unknown"
// "COEX-001: invalid values read as unknown"               "x", null, {betterDuet: true} -> that field "unknown"
// "COEX-001: the reader removes its listener and timer"
```
- [ ] **Step 3: Run** both files. Expected: FAIL (modules missing).
- [ ] **Step 4: Implement.** `detect()` runs on one promise chain, so a later event cannot be overwritten by an earlier read; each run calls `getAll`, classifies (both `"unknown"` on any failure), compares with the stored value and writes `{ [COEX_KEY]: state }` only when different. `readCoex` subscribes to `onChanged` (area `"local"`) before calling `get`, so a write between the two is not lost.
- [ ] **Step 5: Wire it.** `background.js` imports `base/coex-reader.js` and `base/coex.js`, and calls `createDetector({ management: chrome.management, area: chrome.storage.local }).start()` at top level (every Service Worker start, which covers `onInstalled` and `onStartup`). Keep the returned promise for Task 5. Add `management` to the fake and the test `"COEX-001: every start detects and stores the result"`.
- [ ] **Step 6: Run** all verification commands. Expected: PASS.
- [ ] **Step 7: Commit.** `[✨] Detect the original extensions`.

### Task 5: Ruleset sync (SET-007, BASE-006 priority)

**Files:**
- Create: `extension/base/rulesets.js`, `tests/rulesets.test.js`
- Modify: `extension/background.js`, `tests/service-worker.test.js`

**Interfaces:**
- Consumes: `DefficaDuetCore.readSettings`, `.SETTINGS_KEY`, `.GUARD_RULESET_ID` (Task 2); `DefficaCoexReader.COEX_KEY`, `.normalizeCoex` (Task 4); the promise returned by `detector.start()` (Task 4)
- Produces: `globalThis.DefficaRulesets`:
  - `ECLASS_RULESET_ID === "eclass_headers"`
  - `planRulesets(settings: { protection: boolean }, coex: CoexState): { enableRulesetIds: string[], disableRulesetIds: string[] }`
  - `createRulesetSync({ dnr, area, ready, readSettings }): { sync(): Promise<void> }`; `sync` never rejects
  - `listen({ runtime, onChanged }, sync): void`

- [ ] **Step 1: Write the failing tests** in `tests/rulesets.test.js`:

```js
// "SET-007: protection decides duet_guard at startup and on change"   BetterDuet "absent"; onInstalled, onStartup,
//     deffica:duet:settings change: protection true -> duet_guard in enableRulesetIds, false -> in disableRulesetIds
// "SET-007: BetterDuet enabled or unknown never enables duet_guard"   same three triggers with protection true;
//     the stored settings value is unchanged
// "SET-007: an e-class settings change does nothing"      listen() wired, only deffica:eclass:settings -> zero calls
// "BASE-006: duet_guard follows protection once BetterDuet is absent again"   coex change enabled -> absent, on and off
// "BASE-006: BetterE-class decides eclass_headers"        "enabled" -> disabled; "absent" and "unknown" -> enabled
// "SET-007: sync waits for this start's detection"        ready pending -> zero calls; resolved -> one call
// "SET-007: each run reads the latest values"             two quick changes -> the last call matches the last values
// "SET-007: a rejected update does not stop later syncs"
// "BASE-004: no per-rule, dynamic or session rule calls"  extension/ (except vendor/) has no updateStaticRules,
//     updateDynamicRules or updateSessionRules
```

  In `tests/service-worker.test.js` (add `declarativeNetRequest`; the fake `storage.local.set` fires `storage.onChanged`; `runtime.onInstalled` and `management.onInstalled` are separate events):

```js
// "SET-007: a first run with BetterDuet enabled never enables duet_guard"    nothing stored; fire runtime.onInstalled
//     before getAll resolves; no call ever lists duet_guard in enableRulesetIds; eclass_headers is enabled
// "SET-007: a stale 'absent' is not used before detection"   stored absent, getAll returns BetterDuet enabled;
//     fire onStartup and a duet settings change at once; duet_guard is never enabled
// "COEX-001: a failing getAll disables duet_guard only"      duet_guard disabled, eclass_headers never disabled
// "SET-007: every start syncs once detection is done"        no runtime or storage event fired by the test:
//     at least one call, and it follows protection and the detected state
// "SET-007: with BetterDuet absent, startup and a settings change follow protection"      (criterion 2)
//     onInstalled, onStartup, duet settings change; protection on enables duet_guard, off disables it
// "SET-007: with BetterDuet enabled or unknown, nothing enables duet_guard"               (criterion 3)
//     same triggers, protection on; the stored deffica:duet:settings is unchanged
// "SET-007: an e-class settings change makes no call"                                     (criterion 4)
//     let the load settle first, then count only the calls made after the change: zero
```
- [ ] **Step 2: Run** both files. Expected: FAIL (`base/rulesets.js` missing).
- [ ] **Step 3: Implement.** `duet_guard` is enabled only when `protection` is true and `betterDuet === "absent"`; `eclass_headers` is enabled unless `betterEclass === "enabled"`. `sync` runs on one promise chain; each run awaits `ready`, reads the settings and the stored coex value (through `normalizeCoex`; a failed read is `"unknown"`), then makes exactly one `updateEnabledRulesets(planRulesets(...))` call and swallows its failure. `listen` calls `sync` on `runtime.onInstalled`, `runtime.onStartup`, and `onChanged` in area `"local"` when `SETTINGS_KEY` or `COEX_KEY` changed. A later change of the detection result reaches the sync only through that storage change; the detector does not call it. In addition, `background.js` calls `sync()` once at top level on every Service Worker start (it waits for `ready`): this is SET-007's 「起動したとき」, and it also covers a start that fires neither `onInstalled` nor `onStartup` and finds an unchanged detection result. The extra calls are idempotent.
- [ ] **Step 4: Wire `background.js`** (all listeners registered synchronously at top level), with `ready` = the detector's start promise and `readSettings` = `DefficaDuetCore.readSettings`, and call `sync()` once after `listen`.
- [ ] **Step 5: Run** all verification commands. Expected: PASS.
- [ ] **Step 6: Commit.** `[✨] Keep the rulesets in step with settings and coexistence`.

**Note for unit 4:** BetterDuet's `background.js` brings `rulesetChain` and `syncGuardRuleset` (`BD:background.js:535-550`), its `onInstalled`, `onStartup` and `storage.onChanged` listeners (`:553-563`) and its SET-007 test cases. Do not port them; `base/rulesets.js` owns this. Its top-level names must also not collide with the parts above.

### Task 6: Release zip (BASE-007)

**Files:**
- Create: `tools/build-zip.js`, `tests/build-zip.test.js`
- Modify: `AGENTS.md` ("Where Things Are"), `docs/DEVELOPMENT.md` (test table, zip command)

**Interfaces:**
- Produces: `buildZip({ srcDir: string, outFile: string }): { entries: string[] }` (`module.exports = { buildZip }`); CLI `node tools/build-zip.js` writes `release/deffica-<version from extension/manifest.json>.zip` and prints its path

- [ ] **Step 1: Write the failing tests.** They copy the tracked files of `extension/` (listed with `git ls-files extension`, not with the script's own filter) into a temporary directory, add the fixtures there and never write into the repository. The test reads the zip with its own central-directory parser and `zlib.inflateRawSync`.

```js
// fixtures: _metadata/generated_indexed_rulesets/x, .DS_Store, duet/.hidden, duet/_nested.js
// "BASE-007: _metadata/ is left out"            no entry starts with "_metadata/"
// "BASE-007: the mux.js licence is included"    "vendor/mux.js/LICENSE" in entries
// "BASE-007: every other file is at the top level, byte for byte"   entries equal the sorted tracked list plus
//     duet/_nested.js (so neither dotfile is in it); contents equal
```
- [ ] **Step 2: Run** `node --test tests/build-zip.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** with `node:fs`, `node:path` and `node:zlib` only (Node has no zip writer: write the local headers, central directory and end record). Deflate entries, compute CRC-32 in the script with its own table (`zlib.crc32` would require Node 22.2), forward slashes, sorted names, no directory entries, a fixed timestamp (1980-01-01) so the same input gives the same bytes. Skip top-level names that start with `_`, and files and directories whose name starts with `.` at any depth. Create the output directory and overwrite an existing file.
- [ ] **Step 4: Run** all verification commands. Then `node tools/build-zip.js` and, in PowerShell, `Expand-Archive` the result into a temporary directory: it succeeds and holds `manifest.json` at the top. `git status` shows nothing under `release/`.
- [ ] **Step 5: Update the two documents**, listing the 3a test files in the DEVELOPMENT.md table.
- [ ] **Step 6: Commit.** `[🔨] Add the release zip script`.

### Audit gate after Task 6 (controller)

- [ ] Have a fresh subagent audit the branch against the spec and this plan (AGENTS.md) and fix the findings in new commits. Only then does the maintainer run checks A1 to A3, and only after them Task 7 changes statuses. If anything under `extension/` changes after a check, run the affected check again.

### Task 7: Record the results and push

**Precondition:** the audit gate is passed, and the maintainer has then done checks A1 to A3 below on that head (again for any check affected by a later change under `extension/`) and reported the results. A requirement whose manual check is not done or failed stays `Accepted`, and the unit is not finished.

**Files:**
- Modify: `docs/spec/architecture.md` (BASE-005, BASE-007, COEX-001), `docs/spec/services/duet/features/settings.md` (SET-007)

- [ ] **Step 1: Set the four statuses to `Implemented`** and write each 「確認方法」 line in Japanese. Name the test files and, for a manual check, write out the steps done and their observed result (not only "A1"), with the real date:
  - BASE-005: `tests/manifest.test.js`
  - BASE-007: `tests/build-zip.test.js`, and the steps of check A3
  - COEX-001: `tests/coex.test.js`, `tests/coex-reader.test.js`, `tests/service-worker.test.js`, and the steps of check A1. It must also say that criterion 7 was checked on `readCoex` only, and that unit 3b re-checks it with a loaded content script (row E1 of implementation-plan section 3)
  - SET-007: `tests/rulesets.test.js`, `tests/service-worker.test.js`, and the steps of check A2

  Update each file's 最終更新 line if it has one. Do not change BASE-001, BASE-002, BASE-004 or BASE-006. In `settings.md`, the new line must contain neither `BetterDuet` nor a bare lowercase `guard` (only `duet_guard`): `tests/spec.test.js` rejects both.
- [ ] **Step 2: Sweep names** (implementation-plan section 4): `git grep -IinE "bd-|bec-|betterEclass|BetterE-class|betterduet|better-eclass" -- extension ":!extension/vendor"`. Only the COEX-001 names (`BetterDuet`, `BetterE-class`) and the `betterDuet` / `betterEclass` fields remain.
- [ ] **Step 3: Run** every verification command and the CI steps of `.github/workflows/test.yml`. Expected: all pass.
- [ ] **Step 4: Commit.** `[📝] Mark the unit 3a requirements as Implemented`.
- [ ] **Step 5: Push.** The controller checks the identity (`git config user.name`, `gh auth status`), and runs `git push -u origin phase3a/foundation`. The controller opens the pull request with the repository template; the maintainer merges with a merge commit.

---

## Acceptance criteria map

| Requirement, criterion | Verified by |
|---|---|
| BASE-005, 1 to 4 (permissions, hosts, Chrome 111, matches) | `tests/manifest.test.js` (criterion 4 passes with no `content_scripts` yet; it gains meaning when rows are added) |
| BASE-007, 1 (`_metadata/` left out) | `tests/build-zip.test.js`, A3 |
| BASE-007, 2 and 3 (licence, tests fail without either) | `tests/build-zip.test.js` |
| COEX-001, 1 to 4 (name, variants, duplicates, ID) | `tests/coex.test.js`, `tests/service-worker.test.js` (stored value, through `background.js`) |
| COEX-001, 5 (`getAll` fails) | `tests/coex.test.js`, `tests/service-worker.test.js` |
| COEX-001, 6 (management events) | `tests/coex.test.js` |
| COEX-001, 7 (reader, 3 s and 5 s) | `tests/coex-reader.test.js` on `readCoex` only; unit 3b re-checks with the content script of row E1 (open question 2) |
| COEX-001, 8 (code search) | `tests/coex.test.js` |
| COEX-001, 9 (real Chrome) | A1 |
| SET-007, 1 (off survives a reload) | A2 |
| SET-007, 2 to 4 (Service Worker tests) | `tests/service-worker.test.js` (through `background.js`), `tests/rulesets.test.js` |

## Open questions

Not decided by the spec. **Questions 3 and 4 need the maintainer's approval:** approving this plan approves the COEX-001 wording quoted in Task 4 Step 1, and it is applied only for that reason.

1. implementation-plan section 6 lists SET-007 under unit 4's `tests/background.test.js`, while section 1 assigns the requirement to 3a. This plan tests it in 3a (`tests/rulesets.test.js`); unit 4 drops BetterDuet's SET-007 cases.
2. COEX-001 criterion 7 says the written value decides the behavior (動き). 3a has no content script, so only the value `readCoex` returns is verified. Unit 3b re-checks it with a loaded content script (row E1).
3. COEX-001 does not say how to read a stored value of the wrong shape. Proposed: read it as `"unknown"` (Task 4 Step 1).
4. COEX-001 does not say what happens when writing `deffica:base:coex` fails. Proposed: no handling, so a stale `"absent"` can leave `duet_guard` on until the next detection (Task 4 Step 1).
5. Whether disabling and enabling Deffica again keeps the ruleset state is not verified. The sync on every Service Worker start re-applies it, so A2 records only the state after a start and Chrome's own behavior stays unverified.
6. BASE-007 leaves the zip contents to the script. This plan skips only top-level `_` names (implementation-plan section 2) and dotfiles; a future `_locales/` would need an exception.
7. BASE-005's note that `chrome.tabs` works without the `tabs` permission is checked in 3b (UI-003), not here.

---

## Maintainer steps

Not for subagents. Each numbered step has one approval point: an agent that helps with a step asks first and waits for a clear yes, and no approval carries over to the next step. Never record names, student IDs, grades, course names, tokens or query values.

**Rules for every step with Deffica loaded** (PQ-3): load only the branch head with passing tests, and end the step by disabling Deffica, then re-enabling the BetterDuet and BetterE-class that you normally use. Until stage 4 merges, `duet_guard` sends DUET pages to a landing page with no script. Only if Deffica cannot be disabled, keep BetterDuet enabled.

### Acceptance checks (needed for Task 7)

These send nothing to DUET: close every DUET tab first and open none during the checks. Use BetterDuet v0.4.0 and BetterE-class v1.8.4 loaded unpacked from their GitHub zips, and Deffica's Service Worker DevTools (`chrome://extensions` → Deffica → Service Worker). "State" below means the output of:

```js
[
    (await chrome.storage.local.get("deffica:base:coex"))["deffica:base:coex"],
    await chrome.declarativeNetRequest.getEnabledRulesets(),
];
```

- [ ] **A1 (COEX-001).** Both originals off, load Deffica: both `"absent"`, rulesets `duet_guard` and `eclass_headers`. Enable BetterDuet: `betterDuet` `"enabled"`, only `eclass_headers`. With BetterDuet still enabled, press reload on Deffica and reopen DevTools: the same state. Disable it: back to `"absent"` and both rulesets. Enable BetterE-class: `betterEclass` `"enabled"`, only `duet_guard`. Disable it: back. Deffica shows no errors on `chrome://extensions`. Disable Deffica.
- [ ] **A2 (SET-007).** Both originals off, Deffica on. Run `await chrome.storage.local.set({ "deffica:duet:settings": { protection: false } })`: `duet_guard` disappears. Press reload on Deffica and reopen DevTools: still absent, the stored value still `false`. Disable and enable Deffica, and record whether it is still absent (open question 5). Opening the Service Worker DevTools starts the worker, and every start syncs the rulesets again, so A2 can only record the state after a start; whether Chrome itself keeps the ruleset state across disable and enable stays unverified. Run `await chrome.storage.local.remove("deffica:duet:settings")`: `duet_guard` returns. Disable Deffica.
- [ ] **A3 (BASE-007).** With Deffica loaded, note whether Chrome created `extension/_metadata/`, then add a dummy file `extension/_metadata/a3-dummy` so the check does not depend on Chrome. Run `node tools/build-zip.js`, then `Expand-Archive` the zip into an empty temporary directory: there is no `_metadata/`, and `vendor/mux.js/LICENSE` is there. Delete the dummy file. Disable Deffica.

### Observations (stage 3)

A declined, postponed or inconclusive observation **does not block the 3a merge**; write 未確認 and keep the row. Results go into the spec on the 3a branch, or on a new documentation branch after the merge, with tests and spec-lint passing.

- DUET results: a new entry in [platform.md](../spec/services/duet/platform.md) with the next free number (E-040 onwards; date, tabs, steps, result), the body text of platform.md that the result changes, then the matching row of 「確かめていないこと」 in [architecture.md](../spec/architecture.md). Old names such as BetterDuet may appear inside `E-` entries, not in platform.md's body text (`tests/spec.test.js`).
- e-class results: where the spec already asks for them. Only URL shapes (path pattern and parameter names), status codes and redirect hosts.

| Step | Observation | Blocks |
|---|---|---|
| O1 | ~~Q-ECORE-14 option D (PQ-2)~~ not needed (2026-12-12) | nothing; ECORE-009 is `Deprecated` |
| O2 | BetterDuet content scripts and open tabs | premise of unit 4 (COEX-002) |
| O3 | disabled BetterDuet early hook | premise of unit 4 (COEX-004, DUET side) |
| O4 | `/deffica-landing` and the session | unit 4 (COEX-004, GUARD-001); required before O5 |
| O5 | Q-COEX-2 | nothing (recorded only) |
| O6 to O9 | other stage 3 observations | see each |

- (withdrawn) **O1: no longer needed. Do not run it.** On 2026-12-12 the maintainer did not approve the observation and retired ECORE-009; the question moved to issue #15 (see Q-ECORE-14 in [e-class architecture.md](../spec/services/eclass/architecture.md)). The original steps are kept below as history. ~~Log out of DUET and close its tabs first: a redirect from e-class to DUET would be a GET with the DUET cookie. Deffica off, BetterE-class v1.8.4 on, because it issues the requests in question. In DevTools settings turn on "Auto-open DevTools for popups", so that 別ウインドウ requests are captured. Open DevTools Network with "Preserve log" on both the e-class tab and BetterE-class's Service Worker (the intermediate-page fetch, `EC:background.js:173`, appears only there). Take no quiz, submit nothing and mark nothing as read. Produce each request: open the top page (deadline requests `score_summary_table/contents`); preview a textbook file and an attachment with BetterE-class's buttons (`loadit.php` / `file_down.php`); save one textbook video (playlists and segments); click a "別ウインドウ" PDF or attachment link and a `loadit.php?action=redirect` link. A `chrome.downloads` request shows in neither view, so also open one `/webclass/data/` file URL in a tab with DevTools open. Record every 3xx, whether any 別ウインドウ or attachment link carries `action=redirect`, and any path that could not be observed as 未確認. Write the results into all four places that hold this unverified row (line numbers as of 2026-12-11): [e-class architecture.md](../spec/services/eclass/architecture.md):404 (and Q-ECORE-14), [deadlines.md](../spec/services/eclass/features/deadlines.md):242, [files-and-attachments.md](../spec/services/eclass/features/files-and-attachments.md):516 and [textbook-video.md](../spec/services/eclass/features/textbook-video.md):341. The maintainer then decides ECORE-009.~~
- [ ] **O2.** Deffica and BetterDuet off. Open DUET from the SSO portal (new tab). Enable BetterDuet without touching that tab. In its DevTools, Sources → Content scripts lists no BetterDuet, and `sessionStorage.getItem("betterduet:tab")` is `null`.
- [ ] **O3.** Deffica off, BetterDuet on. Open DUET from the portal, then disable BetterDuet without reloading. Press the side menu 「お知らせ」 (changes no data). Record whether the screen opens normally. A failure can log DUET out. Then close that DUET tab without reloading it.
- [ ] **O4 (end of 3a; needs this approval because it may log out).** Deffica and BetterDuet off. Tab A: DUET home from the portal. Tab B: paste `https://duet.doshisha.ac.jp/deffica-landing` into the address bar (typing risks an autocompleted DUET page URL). Tab A: press 「お知らせ」. Record whether tab B got a 404 and tab A still works.
- [ ] **O5 (only after O4 shows no effect).** **Warning:** if neither rule redirects, the GET below reaches DUET and logs the session out (E-002). In this order: close every DUET tab; enable BetterDuet (protection on) and Deffica, and note which was installed later; open DUET fresh from the portal; only then, in Deffica's DevTools, run `await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: ["duet_guard"] })` (enabling it first can send the portal entry to the scriptless `/deffica-landing`). Confirm with `getEnabledRulesets()` that Deffica lists `duet_guard` and BetterDuet lists `guard`; if either is missing, stop. Paste `https://duet.doshisha.ac.jp/gakusei/html/fb/fb010/FB01002G.html` into a new tab and record which landing path receives it. Then reload Deffica and disable it. Write the result into the `E-` entry, platform.md's body (without the original extensions' names), Q-COEX-2, and the sentence in COEX-001 「検知するまでの間」 that says this is not yet verified.

The next four are due in stage 3, not necessarily 3a; do them now or during 3b, with Deffica off.

- [ ] **O6 (Q-DUE-2; before unit 5a, DUE-003 and TOP-004).** On the e-class top page, note the shape of course names (where `-` appears), with placeholders only. Write into [deadlines.md](../spec/services/eclass/features/deadlines.md).
- [ ] **O7 (Q-LOOK-1; blocks nothing).** With BetterE-class dark mode on, note which page types still render wrongly. Write into [appearance.md](../spec/services/eclass/features/appearance.md).
- [ ] **O8 (Q-TOP-2; may change TOP-005 before unit 5a).** Check whether a course page opens from a URL without the `acs_` parameter. Write yes or no into [course-top.md](../spec/services/eclass/features/course-top.md).
- [ ] **O9 (Q-ECORE-11; blocks nothing).** Check whether textbook and quiz pages ever mix `http` and `https` frames. Write into [e-class architecture.md](../spec/services/eclass/architecture.md).
