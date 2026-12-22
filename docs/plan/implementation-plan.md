# 実装計画（段階 2）

- 状態: 承認済み（2026-12-11。9章の PQ-1〜PQ-4 は推奨のとおり）
- Issue: #8
- 作成日: 2026-12-11

この計画は、段階 3〜5 の実装者が一人では決められないことを決めます。仕様の正は [docs/spec](../spec/README.md) で、この計画と仕様が食い違うときは仕様に従います。コードは書きません。段階 3 の作業単位の詳しい計画は、この計画の承認後に別のファイルにします。

## 1. 目標、入力、段階

### 目標

BetterE-class と BetterDuet を、置き換え先の1つの拡張機能 Deffica にまとめます。段階 3 で土台、段階 4 で DUET、段階 5 で e-class を作ります（[基本設計](2026-12-10-foundation-design.md) の「作業の段階」）。実装するのは状態が `Accepted` の要件だけです。

### 入力

| 入力 | 場所 |
|---|---|
| 全体の仕様（`BASE`、`UI`、`COEX`） | [architecture.md](../spec/architecture.md) |
| DUET の仕様 | [architecture.md](../spec/services/duet/architecture.md)、[platform.md](../spec/services/duet/platform.md) と `features/` |
| e-class の仕様 | [architecture.md](../spec/services/eclass/architecture.md) と `features/` |
| 移植元 BetterDuet | v0.4.0（コミット `c53cbde`） |
| 移植元 BetterE-class | v1.8.4（コミット `6cb0509`） |

以下で `BD:` は BetterDuet v0.4.0 の `extension/`、`EC:` は BetterE-class v1.8.4 の `extension/` を指し、後ろの数字は行番号です。移植元の2つのリポジトリは読むだけにします。

### 段階の分け方

作業単位1つを、GitHub Issue 1つと pull request 1つにします。単位は上から順にマージします。

| 単位 | 範囲 | 主な移植元 | 要件の数 |
|---|---|---|---|
| 3a 土台 | 確認の道具、`manifest.json`、振り分け係、二重動作の検知、ルールセット、配布用 zip | `BD:core.js`、2つの `rules.json`、`EC:vendor/` | 4 |
| 3b 設定画面と設定 | 両サービスの全スイッチを持つ設定画面、e-class の設定の係 | `EC:popup.*`、`EC:utils/settings.js` | 17 |
| 4 DUET | DUET の機能のすべてと、COEX-004 の DUET の側 | BetterDuet の残り | 31 |
| 5a e-class の外観、コース、トップページ | 通信を伴わない画面の機能 | BetterE-class の該当ファイル | 16 |
| 5b e-class のメッセージ、小テスト、動画の再生 | 通信を伴わないファイルの開き方を含む | 同上 | 13 |
| 5c e-class の保存と締切の取得 | 取得の経路（7章） | 同上 | 22 |
| 5d 仕上げ | e-class の側の二重動作の扱いと、両サービスがそろって初めて確かめられる要件 | なし（コードは書く） | 6 |

### 終了条件

どの単位も、次を満たしたら終了です。

- 下の表の要件を `Implemented` にし、各要件の「確認方法」に、テスト名か手動確認の手順と日付を書いてある
- pull request の最後のコミットで、`node --test tests/*.test.js` と CI が通る
- 監査（AGENTS.md の Git Workflow）の指摘を直してある
- 5c は、BASE-003 と COEX-003 の確認（テストと手動）をもう一度行う。5c は e-class の要素と CSS を足すため、先に `Implemented` になっていても確かめ直す

「テスト」は node のテスト、「手動」は Chrome に読み込んだ手動確認です。区分は、各要件の受け入れ条件から取りました。小テストを使う実機の確認（FILE-006、FILE-009、`QUIZ`）と、実際に既読になる確認（MSG-003）は、メンテナーがその操作を承認した場合だけ行い、できなければ「未確認」と記録します。

| 単位 | テストだけ | テストと手動 | 手動だけ |
|---|---|---|---|
| 3a | BASE-005 | BASE-007、COEX-001、SET-007 | なし |
| 3b | ECORE-001 | BASE-006、UI-001、UI-002、UI-004、UI-005、ECORE-002、ECORE-003、SET-001、SET-002、LOOK-001、PAGE-001、TOP-001、DUE-001、MSG-001、FILE-001、VIDEO-001 | なし |
| 4 | LINK-002 | CORE-008、CORE-009、SET-005、COEX-002 | CORE-001〜CORE-007、NOTICE-001、NOTICE-002、TAB-001〜TAB-005、GUARD-001〜GUARD-004、BACK-001〜BACK-004、LINK-001、SET-003、SET-004、SET-006 |
| 5a | なし | LOOK-002〜LOOK-005、PAGE-002〜PAGE-005、TOP-002〜TOP-006、DUE-002、DUE-003、UI-003 | なし |
| 5b | なし | MSG-002〜MSG-004、QUIZ-001〜QUIZ-004、VIDEO-005〜VIDEO-007、FILE-002〜FILE-004 | なし |
| 5c | ECORE-004、ECORE-006、ECORE-008、FILE-011、VIDEO-003、VIDEO-008 | ECORE-005、FILE-005〜FILE-009、FILE-010、FILE-012、FILE-013、VIDEO-002、VIDEO-004、DUE-004〜DUE-006、BASE-001、BASE-004 | なし |
| 5d | なし | BASE-003、COEX-003〜COEX-005、ECORE-007 | BASE-002 |

この表で、`Accepted` の109件がどれか1つの単位に入ります。`Deprecated` の ECORE-009 は入れていません。

3a のルールセットを合わせる処理には、BASE-006 の二重動作の優先（元の拡張機能が有効なら `duet_guard` や `eclass_headers` を無効にする）を含めます。COEX-001 と SET-007 のテストが必要とするためです。BASE-006 の状態を変えるのは 3b です。

