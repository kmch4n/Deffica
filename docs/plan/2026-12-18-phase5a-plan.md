# Phase 5a (e-class screens) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** BetterE-class v1.8.4 の、通信を伴わない画面の機能（外観、コースページ、トップページ、締切の札と一覧）を同じ動きで Deffica に移し、16件の要件を `Implemented` にします。

**Architecture:** 移植元のファイルを `extension/eclass/` に逐語コピーし、Prettier で整形してから、`docs/plan/implementation-plan.md` の4章の表で名前を変えます。そのうえで、仕様が求める箇所だけを変えます。変える箇所は、検知の結果を待つこと（COEX-003）、保存のキーと古い版からの移行をなくすこと（BASE-002）、ダークモードの CSS を `html` の暗い配色の印で条件づけること（LOOK-002）、二度動いても増えないこと（LOOK-005、PAGE-005）です。`manifest.json` の行は最後に足します。

**Tech Stack:** Manifest V3、素の JavaScript、ビルドなし、npm の依存なし、Node.js 組み込みのテストランナー、`npx` 経由の Prettier 3.3.3。

**Spec:** `docs/spec/README.md`、`docs/spec/architecture.md`（`BASE`、`UI`、`COEX`）、`docs/spec/services/eclass/`（`architecture.md`、`features/appearance.md`、`course-page.md`、`course-top.md`、`deadlines.md`）、`docs/plan/implementation-plan.md`（単位 5a）。ブランチ: `phase5a/eclass-screens`。

**Source:** BetterE-class のタグ `v1.8.4`（コミット `6cb0509`）。読むだけで、編集、コミット、チェックアウトはしません。以下の `EC:<path>` はそのタグの中のファイル、`$EC` はローカルの写しを指します。`$EC` の実際のパスは、追跡するファイルに書きません。

## 決めてほしいこと

次の6件に答えてください。どれも仕様と承認済みの計画だけでは決まりません。D1〜D3 は実装を始める前（Task 1）、D4〜D6 は実機の確認の前に要ります。

| # | 決めること | 選択肢（先頭が推奨） | いつまでに |
| --- | --- | --- | --- |
| D1 | 5a で `utils/deadline-api.js` をどう入れるか。implementation-plan の7章は「残り時間と日時の表示は 5a、取得は 5c」と分けるとしています。しかし `deadline-list.js` が表示の関数を使うのは、取得した課題を並べるときだけです（`EC:deadline-list.js:114-138`）。取得がない 5a では一度も呼ばれません | A（推奨）：5a では `deadline-api.js` をコピーも読み込みもしない。E11 の行は `utils/icons.js`、`deadline-list.js` だけにする。`deadline-list.js` は丸ごと変えずに移す。`DefficaEclass.deadlines` がないので `loadTaskDetails` は空の結果を返し（`EC:deadline-list.js:189-192`）、一覧は詳細のないまま出る（DUE-003）。費用：E11 の行と7章の分け方が、承認済みの計画と違う。計画に注記を足す（Task 11）。B：7章のとおり、`fetchApproachingTasks` を除いた `deadline-api.js` を 5a で入れる。費用：元にない分岐を足すか、トップページを開くたびに科目ごとに1回、コンソールに警告が出る（`TypeError` を `loadTaskDetails` が受け止める） | Task 1 |
| D2 | ダークモードの CSS をどう条件づけるか。LOOK-002 は「すべての規則が `html.dfe-dark` を条件にする」と求めます。移植元の約730行（`EC:dark-mode.js:38-768`）は条件がなく、Issue #14 は「そのまま移す」としています | A（推奨）：各セレクターの頭に `:where(html.dfe-dark) ` を付ける（`html` だけのものは `html:where(.dfe-dark)`、`:root` は `:root:where(.dfe-dark)`）。`:where()` は詳細度を増やさないので、どの規則が勝つかは移植元と同じになる。移植元の `::-webkit-scrollbar` などの規則（`EC:dark-mode.js:480-494`）はページ全体のスクロールバーにも効くので、`:where(html.dfe-dark) ::-webkit-scrollbar…` に加えて `html:where(.dfe-dark)::-webkit-scrollbar…` も書き、元と同じ範囲に効かせる。費用：見慣れない書き方になり、スクロールバーの規則は2通り書く。B：頭に `html.dfe-dark ` を付ける。費用：詳細度が上がり、e-class 自身の規則との勝ち負けが変わる箇所が出る | Task 1 |
| D3 | 画面のテストに使う偽の DOM をどこに置くか。npm の依存は入れられないので jsdom は使えません | A（推奨）：テストでない部品 `tests/eclass-dom.js` を新しく作り、`tests/popup-dom.js` の解析だけを使う。`popup-dom.js` は変えない（Issue #20 で、すでに大きすぎると指摘されている）。費用：セレクター、`MutationObserver`、描画と時計の見立てを持つ部品を新しく保守することになり、数百行になる見込み。偽の DOM で通っても実際のページで動くとは限らないので、実機の確認は省けない。B：`popup-dom.js` を広げる。費用：Issue #20 の問題が大きくなる | Task 1 |
| D4 | PAGE-002 の「計算済みの `display`」の条件（元の目次が隠れること、左の列がないときの浮いた目次が幅 768px 以下で隠れること）をどう確かめるか | A（推奨）：テストは、差し込んだ `style` の文字と CSS ファイルの規則を確かめる。実機では `getComputedStyle` で確かめる。浮いた目次になる実際のページが見つからなければ、そこは「未確認」と書く。B：偽の DOM に小さな CSS のカスケードを作る。費用：テストの部品が大きくなる | Task 13 |
| D5 | BetterE-class が有効な間に 5a の機能が何もしないこと（COEX-003）を、実機でも確かめるか。COEX-001 の確認方法は「5a と 5d で確かめる」と書いています | A（推奨）：一度だけ確かめる。BetterE-class と Deffica を両方有効にしてトップページとコースページを読み込み、`dfe-` の付いた要素の数（0 になるはず）と `deffica:eclass:ui:` のキーの有無を読む。終わったら元に戻す。B：テストだけにする | Task 13 |
| D6 | TOP-005 の「ブラウザを閉じてからログインし直しても、ピン留めが残る」をどう確かめるか。Chrome を開き直すと DUET のタブも元に戻り、それが DUET への GET になります（`docs/DEVELOPMENT.md`） | A（推奨）：すべての窓とプロフィールに DUET のタブがないことを確かめ、行うたびに承認を取って、`docs/DEVELOPMENT.md` の手順で Chrome を開き直す。e-class へのログインはメンテナーが行う。B：確かめず、「未確認」と書く | Task 13 |

