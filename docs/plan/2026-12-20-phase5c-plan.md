# Phase 5c (e-class save, preview and deadline fetching) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** BetterE-class v1.8.4 の、ファイルと動画の保存、プレビュー、締切の取得を同じ動きで Deffica に移し、22件の要件を `Implemented` にします。

**Architecture:** 5a、5b と同じく、移植元のファイルを `extension/eclass/` に逐語コピーし、Prettier で整形してから、名前を変え、仕様が求める箇所だけを変えます。保存の係は `extension/eclass/background.js` に置き、ルートの `background.js` が読み込みます。e-class の URL へ送る4か所は、5b で作った `utils/duet-guard.js` で送る前に確かめます。`manifest.json` の行は最後に足します。

**Tech Stack:** Manifest V3、素の JavaScript、ビルドなし、npm の依存なし、Node.js 組み込みのテストランナー、`npx` 経由の Prettier 3.3.3、同梱の mux.js（`extension/vendor/mux.js/`、3a でコピー済み）。

**Spec:** `docs/spec/README.md`、`docs/spec/architecture.md`、`docs/spec/services/eclass/`（`architecture.md`、`features/files-and-attachments.md`、`textbook-video.md`、`deadlines.md`）、`docs/plan/implementation-plan.md`（単位 5c）。ブランチ：`phase5c/eclass-save`。

**Source:** BetterE-class のタグ `v1.8.4`（コミット `6cb0509`）。読むだけで、編集、コミット、チェックアウトはしません。`EC:<path>` はそのタグの中のファイル、`$EC` はローカルの写しを指します。`$EC` の実際のパスは、追跡するファイルに書きません。

5c が終わると、e-class の機能は、お知らせの帯（5d）を残して Deffica にそろいます。移行の案内は段階 5 の残りなので、それまで普段は BetterE-class を使い続けられます。BetterE-class が有効な間、Deffica の e-class の機能は何もしません（COEX-003）。

## 決めてほしいこと

次の6件です。D1 と D2 は実装を始める前に、D3〜D6 は実機の確認の前に答えが要ります。D3〜D6 の答えは、その行に書いた操作の承認を兼ねます（その場で聞き直しません）。

| # | 決めること | 選択肢（先頭が推奨） |
| --- | --- | --- |
| D1 | 仕様の受け入れ条件2つが、移植元の動きと合いません。(1) VIDEO-002「保存の途中にもう一度『保存』を押すと『別の動画を保存しています…』が出る」。処理中のボタンは押しても何も起きないので、押した同じ「保存」では文が出ません。「保存先」や、節を移って作り直された「保存」では出ます。(2) VIDEO-003「映像の PES を数個取り除くと『映像に途切れ』で失敗する」。PES を丸ごと取り除くと、元の映像の間隔も一緒に広がるので、移植元はそのまま保存します（同梱のテスト用の断片で確かめました）。3個以上の PES の見出しを残して映像の中身だけを壊すと、この文で失敗します | A（推奨）：受け入れ条件の方を直す。(1) は「『保存先』を押すと出る」、(2) は「3個以上の PES の見出しを残して中身を壊すと失敗する」。B：コードを変えて受け入れ条件に合わせる。移植元と動きが変わる |
| D2 | 動画の配信の一覧が親の一覧（画質ごとの一覧を並べたもの）のとき、移植元は同じ URL を2回取りに行きます。textbook-video.md の「確かめていないこと」が、Deffica で回数をどうするかを残しています | A（推奨）：移植元のとおり2回。B：1回にする。e-class へのリクエストが1つ減るが、移植元と動きが変わる |
| D3 | 教材のファイルと動画の保存を実機で確かめるか。教材を開くこと、再生、節の移動は、学習の記録に残ることがあります。保存の確認では、教材のファイルと動画がこの PC のダウンロードに保存されます | A（推奨）：次の教材をあなたが選ぶ（1つで複数を兼ねてよい）。PDF の節がある教材、目次の行に添付がある教材、内容の画面に添付がある教材、動画の節が2つ以上ある視聴し終えた教材。確認は私が行い、保存されたファイルは残して場所を伝える。内容の画面の添付が見つかれば、5b の残りの FILE-004 も同じ回に確かめる。B：確かめず、「未確認」と書く |
| D4 | 「保存先」の確認（FILE-010、VIDEO-002）は、Windows の保存の画面が出ます。私はキー入力を送らず画面も撮らないので、この画面を操作できません。保存した MP4 が最後まで再生されること（VIDEO-002、VIDEO-004）も、私には確かめられません | A（推奨）：保存の画面はあなたが操作する。動画の「保存先」は利用者の操作でないと画面が開かないので、そのボタンもあなたが押す。MP4 はあなたが再生して、映像と音声が最後まで出るかを教える。B：この部分は「未確認」と書く |
| D5 | 小テストの添付の保存（FILE-006、FILE-009）を実機で確かめるか。開くと受験が始まる小テストがあります | A（推奨）：成績にも受験回数にも影響せず、問題に PDF があり、解答の画面に添付がある小テストか課題を、あなたが1つ選ぶ。解答は入力も送信もしない。そういうものがなければ B になる。B：確かめず、「未確認」と書く |
| D6 | BASE-004 の実機の確認は、DUET の遮断ルール `duet_guard` をいったん無効にします。無効の間は DUET を守るルールがありません | A（推奨）：DUET のタブをすべて閉じ、あなたが Service Worker の DevTools で無効にする（貼るコードは私が出す）。私が教材の「表示」を確かめ、終わったらすぐ、無効にする前に `getEnabledRulesets` で記録した状態へ戻して、結果が同じことを確かめる。B：行わず、「未確認」と書く |