ECORE-008 の URL の確かめの共通の部分は、5b で入れます。MSG-004 が、MSG-003 の送信の前にこの確かめを求めるためです。ECORE-008 の状態を変えるのは、保存と取得の経路がそろう 5c です。

COEX-004 は2つの単位に分けて作ります。表の単位は、状態を `Implemented` にする単位です。

- 単位 4: DUET の側を作る。止めた時点の番号以下の画面からの送信の取り消しと、戻したあとの自動の入り直しの抑止（入り直しを控える印）を、COEX-004 の受け入れ条件の Service Worker と着地ページの係のテストと一緒に入れる
- 単位 5d: e-class の側を作り、COEX-004 全体を確かめて状態を変える。5d も、COEX-003 の帯（ECORE-007）、設定画面の止めている旨の文、COEX-005 の残りの文言のコードを書く

段階 3（3a と 3b）で終わるのは、基本設計の「土台の要件が `Implemented`」より少なくなります。BASE-001〜BASE-004、UI-003、COEX-002〜COEX-005 は、受け入れ条件が移植後のサービスの機能を要るためです（PQ-1）。部品は段階 3 で作り、`Implemented` にするのは確かめられる単位です。段階 3 の終了条件については、基本設計の段階の表ではなく、この計画に従います。

段階 3 では、次の実機の観察も行います。結果は仕様の該当する箇所に書きます。

| 観察 | 時期 |
|---|---|
| ~~Q-ECORE-14 の選択肢 D（Issue #7）~~ | 不要。2026-12-12 に ECORE-009 が撤回され、メンテナーが実機の観察を承認していない。問いは Issue #15 に移った |
| Q-COEX-2（元の拡張機能と両方入れたときに、どちらの遮断ルールが効くか。Issue #7） | 3a の終わり。両方が有効だと Deffica は `duet_guard` を無効にする（BASE-006）ので、Deffica の Service Worker の DevTools で `duet_guard` を有効に戻して観察し、終わったら拡張機能を再読み込みする。Deffica のルールが効くとタブが `/deffica-landing` へ移るので、下の `/deffica-landing` の行の承認を先に得てから行う |
| BetterDuet のコンテンツスクリプトは、開いているタブに入らないか（[architecture.md](../spec/architecture.md) の「確かめていないこと」） | 3a。単位 4 の COEX-002 の前提 |
| 無効にした BetterDuet の早期フックは、DUET の送信をそのまま通すか（同上） | 3a。単位 4 の COEX-004 の DUET の側の前提。状態を変えない画面の移動で確かめる |
| `/deffica-landing` を開いても、DUET のセッションに影響しないか（同上） | 3a の終わり。ログアウトするおそれがあるので、メンテナーの承認を得てから行う |
| 同じ節の残りの3行（残るおそれ、止めている間のログアウト、逆向きのずれ） | 仕様が扱いを決めて受け入れている。段階 3 では確かめず、単位 4 の実機の確認で起きたら記録する。起きる頻度は「未確認」のまま |
| Q-DUE-2（実際のトップページの科目の名前の形） | 段階 3。5a の DUE-003 と TOP-004 より前。名前そのものは記録せず、形だけを書く |
| Q-LOOK-1、Q-TOP-2、Q-ECORE-11 | 段階 3 |
| `tabs` 権限なしで `chrome.tabs` の呼び出しが動くこと（BASE-005） | 3b。設定画面ができてから |

## 2. `extension/` の構成

```text
extension/
  manifest.json
  background.js     Service Worker の入口。importScripts で下の部品を読み込む（BASE-001）
  base/             サービスに属さない部品
  popup/            設定画面（UI-001〜UI-005）
  duet/             DUET の部品。rules.json（duet_guard）を含む
  eclass/           e-class の部品。rules.json（eclass_headers）を含む
  vendor/mux.js/    mux-mp4.min.js と LICENSE
  icons/
```

サービスのフォルダの中のファイルの分け方は、実装者が決めます。移植元の `content/` と `utils/` のフォルダ名は、比べやすいように残します。

### 共通の部品

| 部品 | 置き場所 | 要件 |
|---|---|---|
| 振り分け係。`chrome.runtime.onMessage` を登録する唯一の場所 | `base/` | BASE-001 |
| 元の拡張機能の検知（Service Worker）と、結果を最大5秒待つ読み取り（コンテンツスクリプト） | `base/` | COEX-001 |
| ルールセットの有効と無効を合わせる処理（`BD:background.js` の起動時と設定変更時の処理をここへ移す） | `base/` | BASE-006、SET-007 |
| 設定画面（BetterE-class の設定画面が元。BetterDuet の設定画面は写さず、DUET のカテゴリの参考にする） | `popup/` | UI-001、UI-002、SET-001 |
| mux.js | `vendor/` | BASE-007 |

設定の読み書きは共通化しません。DUET は `BD:core.js` の読み取り、e-class は `EC:utils/settings.js` を元にした係を、それぞれ使います（キーが別なので、BASE-002）。

`vendor/` を `eclass/` の下に置かないのは、BASE-007 が zip の中の `vendor/mux.js/LICENSE` というパスを求めるためです。

### `extension/` に写さないもの

- 移植元の `manifest.json`（3章の1つに置き換える）
- `BD:popup.*`（上のとおり参考にするだけ）
- `icons/` の2組のうち使わない側（2組は中身が違う。PQ-4）

### 配布用の zip（BASE-007 が段階 2 に任せた決定）

- スクリプトは `tools/build-zip.js` とします。Node.js の組み込みモジュールだけを使い、npm のパッケージは足しません
- `extension/` の中身を zip の最上位に置き、`_` で始まる名前（`_metadata/`）を除きます
- 出力は `release/deffica-<version>.zip` とします（`release/` は `.gitignore` にあります）
- テストは `tests/build-zip.test.js` に置きます。3a で作り、同じ単位で `vendor/mux.js/` を写します