決定（2026-12-19、メンテナー）：D1〜D6 はすべて A。あわせて、この計画を承認した。

この計画の承認は、上の表の回答と合わせて、次の2つの承認も兼ねます。

- このブランチの先頭（テストがすべて通る状態）の Deffica を Univ の Chrome に読み込み、e-class を開いて確かめること
- 確認の間は BetterE-class と BetterDuet を無効にし、終わったら3つの拡張機能を確認の前の状態に戻すこと

e-class の状態を変える操作は、この承認には入りません。「Real-Chrome checks」の表で「承認」とした項目は、その場で1件ずつ聞きます。

## Scope

16件の要件です。2026-12-18 に仕様を読み、16件すべてが `Accepted` で、implementation-plan の1章の 5a の行と数も名前も合うことを確かめました。

| Requirements | Verification | Status after this unit |
| --- | --- | --- |
| LOOK-002、LOOK-003 | 移したテスト、新しいテスト、実機 | `Implemented` |
| LOOK-004、LOOK-005、PAGE-002〜PAGE-005、TOP-002、TOP-003、TOP-006、DUE-002、DUE-003 | 新しいテストと実機 | `Implemented` |
| TOP-004、TOP-005 | 移したテスト、新しいテスト、実機 | `Implemented` |
| UI-003 | 3b のテスト（今の名前のまま）と実機 | `Implemented` |
| COEX-003 | 5a の部分のテスト（実機は D5） | `Accepted` のまま（5d） |
| DUE-005 | 移したテストを偽の `deadlines` で通す | `Accepted` のまま（5c） |

UI-003 の設定画面の側は 3b でできています。5a で行うのは、確認方法に3b のテストの名前を書くことと、受け入れ条件の実機の2件（e-class のタブだけが再読み込みされること、ダークモードの切り替えが `tabs` 権限なしで2つのタブに届くこと）です。

範囲の外:

- 移した機能の改善と修正。Issue に書くだけにします。Issue #12（ダークモードの崩れ）、Issue #13（ピン留めの URL）、Issue #14 の未決の項目（検知を待つ間の白い表示を含む）がこれに当たります
- e-class への `fetch`、`eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile`（5c）。5b のファイル。お知らせの帯 ECORE-007（5d）
- Issue #20 の `popup-dom.js` の整理

## Global Constraints

どのタスクにも当てはまります。

**検知を待つ**（COEX-001、COEX-003）:

- 5a の機能のスクリプトは、どれも最初に `const coex = await DefficaCoexReader.readCoex();` を待ち、`coex.betterEclass === "enabled"` なら何もしません。設定を読む、リスナーを足す（`chrome.runtime.onMessage`、`onSettingsChanged`、`MutationObserver`、イベント）、`deffica:eclass:ui:*` に書く、DOM に触れる、のどれも、この判定のあとに置きます
- `"unknown"` と `"absent"` では動きます。COEX-001 と COEX-003 は、e-class の機能を止めるのを `"enabled"` のときだけと決めています。`"unknown"` では止めません
- 判定より前に届いたメッセージ（ダークモード、時間割）は受けません。判定のあとで今の設定を読み直すので、取りこぼしても最後の状態は正しくなります
- 部品（`utils/icons.js`、`utils/material-icons.js`、`utils/ui-state.js`、`utils/expand-transition.js`）は関数を定義するだけで、DOM にも保存にも触れません。判定は要りません

**通信と権限:**

- 5a の先頭のコミットに `fetch` を含めません（implementation-plan 7章）。D1 が A なら `deadline-api.js` そのものを入れません
- 新しい権限、ホストの権限、外への送信を足しません
- 振り分け係（`base/router.js`）に e-class の `type` を登録しません。タブの中の `chrome.runtime.onMessage` のリスナーは返事をしません（`sendResponse` を呼ばず、`true` を返さない。BASE-001）

**部品の形:**

- 行 E1（`base/coex-reader.js`、`eclass/utils/settings.js`）は変えません。ECORE-001 のテストと記録が、その中身を決めています
- 部品は即時関数のままにし、`globalThis.DefficaEclass = globalThis.DefficaEclass || {};` のあとにプロパティを足します。`DefficaEclass` 全体を置き換えると `.settings` が消えます
- トップページでは `utils/icons.js` が E11、E12、E13 の3回、同じ isolated world に読み込まれます。どのファイルも、いちばん外側に `const`、`let`、`class` を置きません（2回目で「already declared」になる）
- CSS ファイルのすべてのセレクターに `dfe-` を含めます（COEX-003。CSS は検知より前に注入される）。`@keyframes` の中の `from`、`to`、割合はセレクターでないので除きます

**名前**（implementation-plan 4章）:

- `bec-`／`--bec-` → `dfe-`／`--dfe-`。`betterEclass-<x>`、`betterEclass<X>` の ID とクラス → `dfe-<x>`（例：`dfe-toc-sidebar`、`dfe-hide-original-toc`、`dfe-timeline-body`、`dfe-pinned-courses`、`dfe-pin-button`、`dfe-deadline-list`、`dfe-section-courseSchedule`、`dfe-footer-link`）
- 接頭辞のない状態のクラス（`toc-*`、`unread-dot`、`new-badge`、`active`、`active-section`、`expanded`、`collapsed`、`locked`、`flat-list`、`has-action`、`is-floating`、`is-collapsed`、`is-pinned`、`is-urgent`、`is-hover`／`is-active`／`is-focus`）に `dfe-` を付けます。付けるのは、Deffica が作る要素に Deffica が名付けたクラスだけです（implementation-plan 4章）。`data-due`、`data-course-url`、`data-state`、`data-indeterminate` は `data-dfe-due`、`data-dfe-course-url`、`data-dfe-state`、`data-dfe-indeterminate` にします（`EC:bec-controls.css:87-162,284` のセレクターも）
- クラス `bec-notice`（`EC:bec-controls.css:241`、動画の下の案内）は `dfe-video-notice` にします。`dfe-notice` は COEX-003 の帯の ID なので使いません
- ダークモード：クラス `betterEclass-dark` → `dfe-dark`、`style` の ID `betterEclassDarkMode` → `dfe-dark-mode`、警告 `betterEclassDarkModeWarning` → `dfe-dark-mode-warning`、`window.betterEclassDarkModeObserver` → `DefficaEclass.darkModeObserver`
- `window.BetterEclassUtils.<x>` → `DefficaEclass.<x>`（`icons`、`uiState`、`expandTransition`、`getMaterialTypeIconName`、`settings`）。`@keyframes bec-spin`、`bec-indeterminate` → `dfe-`。`[BetterE-class]` → `[Deffica]`。CSS ファイル `bec-*.css` → `dfe-*.css`
- 保存のキー：`betterEclass_ui_<name>` → `deffica:eclass:ui:<name>`（`pinnedCourses`、`collapsedSections`、`courseTimelineCollapsed`）。メッセージ：`darkModeSettingChanged`、`scheduleSettingsChanged` → `eclass:` を付けたもの
- 変えないもの：e-class の名前（`data-page`、`bkkhaki`、`#TOCLayout`、`data-target="#labelModal"`、`side-block-outer`、`side-block`、`side-block-title`、`side-block-content`、`page-header`、`btn`、`btn-default`、`btn-sm`、`data-assignment-id`、`data-class_order`、`course-data-box-normal`、`course-contents-info`、`bgc_main`、`cm-sideNav_folders`）。ダークモードの CSS が狙う e-class 自身のクラス `active`、`active-blank`（`EC:dark-mode.js:115-117,336-346,520-522,576` の `.navbar-nav > .active`、`td.active`、`td.active-blank`、`.nav-tabs > li.active`）も変えません

**移行しない**（BASE-002）:

- `migrateFromLocalStorage` を消し、呼んでいた箇所は `getState(key, defaultValue)` にします。`getState` はキーがなくても書きません（TOP-005、TOP-006 の「キーがないときは書かない」）
- ページの `localStorage`（`betterEclassPinnedCourses`、`betterEclassCollapsedSections`）と `betterEclass_ui_*` のキーは、読みも消しもしません

**移植**（implementation-plan 5章）:

- 移植元の動きを保ちます。変えてよいのは、要件、4章の表、上の承認済みの決定が求める箇所だけです
- 仕様が求める、移植元との違いは次の5つです。どれもコメントに要件の ID を書きます
  - 検知の結果を待つ（COEX-003）
  - LOOK-005 と PAGE-005 で、二度動いても増やさない
  - ダークモードの CSS の条件（D2）
  - 保存のキーと移行（BASE-002）
  - フッターのリンクの名前、リンク先、`title`（LOOK-005、Q-ECORE-10）
- 追記（2026-12-19、監査）：上の5つのほかに、次の2つも移植元と違います
  - コースの目次（PAGE-002）も、二度動いても増やさない（course-page.md の「同じ場所に部品を2つ以上足さない」）
  - スクロールバーの規則は、D2 の文面の `html:where(.dfe-dark)::…` でなく `:where(html.dfe-dark)::…` にした。当たる要素は同じで、詳細度を上げないためです
- コミットの順は、逐語コピー、整形、名前の変更、仕様に合わせる変更です

**リポジトリ:**

- 仕様と利用者向けの文書は日本語、コード、コメント、コミットメッセージは英語です
- UTF-8（BOM なし）、LF。Prettier は `tools/**/*.js`、`tests/**/*.js`、`extension/**/*.{js,json,css}` だけにかけます
- コミットの件名は `[gitmoji] English subject` で、72字以内にします。毎回 `gitmoji` スキルを使います。`Co-Authored-By` は付けません。ファイルは名前で stage します
- Issue と draft の pull request は、この作業を頼んだ側が作ります。実装する側は作りません
- テストの見立てのページに、実際の e-class の文字（科目名、氏名、学籍番号）を入れません。仕様の例（`〇〇演習-ab`、`101`）を使います

## Review Focus

仕様が求めているのに、受け入れ条件が名指ししていない失敗です。どれも、示したタスクにテストがあります。

1. 検知を待つ間にダークモードのメッセージが届く。判定のあとの状態は、メッセージでなく、読み直した設定で決まる（Task 5）
2. ダークモードをオン、オフ、オンと切り替える。`style` は1つ、`MutationObserver` は1つで、オフにすると移植元と同じく書き換えた属性が戻る（Task 5）
3. 同じ部品が1つの文脈に何度も読み込まれる。トップページとコースページが受け取るスクリプトを、行の順に1つの文脈で動かしても例外が出ない（Task 10）
4. 締切課題リストとピン留め科目が、どちらも判定を待ってから元の遅れで動く。ピン留め科目は、締切課題リストのすぐ下に置かれる（Task 7）
5. BetterE-class が有効なとき、5a のスクリプトは DOM、保存、リスナーのどれにも触れない（Task 9）

## File Structure