決定（2026-12-20、メンテナー）：D1、D2 は A。あわせて、この計画を承認した。D3〜D6 は実機の確認の前に決める。

決定（2026-12-20、メンテナー）：D3〜D6 は A。使う教材と、小テストか課題は、確認のときにメンテナーが選ぶ。

決定（2026-12-22、メンテナー）：使う教材はエージェントが選ぶ。R8 の小テストか課題は、ゼミの演習の関連科目から選ぶ。成績と受験回数に影響しないという D5 の条件は変えない。

この計画の承認は、次の2つの承認も兼ねます。

- このブランチの先頭（テストがすべて通る状態）の Deffica を Univ の Chrome に読み込み、e-class を開いて確かめること
- 確認の間は BetterE-class と BetterDuet を無効にし、終わったら3つの拡張機能と設定を確認の前の状態に戻すこと

D3〜D6 の行に書いていない、e-class の状態を変える操作はしません。実装は、5a、5b と同じくサブエージェントで進めます。

## こちらで決めたこと

選択の余地が小さいので、次のとおりにします。違うほうがよければ指摘してください。

- 新しい Chrome の権限とホストの権限は足しません。保存とプレビューに要る `downloads` とホストの権限は `manifest.json` にすでにあり、プレビューのタブは `tabs` 権限なしで開けます（BASE-005 の確認方法）
- `utils/duet-guard.js` を、implementation-plan 3章の表より多く E11、E14、E17、E18、E19 の行で読み込みます。直接の取得、動画の取得、締切の取得が使うためです
- FILE-005 の4行目（フレームの PDF のボタン）は、移植元では `enableDirectDownload` を見ません。仕様は「オンのときだけ足す」なので、条件を足します。フレームセットの中には足さないので、実際のページでは出ないと考えられる部分です
- 締切の取得の実機の確認は、締切が7日以内の課題がある日にしかできません。なければ「未確認」と書きます
- `attachment-opener.js` は、移植元の全体を写し直してから、5b の変更をもう一度適用します。移植元との差分で確認できるようにするためです

## Scope

22件の要件です。2026-12-20 に仕様を読み、22件すべてが `Accepted` で、implementation-plan の1章の 5c の行と数も名前も合うことを確かめました。`Draft` の要件はありません。

| Requirements | Verification | Status after this unit |
| --- | --- | --- |
| ECORE-004、ECORE-006、ECORE-008、FILE-011、VIDEO-003、VIDEO-008 | テスト | `Implemented` |
| ECORE-005、FILE-005〜FILE-010、FILE-012、FILE-013、VIDEO-002、VIDEO-004、DUE-004〜DUE-006、BASE-001、BASE-004 | テストと実機 | `Implemented`（実機で確かめなかった条件は「未確認」と書く） |
| BASE-003、COEX-003 | 5c の部分のテストと実機で確かめ直す | 変えない（最終の判定は 5d） |

範囲の外:

- 移した機能の改善と修正。Issue に書くだけにします
- お知らせの帯 ECORE-007（5d）
- 5b の残り（MSG-003 の押下、QUIZ-001〜QUIZ-004、Q-QUIZ-4）は [Issue #30](https://github.com/kmch4n/Deffica/issues/30) のままにします。FILE-004 だけは、D3 の教材で添付が見つかれば確かめます

## Global Constraints

どのタスクにも当てはまります。[5b の計画](2026-12-19-phase5b-plan.md)の Global Constraints のうち、「部品の形」と「リポジトリ」はそのまま守ります。

**検知を待つ**（COEX-001、COEX-003）：

- 新しい機能のスクリプト4個（`textbook-chapter-buttons.js`、`textbook-loadit-extractor.js`、`textbook-video-download.js`、`quiz-attachment-buttons.js`）と `attachment-opener.js` は、`const coex = await DefficaCoexReader.readCoex();` を待ち、`coex.betterEclass === "enabled"` なら何もしません
- 部品（`textbook-panel.js`、`utils/hls-mp4.js`、`utils/deadline-api.js`、mux.js）は関数を定義するだけで、判定は要りません
- Service Worker の保存の係は判定しません。止まっている側のコンテンツスクリプトは送らず、止める前に読み込まれたページは読み込んだときの動きを続けるためです

**通信と権限：**

- `fetch` を呼んでよいのは、`background.js`（中間ページ）、`attachment-opener.js`（直接の取得）、`utils/hls-mp4.js`（動画）、`utils/deadline-api.js`（締切）の4つだけです。どれも送る前に `DefficaEclass.duetGuard.refusalReason(url)` を呼びます（ECORE-008）
- `redirect` の指定は付けません。`fetch` の資格情報の指定は移植元のままにします
- 取得は、利用者がボタンを押したときと、トップページの読み込みの締切の取得だけです（e-class の P-1）
- 新しい権限、ホストの権限、外への送信を足しません

**名前**（implementation-plan 4章。5b の表に次を足す）：

| 旧 | 新 |
| --- | --- |
| メッセージの `type`：`downloadDirect`、`downloadWithDialog`、`previewFile` | `eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile`（文字列をそのまま書く） |
| `postMessage` の `betterEclass_pdfUrl`、`betterEclass_quizPdfUrl` | 本体を `{ source: "__deffica_eclass", type: "pdfUrl" \| "quizPdfUrl", ... }` にする。送り先のオリジンは `"*"` のまま（Q-ECORE-11） |
| ID `betterEclass-textbook-panel`、`betterEclass-video-merge-download` | `dfe-textbook-panel`、`dfe-video-merge-download` |
| クラス `betterEclass-download-btns`、`-attachment-btns`、`-frame-download`、`-quiz-download-btns` | `dfe-download-btns`、`dfe-attachment-btns`、`dfe-frame-download`、`dfe-quiz-download-btns` |
| `bec-panel*`、`bec-row-actions`、`bec-quiz-attachment`、`bec-file-actions*` | `dfe-` |
| 属性 `data-role`、`data-indeterminate`、`data-tone`。JavaScript の `dataset.role` など | `data-dfe-*`、`dataset.dfeRole` など。`querySelector` の `[data-role="…"]` も直す |
| `aria-label`「BetterE-class: 教材の操作」 | 「Deffica: 教材の操作」（FILE-007） |
| `window.BetterEclassUtils.<x>`、`[BetterE-class]` | `DefficaEclass.<x>`、`[Deffica]` |

e-class の名前（`TOCLayout`、`bkkhaki`、`data-page`、`json-data`、`WsTitle`、`filedownload`、`loadit.php`、`file_down.php`、`table[align="CENTER"]`）と、フレームの名前（`question`、`answer`、`button`、`webclass_chapter`）は変えません。

**移植元との違い**は次のとおりです。これ以外の動きは変えません。どれもコメントに要件の ID を書きます。

- 検知の結果を待つ（COEX-003）
- e-class の URL へ送る前に確かめる（ECORE-008。保存の係はメッセージの `url` と中間ページから選んだ URL、直接の取得、動画の一覧と断片、締切の取得）
- `pdfUrl` と `quizPdfUrl` に `source` の印を足し、受けるときに確かめる（ECORE-005）
- 目次の行のボタンに、処理中と失敗の表示を足す（FILE-008、Q-FILE-4 の B）
- フレームの PDF のボタンを `enableDirectDownload` に従わせる（FILE-005）
- 締切課題リストを置ける場所がないページでは、締切を取りに行かない（DUE-004「一覧を置いた直後に」）。移植元は置けなくても取りに行く（計画の承認のあとに足し、2026-12-22 にメンテナーが承認）
- メッセージの名前に `eclass:` を付け、振り分け係から受ける（BASE-001、ECORE-004）
- 保存の係は、直接の `.m3u8` を断る応答でも `true` を返す。移植元は `false` を返すが、応答の中身は同じである（ECORE-004「3つとも非同期で応答する」）

## Review Focus

1. 小テストの問題のフレームがリンクを隠して `quizPdfUrl` を送るのに、左の列のリスナーがまだなくてボタンも出ない。2つのフレームが同じだけ判定を待っても、リスナーが、問題のフレームの 100 ms 後の送信より先に登録されること（Task 6）
2. Service Worker はほかの部品と1つのグローバルスコープを共有するので、`const` の名前がぶつかると起動しない。ルートの `background.js` を、読み込むファイルごと1つの文脈で読み込んで通ること（Task 5）
3. `data-role` の名前を一部だけ変え、パネルが隠れたまま出ない。節の資料、進み具合、知らせのどれが出てもパネルが見えること（Task 7）
4. 保存の途中に節を移ると「保存」が作り直され、処理中でないボタンから2つ目の保存が始まる。文が出て、`fetch` が増えないこと（Task 9）
5. 「保存先」を押してから `showSaveFilePicker` までに非同期の処理を挟むと、実際のブラウザでは画面が出なくなる。クリックの呼び出しから戻った時点で呼ばれていること（Task 9）

## File Structure

| File | From | Responsibility |
| --- | --- | --- |
| `extension/eclass/background.js` | `EC:extension/background.js` | 保存の係（FILE-010、FILE-011、ECORE-004、ECORE-006） |
| `extension/eclass/attachment-opener.js` | `EC:extension/attachment-opener.js` | FILE-004〜FILE-006 |
| `extension/eclass/textbook-panel.js`、`textbook-chapter-buttons.js`、`textbook-loadit-extractor.js`、`textbook-panel.css` | `EC:extension/` | FILE-007、FILE-008 |
| `extension/eclass/quiz-attachment-buttons.js` | `EC:extension/` | FILE-009 |
| `extension/eclass/textbook-video-download.js`、`utils/hls-mp4.js` | `EC:extension/` | VIDEO-002〜VIDEO-004、VIDEO-008 |
| `extension/eclass/utils/deadline-api.js` | `EC:extension/utils/` | DUE-004、DUE-006 |
| `tests/eclass-{background,deadline-api,textbook-download,hls-mp4}.test.js`、`tests/fixtures/hls/` | `EC:tests/` | 移したテスト |
| `tests/eclass-{attachments,textbook-panel,quiz-attachments,video-download,deadline-fetch}.test.js` | 新規 | 新しく書くテスト |
| `extension/background.js`、`extension/manifest.json`、`tests/eclass-dom.js`、`tests/manifest.test.js`、`tests/eclass-coex.test.js`、`tests/eclass-debug-settings.test.js`、`tests/eclass-files.test.js` | 既存 | 拡張 |

## Commit order and red commits

Task 1 の逐語コピーから Task 3 の終わりまで、`node --test tests/*.test.js` は失敗することがあります（移したテストが移植元のパスと名前を指し、コピーした CSS に `dfe-` がなく、写し直した `attachment-opener.js` が使う DOM の機能が見立てのページにまだないため）。Prettier の確認は、逐語コピーのコミットで失敗することがあります。ほかのコミットでは失敗しません。push と実際の Chrome への読み込みは、通る先頭だけです。

---

### Task 1: Copy BetterE-class verbatim, then format

**Files:**
- Copy: `background.js`、`attachment-opener.js`（5b の版に上書き）、`textbook-panel.js`、`textbook-chapter-buttons.js`、`textbook-loadit-extractor.js`、`textbook-video-download.js`、`quiz-attachment-buttons.js`、`utils/hls-mp4.js`、`utils/deadline-api.js`、`textbook-panel.css`、テスト4個と `tests/fixtures/hls/`

- [ ] **Step 1: 逐語コピー。** `git -C "$EC" -c core.autocrlf=false -c core.eol=lf archive v1.8.4 <paths>` で一時ディレクトリに取り出してコピーし、全ファイルで `git diff --no-index --exit-code <取り出したもの> <新しいパス>` が 0 で終わることを確かめる。コミットしたあと、`git ls-files --eol tests/fixtures/hls` で `.ts` がすべて `i/-text`（バイナリ扱い）であることを確かめる。違えば `.gitattributes` に `tests/fixtures/hls/** binary` を足す。件名：`Copy the BetterE-class save and deadline features verbatim`
- [ ] **Step 2: 整形。** 足した `.js` と `.css` に `npx --yes prettier@3.3.3 --write` を実行し、その結果だけをコミットする。件名：`Format the copied e-class files`

### Task 2: Rename the copied files

**Files:**
- Modify: Task 1 のファイル、`tests/manifest.test.js`

- [ ] **Step 1: 名前の変更。** Global Constraints の「名前」のとおりに変える。移したテストは新しいパスと名前を指すようにする。
- [ ] **Step 2: 5b の変更を適用し直す。** `attachment-opener.js` に、5b の版の検知の判定と名前を適用する。`git diff <5b の版のコミット> -- extension/eclass/attachment-opener.js` が、行の追加と 5c で変える行だけであることを確かめる
- [ ] **Step 3: グローバルの名前。** `eclass/background.js` を即時関数で包み、先頭の `importScripts` を消す（読み込みは Task 5 でルートの `background.js` が行う）。テストが中の関数を呼ぶときは、5b の QUIZ-004 と同じく、読み込むときに取り出しの1行を差し込む
- [ ] **Step 4:** `DUE-003: no e-class script calls fetch in this unit` を、`DUE-003, ECORE-008: fetch is called only by the four ECORE-008 sites`（`fetch(` か `XMLHttpRequest` を含む e-class のファイルが、Global Constraints の4つだけ）に置き換える
- [ ] **Step 5:** 移したテストの名前の頭に要件の ID を付ける（`FILE-010:`、`FILE-011:`、`ECORE-006:`、`DUE-004:`、`DUE-006:`、`FILE-007:`、`VIDEO-002:`〜`VIDEO-004:`）。`grep -nE "bec-|betterEclass[_-]|BetterEclassUtils|\[BetterE-class\]|better-eclass"` が `extension/eclass/` で何も出ないことを確かめる（`coex.betterEclass` とコメントの「BetterE-class」は残る）。件名：`Rename the e-class save and deadline features`

### Task 3: Extend the fake DOM

**Files:**
- Modify: `tests/eclass-dom.js`

- [ ] **Step 1:** 次を足す。`window.fetch`（呼び出しを `url` と `options` で記録し、応答をテストが決める。`text`、`json`、`arrayBuffer`、`blob`）、`AbortController`、`chrome.runtime.sendMessage` の記録と応答と `lastError`、`showSaveFilePicker`（記録し、失敗させられる）、`location` の `href` と `origin`、`frameset` と `frame` 要素の解析と `tagName`、テキストノードの `nodeType`、`previousSibling`、`nextSibling`、`textContent` の代入、`style.position`、セレクター `td:nth-child(3)`、`[src*=…]`、`tree.load` で `vendor/mux.js/mux-mp4.min.js` も読み込めること
- [ ] **Step 2:** 5b の `FILE-004: a quiz PDF link stays visible and nothing is posted` は、5c で動きが変わる。`enableDirectDownload` をオフにする形に直し、名前を `FILE-006: with the switch off the quiz PDF link stays visible and nothing is posted` にする
- [ ] **Step 3:** すべてのテストが通ることを確かめる。見立てのページそのもののテストは足さない。件名：`Extend the fake DOM for the save features`

### Task 4: The coexistence gate (COEX-003)

**Files:**
- Modify: Global Constraints の「検知を待つ」の4個、移したテスト、`tests/eclass-coex.test.js`、`tests/eclass-debug-settings.test.js`

- [ ] **Step 1: テスト。** `COEX-003: with BetterE-class enabled no 5c script touches the page, storage or listeners`（4個と `attachment-opener.js` の保存の部分）。`debugMode` の知らせを受けるファイルの一覧に `quiz-attachment-buttons.js`、`textbook-chapter-buttons.js`、`textbook-loadit-extractor.js` を足す
- [ ] **Step 2:** 判定を足す。`textbook-video-download.js` は本体全体を判定のあとに置く。移した `textbook-download` のテストは、判定が終わるのを待ってから内部の関数を使う
- [ ] **Step 3:** 件名：`Wait for the coexistence result in the unit 5c features`

### Task 5: The save worker (FILE-010〜FILE-012, ECORE-004, ECORE-006, ECORE-008, BASE-001, BASE-004)

**Files:**
- Modify: `extension/eclass/background.js`、`extension/background.js`
- Test: `tests/eclass-background.test.js`、`tests/service-worker.test.js`

**Interfaces:**
- ルートの `background.js` の `importScripts` に `eclass/utils/settings.js`、`eclass/utils/duet-guard.js`、`eclass/background.js` を足す（`base/router.js` のあと）
- `DefficaRouter.register("eclass", ["eclass:downloadDirect", "eclass:downloadWithDialog", "eclass:previewFile"], handler)`。`handler(message, sender, sendResponse)` は非同期の応答で `true` を返す

- [ ] **Step 1: テスト。** FILE-010、FILE-011、ECORE-006、ECORE-008 の受け入れ条件を、移したテストに足りないものだけ足す。
  - `FILE-010: a direct file is saved without a fetch, with saveAs for downloadWithDialog`
  - `FILE-010: an intermediate page is fetched once with credentials and the found file is saved`
  - `FILE-010: HTTP 500 and a page without a link return their messages`
  - `FILE-010: rejectStreamManifest returns streamOnly for an m3u8`
  - `FILE-010: the preview tab opens next to the sender with _preview=1`
  - `FILE-011: each priority step picks its candidate`（仕様の7つの HTML）
  - `ECORE-008: a DUET url or a DUET link on the page reaches no fetch, download or tab`（大文字、ポート、末尾の `.`、相対の URL を含む）
  - `ECORE-006: the file name examples`
  - `FILE-011: a DUET candidate is refused without picking the e-class link after it`
  - `FILE-010: a refused download and a failed fetch return their error`
  - `FILE-010: the debug log of a failure has no HTML`
  - `FILE-012: rules 1 and 2 are the only e-class rules and rule 2 matches _preview=1`
  - `BASE-001: eclass types reach only the e-class handler, and no other service worker or popup file adds an onMessage listener`
  - `ECORE-004: every sendMessage type in eclass/ and popup/ is one of the five eclass types`
  - `ECORE-004: the dark mode script ignores the unprefixed type`

  BASE-004 のテストは、`tests/manifest.test.js` と `tests/rulesets.test.js` の今のテストを使う。`tests/service-worker.test.js` には、読み込んだあと `eclass:previewFile` が保存の係に届くことを足す
- [ ] **Step 2: 実装。** FILE-010 の手順1と手順2の最後で `refusalReason` を呼ぶ。`needsHtmlExtraction` の判定より先にメッセージの `url` を確かめる。移植元の `chrome.runtime.onMessage.addListener` は消して振り分け係に登録し、移したテストもそれに合わせる。移植元は直接の `.m3u8` を断るとき同期で応答して `false` を返すが、ECORE-004 が「非同期で応答する」と定めるので `true` を返し、移したテストの比較を直す（応答の中身は同じ）
- [ ] **Step 3:** 件名：`Port the e-class save worker`

### Task 6: Attachment save buttons (FILE-005, FILE-006, FILE-013)

**Files:**
- Modify: `extension/eclass/attachment-opener.js`
- Test: `tests/eclass-attachments.test.js`

**Interfaces:**
- Consumes: `DefficaEclass.duetGuard.refusalReason(url, base)`、`DefficaEclass.controls`

- [ ] **Step 1: テスト。**
  - `FILE-005: each link type gets one group in its place, also when the script runs twice`
  - `FILE-005: no group on a frameset frame or a txt loadit link, and SAMPLE.PDF gets one`
  - `FILE-005: a pdf attachment with target=_blank gets two groups only with the tab switch on`
  - `FILE-005: with the switch off no group is added`
  - `FILE-005: a pdf frame outside a frameset gets floating buttons without preview, and none with the switch off`
  - `FILE-005: an intermediate link is sent to the worker and nothing is fetched`
  - `FILE-005: a direct link is fetched with credentials and clicked with its file name, a 404 shows on the button`
  - `FILE-005: an error from the worker shows on the button`
  - `ECORE-008: a direct DUET link reaches neither fetch nor the worker`（`http://[x.pdf` のような読めない URL は「URL を読み取れなかったため…」）
  - `FILE-006: the question frame hides its link and the button frame gets one labelled group`
  - `FILE-006: several pdf links give one group, and the text around each link is blanked`
  - `FILE-006: a marked message from another origin, or an unmarked one, adds nothing`
  - `FILE-006: the listener is there before the question frame posts`（Review Focus 1）
  - `FILE-013: fetch appears once in the content scripts of this document, after the DUET check`
- [ ] **Step 2: 実装。** `downloadFile` は、中間ページの分岐のあと `fetch` の前に確かめる。`resolveAbsoluteUrl` が例外になる URL は「URL を読み取れなかったため…」にする。`handleButtonFrameMessage` は `data.source` を確かめる。フレームの PDF に `enableDirectDownload` の条件を足す
- [ ] **Step 3:** 件名：`Port the e-class attachment save buttons`

### Task 7: Textbook panel and table of contents (FILE-007, FILE-008, ECORE-005)

**Files:**
- Modify: `textbook-chapter-buttons.js`、`textbook-loadit-extractor.js`
- Test: `tests/eclass-textbook-panel.test.js`

- [ ] **Step 1: テスト。** files-and-attachments.md の受け入れ条件のフレームの木で書く。
  - `FILE-007: one panel before the table with three buttons`
  - `FILE-007: moving to a section without a file hides the upper part after 100 ms`
  - `FILE-007: save sends the built url and name with rejectStreamManifest`
  - `FILE-007: a docx attachment is saved and preview is disabled without a message`
  - `FILE-007: an error response shows as an alert in the panel`
  - `FILE-007: save-as sends downloadWithDialog and its error starts with 保存エラー`
  - `FILE-007: preview sends previewFile and its error starts with プレビューエラー`
  - `FILE-007: a streamOnly answer shows the streaming message`
  - `FILE-007: without page data or a file url the panel says so`
  - `FILE-007: moving to another section drops the received pdf url`
  - `FILE-007: with both switches off there is no panel`
  - `FILE-007: the providePDF page posts its link once to the chapter frame, and nothing without that frame`
  - `ECORE-005: a marked pdfUrl from the e-class origin is used, other origins and the BetterE-class form are not`
  - `FILE-008: a row gets one group of icon buttons and its link opens in a new tab`
  - `FILE-008: download sends the absolute url, shows busy, then the error on the button`
  - `FILE-008: with the switch off no button and onclick stays`
  - Review Focus 3 は `FILE-007: the panel shows for actions, progress and messages`
- [ ] **Step 2: 実装。** `postMessage` のリスナーは、判定のあとで同期的に足す。目次の行のボタンは、FILE-005 と同じ処理中、成功、失敗の表示にする（失敗は `title` を「できませんでした: <理由>」）
- [ ] **Step 3:** 件名：`Port the e-class textbook panel and table buttons`

### Task 8: Quiz attachment buttons (FILE-009)

**Files:**
- Test: `tests/eclass-quiz-attachments.test.js`

- [ ] **Step 1: テスト。**
  - `FILE-009: two buttons follow the answer frame link, once`
  - `FILE-009: none without a button frame or in the question frame, and with the switch off they still appear`
  - `FILE-009: an error response shows in the button title`
  - `FILE-009: a link added after 1 s gets buttons, after 11 s it does not`
- [ ] **Step 2:** 件名：`Test the e-class quiz attachment buttons`

### Task 9: Video saving (VIDEO-002〜VIDEO-004, VIDEO-008)

**Files:**
- Modify: `utils/hls-mp4.js`、`docs/spec/services/eclass/features/textbook-video.md`
- Test: `tests/eclass-hls-mp4.test.js`、`tests/eclass-video-download.test.js`

**Interfaces:**
- Consumes: `DefficaEclass.duetGuard.refusalReason`
- `hls-mp4.js` の中の関数（外に出さない）：URL の一覧を受け、1つでも理由があれば `throw new Error(理由)`

- [ ] **Step 0: 仕様（D1、D2）。** D1 が A なら VIDEO-002 と VIDEO-003 の受け入れ条件を直し、D2 の答えを「確かめていないこと」に反映する。`node tools/spec-lint.js docs/spec` を通す。件名：`Align video acceptance criteria with the ported behaviour`
- [ ] **Step 1: テスト（VIDEO-008）。**
  - `VIDEO-008: a DUET playlist url is never fetched`
  - `VIDEO-008: a DUET segment stops the save before any segment is fetched`
  - `VIDEO-008: a DUET variant stops both variants`
  - `VIDEO-008: a DUET playlist of the second section means no fetch at all`
  - `VIDEO-008: an unreadable line in a playlist is refused`
  - `VIDEO-008: an all e-class stream is saved`
- [ ] **Step 2: 実装（VIDEO-008）。** 確かめる場所は2つ。`downloadAsMp4` の先頭で全部の `manifestUrls`（`window.location.href` を基準に解決）、`loadPlaylist` の `parsePlaylist` の直後で一覧から解決した URL すべて（形式の検査より前）。`parsePlaylist` は、解決できない行をそのままの文字で返し、確かめで「読み取れなかった」になるようにする。移したテストの文脈に `duet-guard.js` を足す
- [ ] **Step 3: テスト（VIDEO-003）。** 移したテストが押さえていない条件を足す。
  - `VIDEO-003: each playlist check fails with its message and fetches no segment`
  - `VIDEO-003: HEVC, MP3, AC-3 in a private stream and an unknown type are refused; ID3, SCTE-35 and an undescribed private stream are not`（PMT を書き換えた断片）
  - `VIDEO-003: damaged video frames are reported as a gap`
  - `VIDEO-003: audio shorter than video is reported`（`#EXTINF` が整数の一覧で）
  - `VIDEO-003: the movie duration is the later end`
- [ ] **Step 4: テスト（VIDEO-002、VIDEO-004）。** textbook-video.md の受け入れ条件の章のフレームで書く。VIDEO-004 の不一致の条件は 1920×1080・48kHz・ステレオと 1920×1200・32kHz・モノラルの断片が要り、移したテストの断片（160×90 など）では作れないので、`ffmpeg` で黒い画面と無音の短い断片を `tests/fixtures/hls/h`、`i` に作る（作ったコマンドはテストのコメントに書く）。
  - `VIDEO-002: save clicks a link named after the section and reports it`
  - `VIDEO-002: the highest bandwidth variant is used, fetched as D2 says`
  - `VIDEO-002: a segment is retried twice, then fails with HTTP 500; an HTML body fails`
  - `VIDEO-002: save-as opens the picker before any fetch, and cancel fetches nothing`（Review Focus 5）
  - `VIDEO-002: a second save during a save is refused without a fetch`（D1 が A なら「保存先」と、節を移ったあとの「保存」。Review Focus 4）
  - `VIDEO-002: the next save clears the old error, a cancelled picker keeps it`
  - `VIDEO-002: file name examples`
  - `VIDEO-004: the merge button appears with two video sections, ignores enableDirectDownload and follows its switch live`
  - `VIDEO-004: two matching sections make one MP4 named after the material`
  - `VIDEO-004: different size and audio stop with the mismatch message`
- [ ] **Step 5:** 件名：`Port the e-class video saving with the DUET check`

### Task 10: Deadline fetching (DUE-004〜DUE-006)

**Files:**
- Modify: `extension/eclass/utils/deadline-api.js`
- Test: `tests/eclass-deadline-api.test.js`、`tests/eclass-deadline-fetch.test.js`

**Interfaces:**
- Produces: `DefficaEclass.deadlines`（`deadline-list.js` が 5a から使っている形。`URGENT_MS`、`parseServerDate`、`selectApproachingTasks`、`fetchApproachingTasks`、`formatRemaining`、`formatDue`）

- [ ] **Step 1: テスト。**
  - `DUE-004: one request per course id with credentials same-origin`
  - `DUE-004: a slow course is cut off after 5 s and the others are used`
  - `DUE-004: a non-array, HTTP 500, HTML or a thrown fetch fails only that course`
  - `DUE-004: only open tasks due within seven days are picked`
  - `ECORE-008: the deadline url is checked before the fetch`
  - `DUE-005:` 仕様の受け入れ条件のうち、5a のテストにないもの（未提出の課題の並びと件数、全部提出済みで一覧が消える、101 が失敗して 102 が成功すると 102 の行のあとに 101 の詳細のない行が2つ並ぶ、取得の間に消した一覧は戻らない）
  - `DUE-006: the remaining time formats and the due date`
  - `DUE-006: rewrites every minute and marks urgent rows without fetching`
- [ ] **Step 2: 実装。** 移した deadline-api のテストの文脈にも `duet-guard.js` を読み込む。`fetch` の前に `refusalReason(url.href)` を呼び、理由があれば例外にする（その科目の失敗になる）
- [ ] **Step 3:** 件名：`Fetch course deadlines on the e-class top page`

### Task 11: Wire the manifest (rows E11, E14, E16, E17〜E19)

**Files:**
- Modify: `extension/manifest.json`、`tests/manifest.test.js`

js と css の名前は `extension/eclass/` の下のもの（mux.js だけは `extension/vendor/` の下）、`E` は `*://eclass.doshisha.ac.jp` です。版と権限は変えません。

| 行 | matches | run_at | all_frames | js | css |
| --- | --- | --- | --- | --- | --- |
| E11 | 今の行のまま | 今のまま | | `utils/icons.js`、`utils/duet-guard.js`、`utils/deadline-api.js`、`deadline-list.js` | 今のまま |
| E14（E15 の前） | `E/webclass/txtbk_show_chapter.php*` | `document_end` | `true` | `utils/icons.js`、`utils/controls.js`、`textbook-panel.js`、`vendor/mux.js/mux-mp4.min.js`、`utils/duet-guard.js`、`utils/hls-mp4.js`、`textbook-video-download.js`、`textbook-chapter-buttons.js` | `dfe-tokens.css`、`dfe-controls.css`、`textbook-panel.css` |
| E16（E17 の前） | `E/webclass/loadit.php?action=providePDF*` | `document_end` | `true` | `textbook-loadit-extractor.js` | |
| E17、E18 | 今のまま | `document_end` | `true` | `utils/icons.js`、`utils/controls.js`、`utils/duet-guard.js`、`attachment-opener.js` | 今のまま |
| E19 | 今のまま | `document_end` | `true` | `utils/icons.js`、`utils/controls.js`、`utils/quiz-text.js`、`utils/duet-guard.js`、`attachment-opener.js`、`quiz-attachment-buttons.js`、`quiz-copy-button.js`、`quiz-export-controller.js`、`quiz-export-all.js` | 今のまま |

- [ ] **Step 1: 失敗するテスト。**
  - `FILE-007: the textbook rows load in order`（E14、E16）
  - `ECORE-008: every row that loads a fetching script loads duet-guard.js before it`
  - `DUE-003, ECORE-008: fetch is called only by the four ECORE-008 sites` に、4つが `duetGuard` を参照することを足す
  - `COEX-003: every script a top page receives runs in one context` と、教材と小テストのフレームの並びに、足した行を含める
- [ ] **Step 2:** 行を足す。`tests/manifest.test.js` の行の位置で比べている箇所（`eclassRows.slice(2, 5)`、`slice(5, 8)`、`slice(8, 13)`、`slice(13)`）は、足した行に合わせて直す。章のフレームの `message` のリスナーの数を比べる箇所は、1 から 2 に直す（`textbook-chapter-buttons.js` が足すため）。すべてのテスト、`node --check`、Prettier の確認、`node tools/build-zip.js` が通ることを確かめる。件名：`Run the save and deadline features on e-class pages`

### Task 12: Documents that do not depend on the real-Chrome checks

**Files:**
- Modify: `docs/DEVELOPMENT.md`（自動テストの表）、`AGENTS.md`（「Where Things Are」の `extension/eclass/`）、`docs/plan/implementation-plan.md`（3章の E11、E14、E17〜E19 に `utils/duet-guard.js` の注記）

- [ ] 件名：`Document the unit 5c features`

### Task 13: Audit gate

- [ ] 新しいサブエージェントが、`git diff main...HEAD` を22件の要件、COEX-003、この計画、`EC` v1.8.4 と照らして監査する。報告するのは、要件も承認済みの決定もないのに移植元と動きが違う箇所、判定より前に DOM やリスナーに触れる箇所、確かめを通らない `fetch`、`chrome.downloads.download`、`chrome.tabs.create`、`eclass:` のない `type`、`dfe-` のない名前、印やオリジンを確かめずに受ける `postMessage`、実際の e-class の文字が入ったテストの見立てである
- [ ] 指摘は新しいコミットで直し、Task 11 Step 2 の確認をやり直す

### Task 14: Real-Chrome checks, then records and statuses

**Files:**
- Modify: `docs/spec/services/eclass/architecture.md`、`features/{files-and-attachments,textbook-video,deadlines}.md`、`docs/spec/architecture.md`

- [ ] **Step 1:** push した先頭で、下の確認を行う
- [ ] **Step 2:** 22件を `Implemented` にし、それぞれに確認方法（テストの名前、日付、Chrome の版、コミット、手順）を書く。確かめなかった条件には「未確認」と理由を書く。BASE-003 と COEX-003 は、確かめた分だけを書く
- [ ] **Step 3:** spec-lint、テスト、Prettier の確認、`git ls-files --eol`。件名：`Record the unit 5c checks and mark it Implemented`。push して pull request を更新する

## Real-Chrome checks

### Rules

[5a の計画](2026-12-18-phase5a-plan.md)の「Real-Chrome checks」の Rules に従います。5c では、次を足します。

- 解答を入力せず、「解答」や提出のボタンを押さない。メッセージを開かない
- 保存されたファイルは開かず、件数、拡張子、大きさが0でないことだけを調べる。ファイル名は記録にも出力にも書かない
- フレームの中は、いちばん上のページの `javascript_tool` から `frames[...]` をたどって、要素の数、クラス、URL の形だけを読む
- Windows の保存の画面が出る操作は、押す前にあなたに声をかける（D4）
- Deffica だけが有効な R1～R9 の画面では、Deffica が足した要素のクラス名、ID、`data-` 属性が `dfe-` で始まることも調べる（BASE-003）

### Checks, in this order

| # | What | Requirements | 承認する D |
| --- | --- | --- | --- |
| R1 | 内容の画面に添付がある教材：添付のリンクが新しいタブで開く。下の「ダウンロード」でダウンロードが1件増え、「プレビュー」で隣にタブが開く | FILE-004、FILE-005、BASE-001 | D3 |
| R2 | PDF の節がある教材：目次の上のパネル。「保存」で PDF が保存される。「表示」で開くタブの URL に `_preview=1` が付き、タブの中に表示され、ダウンロードが増えない | FILE-007、FILE-010、FILE-012、ECORE-005 | D3 |
| R3 | 同じパネルの「保存先」で保存の画面が出て、選んだ場所に保存される | FILE-010 | D4 |
| R4 | 目次の行に添付がある教材：行のダウンロードのアイコンで保存される。添付の名前を押すと新しいタブで開く | FILE-008 | D3 |
| R5 | トップページから教材を開き、何も押さずに1分待つ間、Deffica が始めるリクエストは締切の取得（トップページの読み込みで科目ごとに1回）のほかに1つもない | FILE-013 | D3 |
| R6 | 動画の節：「保存」で進み具合が出て MP4 が保存される。「保存先」で保存の画面が出る | VIDEO-002 | D3、D4 |
| R7 | 結合保存の設定をオンにして「全N本を結合して保存」を1回押す。設定は始める前の値に戻す | VIDEO-004 | D3、D4 |
| R8 | 選んだ小テストか課題：左の列の「ダウンロード」と、解答の画面の添付の「保存」で、ダウンロードが増える | FILE-006、FILE-009 | D5 |
| R9 | 締切が7日以内の課題がある日のトップページ：科目の数だけ `score_summary_table/contents` へのリクエストが出て、2分待っても増えない。一覧に課題の名前、残り時間、締切が出る | DUE-004〜DUE-006 | |
| R10 | DUET のタブを閉じ、有効なルールセットを記録してから `duet_guard` を無効にすると、教材の「表示」で PDF がタブの中に表示される。記録した状態に戻ったことを確かめる（`duet_guard` が初めから無効なら、有効にはせず、そのことを記録する） | BASE-004 | D6 |
| R11 | BetterE-class と Deffica を両方有効にして、トップページと教材を開き、`dfe-` の付いた要素が0であること。締切のリクエストが科目ごとに1回（BetterE-class の分）だけで、Deffica の分が増えないこと。終わったら BetterE-class を無効に戻す | COEX-003、BASE-003 | D3 |
| R12 | 片付け：3つの拡張機能と設定を、始める前の記録のとおりに戻す | | |

## Acceptance criteria map

| Requirement | Tasks | Checks |
| --- | --- | --- |
| ECORE-004、ECORE-006 | 5 | R1、R2 |
| ECORE-005 | 6、7 | R2 |
| ECORE-008 | 5、6、9、10、11 | |
| FILE-005、FILE-006 | 6、11 | R1、R8 |
| FILE-007、FILE-008 | 7、11 | R2〜R4 |
| FILE-009 | 8、11 | R8 |
| FILE-010〜FILE-012 | 5 | R2、R3 |
| FILE-013 | 6 | R5 |
| VIDEO-002〜VIDEO-004、VIDEO-008 | 9、11 | R6、R7 |
| DUE-004〜DUE-006 | 10、11 | R9 |
| BASE-001、BASE-004 | 5 | R1、R10 |
| BASE-003（5c の部分） | 2、11 | R1～R9 |
| COEX-003（5c の部分） | 4、11 | R11 |