3a では、`.prettierignore` に `extension/vendor/` を足します。足さないと、`mux-mp4.min.js` が CI の Prettier の確認で失敗します（v1.8.4 の写しで確かめました）。CI の `node --check` は、このファイルでも通ります。

## 3. 統合した `manifest.json`

### 共通のキー

| キー | 値 | 根拠 |
|---|---|---|
| `manifest_version` | 3 | 両方の移植元 |
| `name` | `Deffica` | UI-001 |
| `version`、`description`、`default_title`、`icons` | 仕様にない | PQ-4 |
| `minimum_chrome_version` | `"111"` | BASE-005、`BD:manifest.json` |
| `permissions` | `storage`、`declarativeNetRequest`、`downloads`、`clipboardWrite`、`management` | BASE-005。`tabs`（`EC:manifest.json`）は外し、`management` を足す |
| `host_permissions` | `*://eclass.doshisha.ac.jp/*`、`*://duet.doshisha.ac.jp/*` | BASE-005 |
| `action.default_popup` | `popup/popup.html` | UI-001 |
| `action.default_icon` | 16 と 32 | `EC:manifest.json` |
| `background.service_worker` | `background.js`（`importScripts` を使うので `type: "module"` は付けない） | BASE-001 |

| ルールセット | 元の ID | ファイル | `enabled` | 根拠 |
|---|---|---|---|---|
| `duet_guard` | `guard` | `duet/rules.json` | `true` | BASE-004、`BD:manifest.json:17` |
| `eclass_headers` | `ruleset_1` | `eclass/rules.json` | `true` | BASE-004、`EC:manifest.json` |

### `content_scripts`

`D` は `https://duet.doshisha.ac.jp`、`E` は `*://eclass.doshisha.ac.jp` です。js と css は読み込む順に並べます。DUET の行のパスは `duet/`、e-class の行のパスは `eclass/` を省いています（`base/`、`vendor/` で始まるものは `extension/` からのパスです）。「元」の番号は、移植元の `content_scripts` の何番目かです。「全」は `all_frames: true` です。`world` は D1 だけが `MAIN` で、ほかは指定しません。`bec-*.css` は `dfe-*.css` に名前を変えます。

| 行 | `matches` | `run_at` | 全 | js | css | 元 | 単位 |
|---|---|---|---|---|---|---|---|
| D1 | `D/gakusei/html/*`（`world: MAIN`） | `document_start` | | `content/early-hook.js` | | BD 1 | 4 |
| D2 | `D/gakusei/html/*` | `document_start` | | 検知の読み取り（`base/`）、`core.js`、`content/notice.js`、`content/nav.js`、`content/page.js`、`content/links.js` | `content/tokens.css`、`content/notice.css` | BD 2 | 4 |
| D3 | `D/deffica-landing*` | `document_start` | | 検知の読み取り、`core.js`、`content/notice.js`、`content/nav.js`、`content/landing.js` | D2 と同じ | BD 3 | 4 |
| E1 | `E/*` | `document_start` | 全 | 検知の読み取り、`utils/settings.js` | | EC 1 | 3b |
| E2 | `E/webclass/course.php/*` | `document_end` | | `utils/material-icons.js`、`utils/icons.js`、`utils/ui-state.js`、`utils/expand-transition.js`、`eclass-top-button.js`、`course-toc-sidebar.js`、`course-timeline-toggle.js` | `dfe-tokens.css`、`dfe-controls.css`、`course-sidebars.css` | EC 2 | 5a |
| E3 | `E/webclass/course.php/*/my-reports*` | `document_idle` | | `content.js` | | EC 3 | 5b |
| E4 | `E/webclass/messages.php/inbox*`、`E/webclass/messages.php/course/*/inbox*` | `document_idle` | | `utils/duet-guard.js`、`message-tools.js` | | EC 4 | 5b |
| E5 | `E/webclass/*` | `document_start` | 全 | `message-interceptor.js` | | EC 5 | 5b |
| E6 | `E/*` | `document_start` | | `deadline-highlight.js` | `dfe-tokens.css`、`deadline-highlight.css` | EC 6 | 5a |
| E7 | `E/*` | `document_start` | | `dark-mode.js` | | EC 7 | 5a |
| E8 | `E/*` | `document_end` | | `footer-branding.js` | | EC 8 | 5a |
| E9 | トップページ | `document_start` | | `utils/ui-state.js` | | EC 9 | 5a |
| E10 | トップページ | `document_idle` | | `schedule-customizer.js` | | EC 10 | 5a |
| E11 | トップページ | `document_idle` | | `utils/icons.js`、`utils/duet-guard.js`、`utils/deadline-api.js`、`deadline-list.js` | `dfe-tokens.css`、`side-widgets.css`、`deadline-list.css` | EC 11 | 5a（取得は 5c。`utils/deadline-api.js` は 5c で入れる：5a の計画の D1） |
| E12 | トップページ | `document_idle` | | `utils/icons.js`、`utils/expand-transition.js`、`collapsible-sections.js` | `dfe-tokens.css`、`dfe-controls.css`、`collapsible.css` | EC 12 | 5a |
| E13 | トップページ | `document_idle` | | `utils/icons.js`、`pinned-courses.js` | `dfe-tokens.css`、`side-widgets.css`、`pinned-courses.css` | EC 13 | 5a |
| E14 | `E/webclass/txtbk_show_chapter.php*` | `document_end` | 全 | `utils/icons.js`、`utils/controls.js`、`textbook-panel.js`、`vendor/mux.js/mux-mp4.min.js`、`utils/duet-guard.js`、`utils/hls-mp4.js`、`textbook-video-download.js`、`textbook-chapter-buttons.js` | `dfe-tokens.css`、`dfe-controls.css`、`textbook-panel.css` | EC 14 | 5c |
| E15 | `E/webclass/txtbk_show_chapter.php*`、`E/webclass/txtbk_show_text.php*` | `document_end` | 全 | `textbook-video-autoplay.js` | `dfe-tokens.css`、`dfe-controls.css` | EC 15 | 5b |
| E16 | `E/webclass/loadit.php?action=providePDF*` | `document_end` | 全 | `textbook-loadit-extractor.js` | | EC 16 | 5c |
| E17 | `E/webclass/loadit.php*` | `document_end` | 全 | `utils/icons.js`、`utils/controls.js`、`utils/duet-guard.js`、`attachment-opener.js` | `dfe-tokens.css`、`dfe-controls.css`、`file-actions.css` | EC 17 | 5b（保存は 5c） |
| E18 | `E/webclass/txtbk_show_text.php*` | `document_end` | 全 | E17 と同じ | E17 と同じ | EC 18 | 5b（保存は 5c） |
| E19 | `E/webclass/qstn_frame.php*`、`dqstn_answer.php*`、`dqstn_button.php*`、`dqstn_question.php*`（パスはどれも `E/webclass/` の下） | `document_end` | 全 | `utils/icons.js`、`utils/controls.js`、`utils/quiz-text.js`、`utils/duet-guard.js`、`attachment-opener.js`、`quiz-attachment-buttons.js`、`quiz-copy-button.js`、`quiz-export-controller.js`、`quiz-export-all.js` | `dfe-tokens.css`、`dfe-controls.css`、`file-actions.css`、`quiz.css` | EC 19 | 5b（添付の保存は 5c。`quiz-attachment-buttons.js` は 5c で入れる：5b の計画の Scope の「範囲の外」） |