| File | From | Responsibility |
| --- | --- | --- |
| `extension/eclass/dark-mode.js` | `EC:extension/dark-mode.js` | LOOK-002〜LOOK-004 |
| `extension/eclass/footer-branding.js` | `EC:…/footer-branding.js` | LOOK-005 |
| `extension/eclass/course-toc-sidebar.js` | `EC:…/course-toc-sidebar.js` | PAGE-002、PAGE-003 |
| `extension/eclass/course-timeline-toggle.js` | `EC:…/course-timeline-toggle.js` | PAGE-004 |
| `extension/eclass/eclass-top-button.js` | `EC:…/eclass-top-button.js` | PAGE-005 |
| `extension/eclass/schedule-customizer.js` | `EC:…/schedule-customizer.js` | TOP-002 |
| `extension/eclass/pinned-courses.js` | `EC:…/pinned-courses.js` | TOP-003〜TOP-005 |
| `extension/eclass/collapsible-sections.js` | `EC:…/collapsible-sections.js` | TOP-006 |
| `extension/eclass/deadline-highlight.js` | `EC:…/deadline-highlight.js` | DUE-002 |
| `extension/eclass/deadline-list.js` | `EC:…/deadline-list.js` | DUE-003（DUE-005、DUE-006 の部分は 5c まで動かない） |
| `extension/eclass/utils/{icons,material-icons,ui-state,expand-transition}.js` | `EC:…/utils/` | 部品 |
| `extension/eclass/{dfe-tokens,dfe-controls}.css` | `EC:…/{bec-tokens,bec-controls}.css` | 共通の見た目 |
| `extension/eclass/{course-sidebars,side-widgets,deadline-list,deadline-highlight,collapsible,pinned-courses}.css` | `EC:…/` | 各機能の見た目 |
| `tests/eclass-dark-mode.test.js`、`eclass-deadline-list.test.js`、`eclass-pinned-courses.test.js`、`eclass-ui-state.test.js`、`eclass-debug-settings.test.js` | `EC:tests/{dark-mode,deadline-list,pinned-courses,ui-state,debug-settings}.test.js` | implementation-plan 6章の名前 |
| `tests/eclass-dom.js` | 新規（D3） | 偽の DOM。テストではない |
| `tests/eclass-appearance.test.js`、`eclass-course-page.test.js`、`eclass-top-page.test.js`、`eclass-deadline-highlight.test.js`、`eclass-coex.test.js` | 新規 | 新しく書くテスト |
| `extension/manifest.json`、`tests/manifest.test.js` | 既存 | 行 E2、E6〜E13 |

`utils/deadline-api.js` と `EC:tests/deadline-api.test.js` は、D1 が A なら 5c で入れます。

## Commit order and red commits

`node --test tests/*.test.js` は Task 1 の逐語コピーから Task 3 の終わりまで失敗します（移したテストが移植元のパスと名前を指すため）。Prettier の確認は、逐語コピーのコミットだけで失敗します（2026-12-18 に写しで確かめると、移すファイルのうち10個が幅 120 の確認で失敗した。D1 が B なら `deadline-api.js` を加えて11個）。ほかのコミットでは失敗しません。push するのは先頭が通るときだけです。実際の Chrome に読み込むのも、通る先頭だけです。マージはマージコミットで行います。

---

### Task 1: Copy BetterE-class verbatim, then format

**Precondition:** メンテナーが D1〜D3 に答えている。

**Files:**
- Copy: File Structure の表の `extension/eclass/` のファイル（js 14個、css 8個）と、テスト5個
- 新しいパス：`EC:extension/<x>` → `extension/eclass/<x>`、`bec-tokens.css` → `dfe-tokens.css`、`bec-controls.css` → `dfe-controls.css`（ファイル名の変更はこのコミットに含める。中身は変えない）、テストは implementation-plan 6章の名前

- [ ] **Step 1: 逐語コピー。** `git -C "$EC" -c core.autocrlf=false -c core.eol=lf archive v1.8.4 <paths>` で一時ディレクトリに取り出してコピーし、全ファイルで `git diff --no-index --exit-code <取り出したもの> <新しいパス>` が 0 で終わることを確かめる。件名：`Copy the BetterE-class screen features verbatim`
- [ ] **Step 2: 整形。** 足したファイルのうち `.js` と `.css` に `npx --yes prettier@3.3.3 --write` を実行し、その結果だけをコミットする。親のコミットに同じコマンドを実行すると同じ内容になることを確かめる。件名：`Format the copied e-class files`

### Task 2: Test DOM helper (D3)

**Files:**
- Create: `tests/eclass-dom.js`（テストではない。`*.test.js` にしない）

**Interfaces:**
- `createPage(html, { url, innerHeight, innerWidth }) → { window, document, chrome, storage, messages, flush, advance }`
- `chrome` は、`storage.local`（`get`、`set` の呼び出しを記録）、`storage.onChanged`、`runtime.onMessage`（リスナーを記録し、`messages.send(message)` で配る）、`runtime.getManifest()`（`version`）を持つ。`deffica:base:coex` の既定は両方 `"absent"`
- `load(page, ["base/coex-reader.js", "eclass/utils/settings.js", …])` は、ファイルを1つの `node:vm` の文脈で順に動かす
- `flush()` は保留中の Promise と描画（`requestAnimationFrame`）を進め、`advance(ms)` は偽の時計を進める

- [ ] **Step 1:** `popup-dom.js` の `parseHtml` を使い、足りないものを `eclass-dom.js` の中で足す。セレクターは `*=`、`^=`、`:not()`、`>`、`:scope >`、カンマ。要素は `closest`、`style`（宣言の読み書きと `cssText`）、`getAttribute` などの属性、`scrollIntoView`（呼び出しを記録）、`getBoundingClientRect` と `scrollHeight`（テストが値を決める）、`isConnected`。ほかに `MutationObserver`（`childList`、`subtree`、`attributes`）、`getComputedStyle`（インラインの `style` と属性 `bgcolor` だけを見る。D4 が A のとき）を足す
- [ ] **Step 2:** 部品そのもののテストは足さない。各テストファイルが使う範囲で確かめる。`popup-dom.js` は変えない
- [ ] **Step 3:** 件名：`Add a fake DOM for the e-class screen tests`

### Task 3: Rename and the shared parts (BASE-002, TOP-005)

**Files:**
- Modify: Task 1 のファイルすべて

- [ ] **Step 1: 名前の変更。** Global Constraints の「名前」を当てる。テストは新しいパスと `DefficaEclass` を指すようにする。動きは変えない
- [ ] **Step 2: 移行をなくす。** `utils/ui-state.js` から `migrateFromLocalStorage` を消し、保存の接頭辞を `deffica:eclass:ui:` にする。`pinned-courses.js` と `collapsible-sections.js` の呼び出しを `getState` に替え、`LEGACY_STORAGE_KEY` を消す。`DefficaEclass.uiState = { getState, setState }`
- [ ] **Step 3: テスト。** `tests/eclass-ui-state.test.js` の移行のテスト2件を、次に置き換える。
  - `TOP-005: getState returns the default and writes nothing when the key is missing`
  - `TOP-005: setState writes under deffica:eclass:ui:`
  - `BASE-002: page localStorage and betterEclass_ui_ keys are never read or removed`
- [ ] **Step 4:** 移したテストの名前の頭に要件の ID を付ける（`LOOK-003:`、`TOP-005:`、`DUE-003:` と `DUE-005:`（振り分けは Task 8 Step 1）、`ECORE-002:`）。移したテストが通り、ほかに失敗がないことを確かめる。件名：`Rename the e-class screen features to Deffica names`

### Task 4: The coexistence gate (COEX-003)

**Files:**
- Modify: 5a の機能のスクリプト10個（部品は除く）

- [ ] **Step 1:** 各スクリプトの即時関数の最初で、Global Constraints の「検知を待つ」のとおりに判定する。`document_start` に読み込むもの（`dark-mode.js`、`deadline-highlight.js`）も同じにする。ダークモードと時間割の `onMessage` の登録は、判定のあとに移す。`dark-mode.js` は、関数の定義を即時関数の中で同期のまま残し、起動とリスナーの登録だけを判定のあとに置く。移したテストは、ソースから関数の定義を切り出して使うためである
- [ ] **Step 2: 移したテストの準備を直す。** 判定を足すと、`eclass-pinned-courses`、`eclass-deadline-list`、`eclass-dark-mode` の移したテストは `DefficaCoexReader` がないので失敗する。同じコミットで、次のように直す
  - 各テストの準備に、両方 `"absent"` を返す `DefficaCoexReader.readCoex` の見立てを、機能のスクリプトより先に用意する。`base/coex-reader.js` を読み込む場合は、偽の `chrome.storage.local.get` が `deffica:base:coex` を返すようにする
  - `eclass-pinned-courses` の準備は、偽の `setTimeout` がすぐに実行し、`setImmediate` で結果を返す。`readCoex` の見立てはすぐに解決する Promise にし、保存の読み書きがその前に終わることを確かめる。終わらなければ、準備が `flush()` を待つようにする
  - `eclass-dark-mode` は、ソースを切り出す目印が判定を足したあとも見つかることを確かめる
- [ ] **Step 3:** テストは Task 9 でまとめて書く。ここでは移したテストがすべて通ることを確かめる。件名：`Wait for the coexistence result in the e-class screens`

### Task 5: Appearance (LOOK-002〜LOOK-005)

**Files:**
- Modify: `extension/eclass/dark-mode.js`、`footer-branding.js`
- Test: `tests/eclass-dark-mode.test.js`（移したもの）、`tests/eclass-appearance.test.js`

- [ ] **Step 1 (D2):** ダークモードの CSS のセレクターを、D2 の答えのとおりに条件づける。`@media` の中のセレクターも同じにする。CSS の文字は `style` の中身として確かめる（`document.getElementById("dfe-dark-mode").textContent`）。ソースを正規表現で切り出さない
- [ ] **Step 2 (LOOK-005):** 二度動いても、リンクを1つに保つ（すでに `dfe-footer-link` のリンクがあれば何もしない）。版は `chrome.runtime.getManifest().version` から読む
- [ ] **Step 3: テスト。**
  - `LOOK-002: dark mode darkens inline white and keeps bgc_main`
  - `LOOK-002: an element added later is darkened after the next frame`
  - `LOOK-002: with the switch off nothing changes`
  - `LOOK-002: every dark mode rule is conditioned on html.dfe-dark`
  - `LOOK-002: rules for e-class's own active and active-blank classes keep those names`（`td.active`、`td.active-blank`、`.nav-tabs > li.active` の規則が `dfe-active` にならずに残る）
  - `LOOK-003: the off message restores the page without reload`
  - `LOOK-003: a value the page changed after dark mode wrote it is kept`
  - `LOOK-003: on, off, on leaves one style and one observer`
  - `LOOK-003: an unprefixed darkModeSettingChanged is ignored and no reply is sent`
  - `LOOK-004: the message page gets the banner instead of dark mode`
  - `LOOK-004: the banner leaves after 5.5 s and a second on message adds none`
  - `LOOK-004: with the switch off no banner appears`
  - `LOOK-005: the footer gains the Deffica link with the manifest version`
  - `LOOK-005: running twice leaves one link`
  - `LOOK-005: without the footer nothing happens`
- [ ] **Step 4:** 件名：`Port the e-class appearance features`

### Task 6: Course page (PAGE-002〜PAGE-005)

**Files:**
- Modify: `extension/eclass/course-toc-sidebar.js`、`course-timeline-toggle.js`、`eclass-top-button.js`、`course-sidebars.css`
- Test: `tests/eclass-course-page.test.js`

- [ ] **Step 1 (PAGE-005):** 二度動いても、ボタンを1つに保つ
- [ ] **Step 2 (PAGE-002):** `enableTocSidebar` がオンに変わったときにページを自分で再読み込みする動き（Q-PAGE-1 の A）は、そのまま残す。再読み込みするのはコースページ自身だけである
- [ ] **Step 3: テスト。** 見立てのページは course-page.md の受け入れ条件のとおりにする（左の列 `.col-sm-4.col-md-3`、`ul.cm-sideNav_folders`、`javascript:switchQuestion('#s1')` など）。
  - `PAGE-002: one TOC at the end of the left column, with a New badge and no lock on the first section`
  - `PAGE-002: opening a section shows the material rows with type, unread, New and unavailable`
  - `PAGE-002: a material click scrolls it to the center and flashes it for 1.6 s; an unavailable row does not scroll`
  - `PAGE-002: a section-only row scrolls to the start and the active marks follow the rules`（印の残り方と外れ方、印に見た目の CSS がないこと、`#s3` がないときは何もしないこと）
  - `PAGE-002: one style hides the original TOC` (D4)
  - `PAGE-002: without the left column the panel floats and its CSS hides it at 768px or less` (D4)
  - `PAGE-002: an empty list shows 教材一覧 without すべて展開; no list or the switch off adds nothing`
  - `PAGE-002: turning the switch off removes the TOC and the style`
  - `PAGE-003: the section at the reading line is marked and its neighbours open`
  - `PAGE-003: a section the user toggled stays as the user left it`
  - `PAGE-003: the page bottom marks the last section`
  - `PAGE-003: after すべて閉じる no section opens by scrolling`
  - `PAGE-004: the heading becomes one open toggle, also when run twice`
  - `PAGE-004: a click hides the timeline and stores true`
  - `PAGE-004: a stored true starts collapsed and writes nothing`
  - `PAGE-004: the old betterEclass_ui_ key is ignored`
  - `PAGE-004: a heading other than タイムライン gets no toggle`
  - `PAGE-005: E-class Top follows the Top button and opens the top page`
  - `PAGE-005: running twice leaves one button`
  - `PAGE-005: without the Top button nothing happens`