トップページは `E/webclass/`、`E/webclass/?*`、`E/webclass/index.php*` の3つです。

- 単位の列は、その行を `manifest.json` に足す単位です。読み込むファイルがない行は先に書きません。3a の `manifest.json` には `content_scripts` の行がなく、`action.default_popup` は 3b で足します
- 5a と 5b で行を足すときは、5c のファイルと処理を入れません（7章）
- e-class のどのスクリプトも、検知の結果を待ってから動き出します（COEX-001、COEX-003）。読み取りの部品は E1 で先に読み込みます
- CSS は検知の前に注入されます。そのため、すべてのセレクターに `dfe-` か、`dfd-` または `deffica-landing` を含めます（COEX-002、COEX-003）
- `matches` は移植元のままで、変わるのは D3 の `/betterduet-landing*` から `/deffica-landing*` だけです
- E4 の `utils/duet-guard.js` は移植元の行にない部品で、「すべて既読にする」が送り先を確かめるために使います（ECORE-008、MSG-004。`docs/plan/2026-12-19-phase5b-plan.md`）
- E11、E14、E17〜E19 の `utils/duet-guard.js` も移植元の行にない部品で、締切の取得、動画の取得、直接の取得が送る前に URL を確かめるために使います（ECORE-008。`docs/plan/2026-12-20-phase5c-plan.md`）。この部品がないと何も取りに行かないので、取得するスクリプトより先に読み込みます

## 4. 名前の対応表

BetterDuet や BetterE-class が同じブラウザにあっても衝突しないように、Deffica が書く名前を変えます（BASE-001〜BASE-003、ECORE-005）。

### メッセージ

形は次のとおりです。

- `chrome.runtime` と `chrome.tabs` のメッセージは、`type` を `duet:`、`eclass:`、`base:` で始める。ほかの項目は移植元のままにする。各サービスは、受け付ける `type` の一覧と処理を振り分け係に登録する（BASE-001）
- e-class のフレーム間の `postMessage` は、`{ source: "__deffica_eclass", type: <名前>, ... }` にする。送り先のオリジンは移植元のままにする（ECORE-005）
- DUET のページ内の `postMessage` は、印を `__deffica_duet` にし、中の `type`（`submit:ack` など）は変えない

| 旧 | 新 | 出典 |
|---|---|---|
| `downloadDirect`、`downloadWithDialog` | `eclass:downloadDirect`、`eclass:downloadWithDialog` | `EC:background.js:250` |
| `previewFile` | `eclass:previewFile` | `EC:background.js:281` |
| `darkModeSettingChanged` | `eclass:darkModeSettingChanged` | `EC:popup.js:262`、`EC:dark-mode.js:1071` |
| `scheduleSettingsChanged` | `eclass:scheduleSettingsChanged` | `EC:popup.js:279`、`EC:schedule-customizer.js:65` |
| `page:loaded`、`page:entry`、`page:other`、`page:error`、`submit:request`、`open:request`、`revive:done`、`xhr:logout`、`state:get` | `duet:` を付ける（接頭辞のあとの名前は自由。同じ名前を勧める） | `BD:background.js:400-563` |

DUET の応答の `type`（`send`、`plan` など）は振り分け係を通らないので、変えません。`xhr:logout` は、`chrome.runtime` のメッセージ（`duet:` を付ける）と、早期フックからの `postMessage`（変えない）の両方にあります。まとめて置換しないでください。

| ページ内の旧い名前 | 新 | 出典 |
|---|---|---|
| イベント `betterduet:init` | `deffica:duet:init` | `BD:content/page.js:36`、`BD:content/early-hook.js:289` |
| イベント `betterduet:hook-ready` | `deffica:duet:hook-ready` | `BD:content/page.js:47`、`BD:content/early-hook.js:294` |
| 印 `__betterduet` | `__deffica_duet` | `BD:content/page.js:32`、`BD:content/early-hook.js:46` |
| 印 `source: "better-eclass"` | `source: "__deffica_eclass"` | `EC:quiz-export-all.js:225`、`EC:quiz-export-controller.js:688` |
| `betterEclass_pdfUrl` | `pdfUrl` | `EC:textbook-loadit-extractor.js:70` |
| `betterEclass_quizPdfUrl` | `quizPdfUrl` | `EC:attachment-opener.js:76` |
| `betterEclass_videoReady`、`videoEnded`、`videoPlay`、`videoMuteState`、`videoMuteSync` | `videoReady`、`videoEnded`、`videoPlay`、`videoMuteState`、`videoMuteSync` | `EC:textbook-video-autoplay.js:10-14` |

### 保存のキー

| 置き場所 | 旧 | 新 | 出典 |
|---|---|---|---|
| `storage.local` | `betterduet:settings` | `deffica:duet:settings` | `BD:core.js:101` |
| `storage.session` | `betterduet:state` | `deffica:duet:state` | `BD:background.js:9` |
| `storage.local` | `betterEclass_<項目>`（項目ごと） | `deffica:eclass:settings`（1つのオブジェクト） | `EC:utils/settings.js:40`、ECORE-001 |
| `storage.local` | `betterEclass_ui_<名前>`（`pinnedCourses`、`collapsedSections`、`courseTimelineCollapsed`） | `deffica:eclass:ui:<名前>` | `EC:utils/ui-state.js:5` |
| 設定画面の `localStorage` | `betterduet:popupCategory`、`betterEclass_popupCategory` | `deffica:base:popupCategory` | `BD:popup.js:8`、`EC:popup.js:49` |
| DUET のページの `sessionStorage` | `betterduet:tab`、`pendingBack`、`notice`、`revived`、`ssoTried` | `deffica:duet:<同じ名前>` | `BD:content/page.js:17-21`、`BD:content/nav.js:6` |
| `storage.local` | なし | `deffica:base:coex` | COEX-001 |

次は移しません。値の引き継ぎはしないためです（BASE-002）。

- 接頭辞のないキーと `storage.sync` からの移行（`EC:utils/settings.js:60-95`）
- ページの `localStorage` の `betterEclassPinnedCourses`（`EC:pinned-courses.js:3`）、`betterEclassCollapsedSections`（`EC:collapsible-sections.js:3`）と、その移行の処理（`EC:utils/ui-state.js:17`）

### ルールセットと DUET の URL

| 旧 | 新 | 出典 |
|---|---|---|
| ルールセット `guard` | `duet_guard` | `BD:manifest.json:17`、`BD:core.js:103` |
| ルールセット `ruleset_1` | `eclass_headers` | `EC:manifest.json` |
| `/betterduet-landing` | `/deffica-landing` | `BD:rules.json:7,30`、`BD:core.js:54` |
| `?betterduet=sso` | `?deffica=sso` | `BD:rules.json:20`、`BD:core.js:57` |

ルールの ID は変えません（BASE-004）。

### クラス名、ID、CSS 変数、属性

接頭辞の置き換えの規則です（BASE-003）。

| 旧 | 新 | 主な出典 |
|---|---|---|
| `bd-`、`--bd-`、`data-bd-` | `dfd-`、`--dfd-`、`data-dfd-` | `BD:content/tokens.css`、`notice.css`、`links.js:7` |
| `bec-`、`--bec-` | `dfe-`、`--dfe-` | `EC:*.css` |
| クラス `bec-notice`（動画の下の案内） | `dfe-video-notice`（`dfe-notice` は COEX-003 の帯の ID なので使わない） | `EC:textbook-video-autoplay.js:266`、`EC:bec-controls.css:241` |
| `betterEclass-<名前>`、`betterEclass<名前>`（ID とクラス） | `dfe-<名前>` | `EC:course-toc-sidebar.js`、`dark-mode.js` ほか |
| ID `betterduet-notice` | `dfd-notice` | `BD:content/notice.js:6` |
| ID `betterduet-landing` | `deffica-landing`（例外） | `BD:content/landing.js:39` |
| `data-kind`、`data-notice-id` | `data-dfd-kind`、`data-dfd-notice-id` | `BD:content/notice.js:63,65` |
| `data-icon`、`data-state`、`data-tone`、`data-indeterminate`、`data-role`、`data-due`、`data-course-url` | `data-dfe-*` | `EC:utils/controls.js`、`textbook-panel.js`、`deadline-list.js:122`、`pinned-courses.js:221` |
| `dataset.betterEclassAutoplayBound`、`MuteDecided`、`MutePending` | `data-dfe-*` | `EC:textbook-video-autoplay.js:70-361` |
| 接頭辞のないクラス（`toc-*`、`unread-dot`、`new-badge`、`active`、`active-section`、`expanded`、`collapsed`、`locked`、`flat-list`、`has-action`、`is-floating`、`is-collapsed`、`is-pinned`、`is-urgent` など Deffica が名付けたもの） | `dfe-` を付ける | `EC:course-toc-sidebar.js` ほか。仕様の course-page.md、course-top.md、deadlines.md |
| `is-hover`、`is-active`、`is-focus`（DUET の帯） | `dfd-` を付ける | `BD:content/notice.css` |
| `is-hover`、`is-active`、`is-focus`（e-class のボタン） | `dfe-` を付ける | `EC:bec-controls.css:47-123,275` |

仕様が新しい名前を例に挙げているもの（`dfe-dark`、`dfe-toc-sidebar`、`dfe-pin-button`、`dfe-deadline-list` など）は、仕様の名前を使います。設定画面（`popup/`）は BASE-003 の対象外です。

### 変えない名前

ページや DUET が持つ名前は変えません。まとめて置換しないでください。

- `data-page`（`#TOCLayout tr[data-page]`）、`bkkhaki`、`#TOCLayout`、`#json-data`
- `data-target="#labelModal"`（`EC:course-toc-sidebar.js:495`）
- BASE-003 の例外の `side-block-outer`、`side-block`、`side-block-title`、`side-block-content`、`page-header`、`btn`、`btn-default`、`btn-sm`
- DUET の `window.forceClose` と `/front/images/` の URL
- e-class の要素から読むだけの `data-assignment-id`（`EC:deadline-list.js:51`）、`data-class_order`（`EC:schedule-customizer.js:50`）、`data-page-num`、`data-question-number`（`EC:quiz-export-controller.js:182`）と、クラス `course-data-box-normal`（`EC:deadline-list.js:34`）