- [ ] **Step 4:** 件名：`Port the e-class course page features`

### Task 7: Top page (TOP-002〜TOP-006)

**Files:**
- Modify: `extension/eclass/schedule-customizer.js`、`pinned-courses.js`、`collapsible-sections.js`
- Test: `tests/eclass-pinned-courses.test.js`（移したもの）、`tests/eclass-top-page.test.js`

- [ ] **Step 1: テスト。**
  - `TOP-002: hideSaturday hides the Saturday column`
  - `TOP-002: hide67thPeriod hides periods 6 and 7`
  - `TOP-002: the prefixed message applies both values without reload`
  - `TOP-002: an unprefixed scheduleSettingsChanged is ignored`
  - `TOP-003: each course link gets one unpressed pin button, also when run twice`
  - `TOP-003: pinning does not follow the link, marks both buttons and stores the name and URL`
  - `TOP-003: pressing again unpresses both and stores an empty list`
  - `TOP-004: the pinned list shows short names and a count`
  - `TOP-004: a stored javascript: URL gets no href`
  - `TOP-004: × removes the pin and keeps focus in the list`
  - `TOP-004: without pins no list appears`
  - `TOP-004: the pinned list sits right after the deadline list`（`deadline-list.js` と `pinned-courses.js` を、判定を待つ状態で一緒に動かす）
  - 移した3件（`TOP-005: pins follow the course ID when the login token changes` など）
  - `TOP-005: a missing key writes nothing`
  - `TOP-005: legacy values are neither read nor changed`
  - `TOP-005: a stored non-array reads as empty`
  - `TOP-006: four headings get one open toggle each, also when run twice`
  - `TOP-006: courseSchedule wraps the form and the table but not the next heading`
  - `TOP-006: closing and reopening store true and false in turn`
  - `TOP-006: a stored state starts only that section collapsed`
  - `TOP-006: page localStorage is ignored and left as it is, and nothing is written`
  - `TOP-006: a page without 参加している科目 gets no button there`
- [ ] **Step 2:** 件名：`Port the e-class top page features`

### Task 8: Deadline chips and list (DUE-002, DUE-003)

**Files:**
- Modify: `extension/eclass/deadline-highlight.js`、`deadline-list.js`
- Test: `tests/eclass-deadline-list.test.js`（移したもの）、`tests/eclass-deadline-highlight.test.js`

- [ ] **Step 1:** `deadline-list.js` は名前の変更と判定のほかは変えない（D1）。移したテスト8件は、ページから知らせを集める動きを見るものと、取得した課題で行を置き換える動きを見るものに分けて名前を付ける
  - `DUE-003:`（偽の `deadlines` なしで通す）：`keeps distinct deadline warnings from the same course`、`keeps separate linkless deadlines with identical warning text`、`removes repeated warnings with the same explicit assignment ID`、`keeps warnings with a shared link but no explicit assignment ID`、`keeps equal warning text when assignment links differ`、`renders course names and warnings as text instead of markup`
  - `DUE-005:`（偽の `DefficaEclass.deadlines` を入れて通す。DUE-005 は `Accepted` のまま）：`replaces course rows with unsubmitted tasks, nearest course first`、`keeps the plain row when a course's deadlines cannot be loaded`
- [ ] **Step 2: テスト。** DUE-003 の条件「取得をすべて失敗させる」は、5a では `DefficaEclass.deadlines` がない状態に当たる。
  - `DUE-002: deadline notices become chips, also when added later`
  - `DUE-002: with the switch off no class and no observer`
  - `DUE-003: one list before the e-class block with short names`
  - `DUE-003: the standard notice text is not shown`
  - `DUE-003: another notice text is shown under the course name`（「〇〇レポートの締切が近づいています」）
  - `DUE-003: without notices or with the switch off no list appears and fetch is never called`
  - `DUE-003: running twice leaves one list`
- [ ] **Step 3:** 件名：`Port the e-class deadline chips and list`

### Task 9: Coexistence and debug tests (COEX-003, ECORE-002)

**Files:**
- Test: `tests/eclass-coex.test.js`、`tests/eclass-debug-settings.test.js`（移したもの）

- [ ] **Step 1: テスト。**
  - `COEX-003: with BetterE-class enabled no 5a script touches the page, storage or listeners`（10個のスクリプトを1つずつ、`betterEclass: "enabled"` で動かし、DOM の変化、`storage.local.set`、リスナーの登録がどれも0であること）。`readCoex` が待つ間だけ足して外す `chrome.storage.onChanged` のリスナーは数えない。数えるのは、判定が終わったあとに残っているリスナーである
  - `COEX-003: with unknown the e-class features run`
  - `COEX-003: a dark mode message before the read is done is not applied`
  - `ECORE-002:` の名前を付けた移したテスト（`dark-mode.js` と `eclass-top-button.js` が `debugMode` の変更に反応すること、ダークモードの走査）。`EC:tests/debug-settings.test.js` を移すときは、設定画面のソースを調べるテスト（`popup no longer reloads only textbook tabs for debug changes`）を消し、`debugMode` に反応するファイルの一覧を 5a の2つ（`extension/eclass/dark-mode.js`、`extension/eclass/eclass-top-button.js`）に絞る（implementation-plan 6章）
- [ ] **Step 2:** UI-003 の 3b のテストは、名前も中身も変えない。仕様の確認方法（ECORE-003、BASE-006）が今の名前を引いているためである。Task 13 で、UI-003 の確認方法に次の今の名前を書く
  - 条件1：`tests/eclass-popup-settings.test.js`「ECORE-003: enableNewTab reloads every e-class tab once」「ECORE-003: the five reload items reload e-class tabs only」「ECORE-003: enableTocSidebar reloads course pages only」
  - 条件2：`tests/popup.test.js`「BASE-006, SET-001: a DUET switch touches no tab」
  - 条件3：`tests/eclass-popup-settings.test.js`「ECORE-003: every tabs.query in the popup names an e-class url」（`url` のない呼び出しは `urls.length === calls` の確認で断っている）