### 仕様が新しい名前を決めていないもの

どれも内部の名前か表示の文言です。右の列は提案で、実装者が決めてかまいません（文言は PQ-4）。

| 移植元の名前 | 出典 | 提案 |
|---|---|---|
| `globalThis.BetterDuetCore`、`BetterDuetNav`、`BetterDuetNotice` | `BD:core.js:447`、`content/nav.js:264`、`content/notice.js:113` | `DefficaDuet*` |
| `window.BetterEclassUtils` | `EC:utils/*.js` | `DefficaEclass` |
| `window.betterEclassDarkModeObserver` | `EC:dark-mode.js:1001` | 上の名前空間の下に置く |
| `__betterEclassQuizExportController`、`__betterEclassQuizExportUI` | `EC:quiz-export-all.js:8-9` | `__defficaQuizExportController` など（ECORE-005 は「BetterE-class を含まない名前」） |
| 接続の名前 `keepalive` | `BD:content/nav.js:61`、`BD:background.js:515` | `duet:keepalive` |
| `@keyframes bec-spin`、`bec-indeterminate` | `EC:bec-controls.css:253,259` | `dfe-` にする |
| コンソールの接頭辞 `[BetterDuet]`、`[BetterE-class]` | 各ファイル | `[Deffica]` |

教材の操作パネルとコピーの枠の `aria-label`、フッターのリンク、お知らせの差出人は、仕様が新しい文言を決めています（FILE-007、`QUIZ`、LOOK-005、`NOTICE`）。

対応表の漏れは、各単位の最後に、`extension/` を `bd-`、`bec-`、`betterEclass`、`BetterEclass`、`BetterE-class`、`betterduet`、`BetterDuet`、`better-eclass` で検索して確かめます。仕様が求める文言（COEX-005 の元の拡張機能の名前など）だけが残る状態にします。

## 5. 移植の方法

### コミットの順

単位ごとに、その単位が使うファイルだけを、次の順で入れます。

1. 逐語コピー。タグの中身（`git archive v0.4.0`、`git archive v1.8.4`）を、新しいパスに、改行を LF にするほかは変えずに入れる。コミットは移植元のリポジトリごとに1つ。テストも、6章の新しい名前でここに含める
2. 整形だけのコミット（BetterE-class のファイルだけ）。1で足したファイルのうち `.js`、`.json`、`.css`（`*.{js,json,css}`）だけに、このリポジトリの `.prettierrc`（`printWidth` 120）で `npx --yes prettier@3.3.3 --write` を実行した結果だけを入れる。HTML は整形しない。`extension/vendor/` は対象にしない
3. 名前の変更と、仕様に合わせる変更のコミット

これは、基本設計が段階 2 に残した「整形の設定の違いと比べやすさ」への答えです。比べ方は次のとおりです。

- 1は、タグの中身と `git diff --no-index` で比べる（差がないことを確かめる）
- 2は、親のコミットに同じコマンドを実行して、同じ内容になることを確かめる。レビューで中身を読まなくてよい
- 3は、2からの差分だけを読む

2026-12-11 に、移植元の写しで次を確かめました（Node.js 25.1.0）。

- BetterE-class は、幅 120 の確認で32ファイル（`vendor/` の1つを含む）が失敗する。整形すると、既存の126件のテストはすべて通る
- BetterDuet の `extension/` と `tests/` は、そのままで Prettier の確認を通り、123件のテストが通る。整形のコミットは要らない

### CI との関係

途中のコミットは CI を通りません。

| コミット | 失敗する確認 |
|---|---|
| 1 | テスト（パスと名前が合わない）。e-class は Prettier も失敗する |
| 2 | テスト |
| 3 の途中 | テストが失敗することがある |

[CI](../../.github/workflows/test.yml) は `main` への push と pull request で動き、pull request では先頭のコミットだけを判定します。そのため、次のようにします。

- 単位の一連のコミットがそろい、先頭が通ってから push する
- pull request は squash せず、これまでと同じマージコミットでマージする。逐語コピーと整形のコミットを `main` に残すためである
- 途中のコミットが失敗するので、`git bisect` を使うときは `--first-parent` を使う

### 実際の Chrome に読み込むコミット

- 読み込むのは、テストが通る単位の先頭だけにする。逐語コピー、整形、名前の変更の途中のコミットは読み込まない。元の拡張機能と同じ名前や URL が残っていて、実際の DUET と e-class に影響するためである
- D1〜D3 の行は、DUET の名前の変更と COEX-002 の停止の仕組みがそろったコミットで初めて `manifest.json` に足す

## 6. テストの移し方

CI は `node --test tests/*.test.js` を実行し、サブフォルダのテストは動きません。CI を変えずに、`tests/` の直下に置きます。DUET のテストは名前を変えません。受け入れ条件が `tests/core.test.js`、`tests/links.test.js`、`tests/manifest.test.js` を名指ししているためです（LINK-002、SET-005、CORE-008、CORE-009）。e-class のテストには `eclass-` を付けます。2つの移植元の `background.test.js` はこれで衝突しません。名前を変える e-class のテストは、`git log --follow` と下の表で移植元との対応を追います。

| 移植元のテスト | 移した先 | 主な要件 | 単位 |
|---|---|---|---|
| BD `core.test.js` | `tests/core.test.js` | CORE-001、004、006、008、GUARD-002〜004、TAB-002、003、005、BACK-001、002、NOTICE-001、LINK-001、002、SET-002、003 | 3a |
| BD `rules.test.js` | `tests/rules.test.js` | GUARD-001、004 | 3a |
| BD `manifest.test.js` | `tests/manifest.test.js`（両サービス分に書き換える） | CORE-008、009、SET-001、007、BASE-004、005 | 3a |
| BD `background.test.js` | `tests/background.test.js` | CORE-001、003〜005、008、TAB-001、002、005、GUARD-002〜004、SET-007 | 4 |
| BD `early-hook.test.js` | `tests/early-hook.test.js` | CORE-004〜006、TAB-001、002、BACK-001、002、004、SET-003、004 | 4 |
| BD `links.test.js` | `tests/links.test.js` | LINK-001、002、SET-005 | 4 |
| EC `settings.test.js` | `tests/eclass-settings.test.js` | ECORE-001 | 3b |
| EC `popup-settings.test.js` | `tests/eclass-popup-settings.test.js` | ECORE-002 | 3b |
| EC `dark-mode.test.js` | `tests/eclass-dark-mode.test.js` | LOOK-002、003 | 5a |
| EC `deadline-list.test.js` | `tests/eclass-deadline-list.test.js` | DUE-003、005（取得は見立て） | 5a |
| EC `pinned-courses.test.js` | `tests/eclass-pinned-courses.test.js` | TOP-004、005 | 5a |
| EC `ui-state.test.js` | `tests/eclass-ui-state.test.js` | TOP-005 | 5a |
| EC `debug-settings.test.js`（設定画面の部分） | `tests/eclass-popup-settings.test.js` | ECORE-003 | 3b |
| EC `debug-settings.test.js`（残り） | `tests/eclass-debug-settings.test.js` | ECORE-001、002 の `debugMode` | 5a〜5c |
| EC `message-interceptor.test.js` | `tests/eclass-message-interceptor.test.js` | MSG-002 | 5b |
| EC `quiz-text.test.js` | `tests/eclass-quiz-text.test.js` | QUIZ-001 | 5b |
| EC `quiz-export-all.test.js` | `tests/eclass-quiz-export-all.test.js` | QUIZ-002〜004 | 5b |
| EC `textbook-video-autoplay.test.js` | `tests/eclass-textbook-video-autoplay.test.js` | VIDEO-005〜007 | 5b |
| EC `background.test.js` | `tests/eclass-background.test.js` | FILE-010〜012、ECORE-006 | 5c |
| EC `deadline-api.test.js` | `tests/eclass-deadline-api.test.js` | DUE-004、006 | 5c |
| EC `hls-mp4.test.js`（`fixtures/hls/` も） | `tests/eclass-hls-mp4.test.js`、`tests/fixtures/hls/` | VIDEO-002〜004 | 5c |
| EC `textbook-download.test.js` | `tests/eclass-textbook-download.test.js` | FILE-007 | 5c |

移すときに、仕様に合わなくなる部分は書き換えます。

- `settings.test.js` と `ui-state.test.js` の移行のテストは、移行しないことのテストに置き換える（BASE-002、ECORE-001）
- `settings.test.js` と `quiz-export-all.test.js` の `manifest.json` を読むテストは、`tests/manifest.test.js` にまとめる（BASE-005）
- `debug-settings.test.js` は分けて移す
  - 設定画面のソースを調べる部分は、3b で設定画面のテストに置き換える（ECORE-003）
  - ダークモードの走査の部分は、5a で移す
  - `debugMode` の変更に反応するファイルの一覧は、ファイルが入る単位で足す。5a は `dark-mode.js` と `eclass-top-button.js`、5b は `attachment-opener.js`、5c は `quiz-attachment-buttons.js`、`textbook-chapter-buttons.js`、`textbook-loadit-extractor.js` である

### `tests/manifest.test.js` の確認を足す単位

| 単位 | 足す確認 |
|---|---|
| 3a | `manifest_version`、BASE-005 の権限、ホストの権限、最低バージョン（CORE-008、CORE-009 の分を含む。`clipboardWrite` を見る `quiz-export-all.test.js` の確認もここに入る）、`matches` のホスト、BASE-004 のルールセットとルールの ID、参照するファイルがあること、`duet_guard` と `core.GUARD_RULESET_ID` の一致（SET-007） |
| 3b | `action.default_popup` と設定画面のスイッチ（SET-001）、e-class の設定の係の行がほかの e-class の行より先にあること（ECORE-001。`settings.test.js` から） |
| 4 | `world: "MAIN"` の行（D1）の場所と時点、DUET の行の読み込む順（CORE-008） |

3a の `manifest.json` には `content_scripts` の行がないので、BASE-005 の「すべての `matches`」の確認は、対象がないまま通ります。行を足す単位で意味を持ちます。

### 既存のテストがない要件

上の移植元のテストが一度も触れない要件は56件です。表の「主な要件」にある要件でも、受け入れ条件のすべてを満たしているとは限らないので、各単位で受け入れ条件と突き合わせます。

テストの受け入れ条件があり、新しく書くもの（49件）:

- 土台: BASE-001、BASE-003〜BASE-007、UI-001〜UI-005、COEX-001〜COEX-005
- DUET: なし
- e-class: ECORE-003〜ECORE-005、ECORE-007、ECORE-008、LOOK-001、LOOK-004、LOOK-005、PAGE-001〜PAGE-005、TOP-001〜TOP-003、TOP-006、DUE-001、DUE-002、FILE-001〜FILE-006、FILE-008、FILE-009、FILE-013、MSG-001、MSG-003、MSG-004、VIDEO-001、VIDEO-008

手動確認だけのもの（7件）: BASE-002、CORE-002、CORE-007、NOTICE-002、BACK-003、TAB-004、SET-006

## 7. 取得の経路と 5c の範囲