- [ ] **Step 3:** 件名：`Test the e-class coexistence gate and debug consumers`

### Task 10: Wire the manifest (rows E2, E6〜E13)

**Files:**
- Modify: `extension/manifest.json`、`tests/manifest.test.js`

- [ ] **Step 1: 失敗するテスト。**
  - `PAGE-002: the course page row loads the parts before the features`（E2 の js と css の並び）
  - `LOOK-002: the dark mode, chip and footer rows cover every e-class page`（E6〜E8）
  - `TOP-002: the top page rows load in order`（E9〜E13。D1 が A なら E11 の js は `eclass/utils/icons.js`、`eclass/deadline-list.js`）
  - `COEX-003: every selector of the e-class styles contains dfe-`（DUET の同じテストと同じ形。`@keyframes` の中は除く）
  - `COEX-003: every script a top page receives runs in one context`（E1、E6、E7、E9、E8、E10〜E13 を `run_at` と行の順に。コースページも同じ）
  - `DUE-003: no e-class script calls fetch in this unit`（`extension/eclass/**/*.js` を検索する。5c で、DUE-004 の「取得は1か所だけ」の確認に書き換える）
- [ ] **Step 2:** 行を、implementation-plan 3章の表のとおり D3 のあとに E2、E6、E7、E8、E9、E10、E11、E12、E13 の順で足す。E1 は `content_scripts[0]` のまま。どの行にも `all_frames` を付けない。権限と版は変えない
- [ ] **Step 3:** すべてのテスト、`node --check`、Prettier の確認、`node tools/build-zip.js` が通る。`grep -rniE "bec-|betterEclass|BetterEclass|BetterE-class" extension/` で出るのは、仕様が求める文字（`deffica:base:coex` の `betterEclass`、`base/` の検知の名前、COEX の文）だけである。件名：`Run the e-class screen features on e-class pages`

### Task 11: Documents that do not depend on the real-Chrome checks

**Files:**
- Modify: `docs/DEVELOPMENT.md`（自動テストの表に新しいテストファイル）、`AGENTS.md`（「Where Things Are」に `extension/eclass/` と `tests/eclass-dom.js`）、`docs/plan/implementation-plan.md`（D1 が A なら、3章の E11 の行と7章に「`deadline-api.js` は 5c で入れる（5a の計画の D1）」と注記）

- [ ] 件名：`Document the e-class screen features`

### Task 12: Audit gate

- [ ] 新しいサブエージェントが、`git diff main...HEAD` を16件の要件、COEX-003、この計画、`EC` v1.8.4 と照らして監査する。報告するのは、要件も承認済みの決定もないのに移植元と動きが違う箇所、判定より前に DOM、保存、リスナーに触れる箇所、`fetch` と 5c の `type`、セレクターに `dfe-` のない CSS である
- [ ] 指摘は新しいコミットで直し、Task 10 Step 3 の確認をやり直す

### Task 13: Real-Chrome checks, then records and statuses

**Files:**
- Modify: `docs/spec/services/eclass/features/{appearance,course-page,course-top,deadlines}.md`、`docs/spec/architecture.md`、`docs/spec/services/eclass/architecture.md`

- [ ] **Step 1:** push した先頭で、下の確認を行う
- [ ] **Step 2:** 16件を `Implemented` にし、それぞれに確認方法（テストの名前、日付、Chrome の版、コミット、手順）を書く。確かめなかった条件には「未確認」と理由を書く。あわせて次を直す。
  - UI-003 の確認方法に、Task 9 Step 2 の3b のテストの今の名前と、R6 の結果を書く
  - COEX-001 の確認方法の「5a と 5d で確かめる」に、5a で確かめたこと（Task 9 のテスト、D5 の結果）を書く
  - e-class の `architecture.md` の「確かめていないこと」の `tabs.sendMessage` の行（ECORE-003）に、R6 の結果を書く
  - BASE-005 の注記に、`tabs` 権限なしで動いたことを書く
  - COEX-003、DUE-005 は `Accepted` のまま。確かめた分だけを書く
- [ ] **Step 3:** spec-lint、テスト、Prettier の確認、`git ls-files --eol`。件名：`Record the e-class screen checks and mark unit 5a Implemented`。push して pull request を更新する

## Real-Chrome checks

### Rules

- ブラウザは、サインインした「Univ」の Chrome（メンテナーの常設の許可）。どの窓が Univ か分からなければ聞く
- e-class と DUET へのログインは、メンテナーが自分で行う。資格情報を入力しない
- 通る先頭の `extension/` を `tools/chrome-ext.ps1` で読み込む（`-Window` に Univ の窓を渡す）。Issue #19 のとおり、呼ぶ前に前面の窓が Univ の `chrome://extensions` であることを確かめる。確かめられなければ、メンテナーに押してもらう
- 始める前に、Deffica、BetterE-class、BetterDuet のオン・オフと、Deffica の e-class の設定を記録する。確認の間は BetterE-class と BetterDuet を無効にする。終わったら記録のとおりに戻す
- e-class の状態を変える操作（課題の提出、小テストの解答の送信、メッセージの送信、メッセージの一括既読）をしない。ピン留め、開閉、設定の切り替えは拡張機能の中の保存だけを変えるので、この操作に入らない
- DUET のタブを再読み込みしない。拡張機能を読み込み直したあとの DUET は、SSO ポータルから開き直す
- 読むのは、要素の数、クラスと ID の有無、計算済みのスタイルの値、URL の形、保存のキーの名前と件数だけにする。ページの文字、科目名、氏名、保存したピン留めの名前は出力しない
- 文字の入力に SendKeys の類を使わない。ページの中は Claude in Chrome の `javascript_tool` で読む。Tab と Enter の確認はメンテナーが押す。どうしても代わりに押すときは、直前に前面の窓を確かめてから `keybd_event` を1回だけ使う
- 予定にない e-class のエラーのページが出たら、止めて記録し、報告してから続ける
- 保存の値は、次の行だけで読む。上の2行は Deffica の Service Worker の DevTools で、最後の行は e-class のタブの DevTools で実行する。出るのは、キーの名前、件数、真偽、URL の形だけである。入力が届かなければ、メンテナーに実行してもらうか、「未確認」と書く

```js
chrome.storage.local.get(null).then((v) => console.log(Object.keys(v).filter((k) => k.startsWith("deffica:eclass:ui:") || k.startsWith("betterEclass_"))))
chrome.storage.local.get(["deffica:eclass:ui:pinnedCourses", "deffica:eclass:ui:collapsedSections", "deffica:eclass:ui:courseTimelineCollapsed"]).then((v) => console.log({ pins: (v["deffica:eclass:ui:pinnedCourses"] || []).map((p) => /^https:\/\/eclass\.doshisha\.ac\.jp\/webclass\/course\.php\/\d+\/login\?acs_=/.test(p.url)), sections: v["deffica:eclass:ui:collapsedSections"], timeline: v["deffica:eclass:ui:courseTimelineCollapsed"] }))
({ dfe: document.querySelectorAll('[id^="dfe-"], [class*="dfe-"]').length, dark: document.documentElement.classList.contains("dfe-dark") })
```

- Service Worker のエラーは、`chrome://extensions` の Deffica の「エラー」と、Service Worker の DevTools のコンソールで読む。設定画面のエラーは、設定画面を右クリックして開いた DevTools のコンソールで読む。メッセージの文だけを記録し、ページの文字が混ざる行は写さない

### Checks, in this order

「承認」は、その操作をそのまま伝え、毎回「はい」を待つことを指します。「e」は e-class へのログイン、「D」は DUET へのログインが要ることを指します。

| # | What | Requirements | ログイン | 元の拡張機能 | Approval |
| --- | --- | --- | --- | --- | --- |
| R1 | トップページ：時間割の土曜日と6・7限を切り替える。締切の札。「締切の強調表示」をオフにすると、e-class のタブが再読み込みされて本来の表示に戻る。締切課題リスト（詳細なし）。科目のリンクにマウスを合わせるとピンのボタンが出て、外すと消え、ピン留めした科目のボタンは見えたままである。科目を2つピン留めし、一覧の位置とリンクを確かめ、1つを × で外す。4つの見出しの開閉と、Tab と Enter での開閉。「その他の科目」を閉じてトップページを開き直すと、閉じたまま始まる。締切が近い課題のある科目がその日になければ、DUE-002 と DUE-003 の実機の条件は「未確認」と書く | TOP-002〜TOP-004、TOP-006、DUE-002、DUE-003 | e | 両方オフ | |
| R2 | ピン留めを残したまま Chrome を開き直し、ログインし直してピン留め科目のリンクを開く（D6）。閉じる前に、Chrome のすべての窓とすべてのプロフィールに DUET のタブがないことを確かめる。開き直しは `docs/DEVELOPMENT.md` の手順（`chrome.exe --profile-directory="Profile 1" --restore-last-session`）で行い、行うたびに承認を取る。開き直すと、Claude in Chrome は前に作ったタブグループを操作できなくなるので、新しいグループを作る | TOP-005 | e | 両方オフ | 承認 |
| R3 | コースページ：目次、教材への移動、読んでいる回の強調と開閉。元の目次が隠れることを `getComputedStyle` で確かめる（D4）。タイムラインの開閉と Tab と Enter。ほかのコースページで閉じたままか。「E-class Top」 | PAGE-002〜PAGE-005 | e | 両方オフ | |
| R4 | ダークモードをトップページ、コースページ、受信箱でオンにし、決めた要素の計算済みの色を読む。再読み込みせずにオフに戻る。`html` 要素のクラスと属性の名前だけを読み、`panel`、`bgc_main`、`MsgBox` のようにダークモードの規則が狙う名前がないことを確かめる | LOOK-002、LOOK-003 | e | 両方オフ | |
| R5 | 既読のメッセージを `msg_viewer.php` で開き、ダークモードの代わりに帯が出ること。未読のメッセージは開かない。フッターの「Deffica v<版>」とリンク | LOOK-004、LOOK-005 | e | 両方オフ | 承認 |
| R6 | e-class のタブ2つと DUET のタブ1つを開き、再読み込みが要るスイッチと、ダークモードを切り替える。e-class の2つは再読み込みされ、またはダークモードが切り替わる。DUET のタブは再読み込みされず（`performance.timeOrigin` が変わらない）、ログインしたまま。設定画面と Service Worker の DevTools にエラーがない。最後に DUET のタブを閉じ、すべての窓に DUET のタブがないことを確かめてから、拡張機能を切り替える R7、R8 に進む。「目次を表示」をオンにすると、コースページは2回再読み込みされる（設定画面の再読み込みと、ページ自身の再読み込み。Q-PAGE-1 の A）ので、不具合にしない | UI-003 | e、D | 両方オフ | |
| R7 | BetterE-class と Deffica を両方有効にして、トップページとコースページを読み込み、`dfe-` の付いた要素が0で、`deffica:eclass:ui:` のキーが増えないこと（D5）。終わったら BetterE-class を無効に戻す | COEX-003 | e | BetterE-class だけオン | |
| R8 | 片付け：3つの拡張機能と設定を、始める前の記録のとおりに戻す | | | | |

未確認のまま残りそうなもの：左の列のないコースページが見つからない場合の、浮いた目次（PAGE-002、D4）。D6 が B なら TOP-005 の実機。

## Acceptance criteria map

| Requirement | Tasks | Checks |
| --- | --- | --- |
| LOOK-002、LOOK-003 | 1、3、4、5、10 | R4、R6 |
| LOOK-004、LOOK-005 | 5、10 | R5 |
| PAGE-002〜PAGE-005 | 6、10 | R3 |
| TOP-002 | 7、10 | R1 |
| TOP-003、TOP-004 | 7、10 | R1 |
| TOP-005 | 3、7 | R2 |
| TOP-006 | 3、7 | R1 |
| DUE-002、DUE-003 | 8、10 | R1 |
| UI-003 | 9 | R6 |
| COEX-003（5a の部分） | 4、9、10 | R7 |