2026-12-12 に、メンテナーが ECORE-009 を撤回しました（`Deprecated`）。e-class の `fetch` は BetterE-class と同じく、`redirect` を指定せずリダイレクトに従います。`redirect: "manual"` の確かめも、`loadit.php?action=redirect` のリンクを断る処理も作りません。リダイレクトの扱いを足す案は Issue #15 にあります。

移植元の取得の場所は次のとおりで、e-class の `fetch` はこれで全部です。

| 経路 | 移植元 |
|---|---|
| Service Worker の中間ページの取得（FILE-010） | `EC:background.js:173` |
| ファイルの直接の取得（FILE-005） | `EC:attachment-opener.js:420` |
| 動画の一覧と断片（VIDEO-002、VIDEO-008） | `EC:utils/hls-mp4.js:92,144` |
| 締切の取得（DUE-004） | `EC:utils/deadline-api.js:55` |

### 5a、5b と 5c の分け方

- 5a と 5b の先頭のコミットには、上の `fetch` を含めない。混ざっているファイルは分ける
  - `deadline-api.js`: 残り時間と日時の表示は 5a（`EC:deadline-list.js:123,137` が使う）、取得は 5c
    - 注記（2026-12-19）：`deadline-api.js` は 5c で入れる（5a の計画の D1）。5a の E11 の行は `utils/icons.js` と `deadline-list.js` だけで、表示の関数は呼ばれない
  - `attachment-opener.js`: 添付資料を新しいタブで開く部分（FILE-004、`:140-167`）は 5b、保存とプレビューは 5c
- 5a と 5b では、`eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile` を振り分け係に登録せず、送るボタンも置かない
- E14 と E16 の行と、E19 の `quiz-attachment-buttons.js` は足さない

ECORE-009 の撤回により、`redirect: "manual"` を確かめるテスト（`tests/eclass-redirect-gate.test.js`）と、ECORE-009 の状態で 5c を止める扱いは、この計画から外しました。

### 段階 5 の終了条件に入れられる要件

| 区分 | 要件 |
|---|---|
| 5c が終わるまで `Implemented` にできない | 5c の22件のすべて |
| その理由が直接の取得 | FILE-005、FILE-010、FILE-013、VIDEO-002、VIDEO-004、VIDEO-008、DUE-004（上の表の経路） |
| 3つの `type` の登録そのもの | ECORE-004 |
| 保存の係を通る | FILE-006〜FILE-009（files-and-attachments.md の FILE-010 の注記）、FILE-012、VIDEO-003 |
| 受け入れ条件の手動確認が、保存、表示、取得した締切を使う | ECORE-005、DUE-005、DUE-006、BASE-001（「ダウンロード」）、BASE-004（教材の「表示」） |
| コードが動かない部品の中にある | ECORE-006、FILE-011（テストは通せるが、動いていないので `Accepted` のまま残す） |
| 対象の経路の一部が動かない | ECORE-008（共通の部分は 5b で動くが、保存と取得の経路の確かめは 5c まで動かない） |
| 5c を待たずに終えられる | 5a、5b、5d の35件（DUE-003 は詳細のない一覧で確かめる） |

BASE-001 と BASE-004 は土台の要件ですが、保存の係を通じて 5c を待ちます。5c が終わらなければ、段階 5 は終了せず、段階 6 の配布に進めません。

## 8. 確認の道具

3a の最初に、BetterDuet v0.4.0 から次を写します。AGENTS.md は「必要になるまで写さない」としていて、Q-COEX-2 の観察で必要になります。

| 写すもの | 変えること |
|---|---|
| `docs/DEVELOPMENT.md` | 製品名とパス。e-class の確認の手順を足す |
| `tools/chrome-ext.ps1` | 例の製品名 |
| `experiments/probe/`（`experiments/README.md` も） | 名前。確認のときだけ有効にする。`extension/` の外なので zip に入らない |

- probe の権限は DUET と SSO だけです。e-class 用には増やしません（Q-ECORE-14 の観察は不要になりました）
- 同じ pull request で、AGENTS.md の「段階 1 が写すまで」という記述を直します。段階 1 は終わっていて、写していません
- Issue #7 の題は「段階 3 の前に」ですが、Q-COEX-2 には読み込める `extension/` が要るので、3a の中で行います

## 9. 未決事項とリスク

番号 `PQ` はこの計画の中だけの番号です。

| 番号 | 内容 | 推奨 |
|---|---|---|
| PQ-1 | 基本設計は、段階 3 の終了条件を「土台の要件が `Implemented`」とするが、BASE-001〜BASE-004、UI-003、COEX-002〜COEX-005 の受け入れ条件は移植後の機能を要る | 1章の割り当てを承認する。段階 3 の終了条件は、この計画が基本設計の段階の表に代わる。基本設計の表も直す |
| PQ-2 | （撤回）ECORE-009 が `Draft` のままだと、段階 5 が終わらない | 2026-12-12 に ECORE-009 が `Deprecated` になったため、ブロッカーではない。経緯は Issue #15 |
| PQ-3 | 3a から段階 4 のマージまで、`duet_guard` は有効だが着地ページのスクリプトがない。`protection` がオンで BetterDuet がなければ、DUET を開くと何もないページになる（BASE-004、BASE-006） | 確認が終わるたびに Deffica を無効にすることを決まりにする。無効にできないときに限り、BetterDuet を有効のままにする |
| PQ-4 | `version`、`description`、`default_title`、アイコンが仕様にない。移植元の2組のアイコンは違う | `version` は `0.1.0` で始めて段階 6 で `1.0.0`。`default_title` は「Deffica の設定」。`description` は README の最初の文を短くする。アイコンは段階 6 までに Deffica 用を作り、それまで BetterE-class のものを使う |

このほかのリスクです。

- 段階 4 の実機の確認は、DUET のセッションを切らすおそれがある。AGENTS.md の DUET の安全の決まりに従う
- README に Chrome 111 以降が必要なことを書く作業は、段階 4 の CORE-009 に含まれる
