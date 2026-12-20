# Phase 5b (e-class messages, quizzes, video playback) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** BetterE-class v1.8.4 の、メッセージ、小テスト、動画の連続再生、通信を伴わないファイルの開き方を同じ動きで Deffica に移し、13件の要件を `Implemented` にします。

**Architecture:** 5a と同じく、移植元のファイルを `extension/eclass/` に逐語コピーし、Prettier で整形してから、名前を変え、仕様が求める箇所だけを変えます。`attachment-opener.js` は、添付資料を新しいタブで開く部分だけを残します（保存とプレビューは 5c）。`manifest.json` の行は最後に足します。

**Tech Stack:** Manifest V3、素の JavaScript、ビルドなし、npm の依存なし、Node.js 組み込みのテストランナー、`npx` 経由の Prettier 3.3.3。

**Spec:** `docs/spec/README.md`、`docs/spec/architecture.md`、`docs/spec/services/eclass/`（`architecture.md`、`features/messages.md`、`quiz.md`、`textbook-video.md`、`files-and-attachments.md`）、`docs/plan/implementation-plan.md`（単位 5b）。ブランチ：`phase5b/eclass-messages`。

**Source:** BetterE-class のタグ `v1.8.4`（コミット `6cb0509`）。読むだけで、編集、コミット、チェックアウトはしません。`EC:<path>` はそのタグの中のファイル、`$EC` はローカルの写しを指します。`$EC` の実際のパスは、追跡するファイルに書きません。

5b が終わっても、添付ファイルと動画の保存のボタンは Deffica にありません（5c）。普段は BetterE-class を使い続けられます。BetterE-class が有効な間、Deffica の e-class の機能は何もしません（COEX-003）。

## 決めてほしいこと

次の4件です。D4 は実装を始める前に、D1〜D3 は実機の確認の前に答えが要ります。D1〜D3 は、確認のためにあなたのアカウントの状態が変わるかもしれないものです。D1〜D3 の答えは、その行に書いた操作の承認を兼ねます（その場で聞き直しません）。

| # | 決めること | 選択肢（先頭が推奨） |
| --- | --- | --- |
| D1 | 「すべて既読にする」（MSG-003）を実機で押すか。押すと、e-class 自身の「既読にする」が、表示しているページの全部のメッセージに送られます | A（推奨）：未読が1件もないことをあなたが確かめた受信箱のページで、1回だけ押す。既読の状態は変わらない見込みで、送信が e-class に届いてページが読み直されることを確かめられる。未読が既読に変わることは確かめない。B：未読があるページで押す。そのメッセージは既読になり、戻せない。C：押さず、「未確認」と書く |
| D2 | 小テストの機能（QUIZ-001〜QUIZ-004）を実機で確かめるか。開くだけで受験が始まる小テストがあり、「全て出力」は問題を順に切り替えます。切り替えで、e-class が表示中の解答（空のまま）を保存することがあります | A（推奨）：成績にも受験回数の上限にも影響せず、選択式の問題を含む2問以上の小テストかアンケートを、あなたが1つ選ぶ。開くところから確認は私が行う。私は2つのコピーと「全て出力」を確かめる。解答は入力も送信もしない。「全て出力」はテキストファイルを1つダウンロードに保存する。B：確かめず、「未確認」と書いて `Implemented` にする |
| D3 | 教材の機能（添付資料の FILE-004、動画の VIDEO-005〜VIDEO-007）を実機で確かめるか。教材を開くこと、再生、節の移動は、e-class の学習の記録に残ることがあります | A（推奨）：添付資料のある教材と、動画の節が2つ以上ある視聴し終えた教材を、あなたが選ぶ（1つで両方でもよい）。確認は私が行う。B：確かめず、「未確認」と書く |
| D4 | 仕様の受け入れ条件3つが、移植元の動きと食い違っています。(1) QUIZ-002「集める係がないとき、押せないボタンを押すと『準備しています。少し待ってから…』が出る」、(2) QUIZ-003「集めている途中に『全てコピー』を押すと『エクスポート中です…』が出る」。どちらも、押せないボタンと処理中のボタンは押しても何もしないので（quiz.md の共通の決まりと `EC:utils/controls.js`）、文は出ない。(3) ECORE-005「`quiz-export-ui-ready` を受けると `controller-ready` を返す」。移植元は表示を合わせるだけで返さない（QUIZ-003 の本文もそう書いている） | A（推奨）：受け入れ条件の方を移植元の動きに直す。(1)(2) は「押しても何も起きない（理由は `title` で分かる）」、(3) は「`button` のフレームの表示に状態が映る。印のないものでは変わらない」。B：コードを変えて受け入れ条件に合わせる。移植元と動きが変わる |

決定（2026-12-19、メンテナー）：D1〜D4 はすべて A。あわせて、この計画を承認した。

この計画の承認は、次の2つの承認も兼ねます。

- このブランチの先頭（テストがすべて通る状態）の Deffica を Univ の Chrome に読み込み、e-class を開いて確かめること
- 確認の間は BetterE-class と BetterDuet を無効にし、終わったら3つの拡張機能を確認の前の状態に戻すこと

D1〜D3 の行に書いていない、e-class の状態を変える操作はしません。実装は、5a と同じくサブエージェントで進めます。

## こちらで決めたこと

選択の余地が小さいので、次のとおりにします。違うほうがよければ指摘してください。

- 移したテストは、移植元が持つ自前の見立て（フレームと偽のコントローラー）のまま使います。新しく書くテストは `tests/eclass-dom.js` を広げて使います。npm の依存は足しません
- ECORE-008 の URL の確かめは、`extension/eclass/utils/duet-guard.js` に置きます。5c で Service Worker からも読み込めるように、`window` を使いません。このため、E4 の行の js は、implementation-plan 3章の表より1つ多くなります（Task 13 で注記します）
- `attachment-opener.js` のうち 5c で使う部分は、消してから移し、5c で移植元から足し直します

## Scope

13件の要件です。2026-12-19 に仕様を読み、13件すべてが `Accepted` で、implementation-plan の1章の 5b の行と数も名前も合うことを確かめました。

| Requirements | Verification | Status after this unit |
| --- | --- | --- |
| MSG-002、QUIZ-002〜QUIZ-004、VIDEO-005〜VIDEO-007 | 移したテスト、新しいテスト、実機 | `Implemented` |
| MSG-003、MSG-004、QUIZ-001、FILE-002〜FILE-004 | 新しいテストと実機（QUIZ-001 は移した `quiz-text` のテストも） | `Implemented` |
| ECORE-008 | 共通の確かめの部分のテスト | `Accepted` のまま（5c） |
| ECORE-005 | 5b の `postMessage` のテスト | `Accepted` のまま（5c） |
| COEX-003 | 5b の部分のテストと実機 | `Accepted` のまま（5d） |

範囲の外:

- 移した機能の改善と修正。Issue に書くだけにします
- 添付ファイル、PDF、動画の保存とプレビュー、`eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile`、小テストの添付のボタン（`quiz-attachment-buttons.js`）、行 E14 と E16（5c）
- お知らせの帯 ECORE-007（5d）

## Global Constraints

どのタスクにも当てはまります。

**検知を待つ**（COEX-001、COEX-003）：

- 5b の機能のスクリプト8個（`content.js`、`message-interceptor.js`、`message-tools.js`、`attachment-opener.js`、`textbook-video-autoplay.js`、`quiz-copy-button.js`、`quiz-export-controller.js`、`quiz-export-all.js`）は、`const coex = await DefficaCoexReader.readCoex();` を待ち、`coex.betterEclass === "enabled"` なら何もしません。設定を読む、リスナーと `MutationObserver` を足す、`window` に値を置く、DOM に触れる、のどれも、この判定のあとに置きます
- ページの名前や URL を見るだけの早い `return` は、判定の前に置いたままでかまいません
- 部品（`utils/controls.js`、`utils/quiz-text.js`、`utils/duet-guard.js`）は関数を定義するだけで、判定は要りません

**通信と権限：**

- 5b の先頭のコミットに `fetch` と `XMLHttpRequest` を含めません（implementation-plan 7章、MSG-004、QUIZ-003）。5a のテスト `DUE-003: no e-class script calls fetch in this unit` は変えません
- 新しい権限、ホストの権限、外への送信を足しません
- 振り分け係（`base/router.js`）に e-class の `type` を登録しません

**部品の形：**

- 部品は即時関数のままにし、`globalThis.DefficaEclass = globalThis.DefficaEclass || {};` のあとにプロパティを足します
- どのファイルも、いちばん外側に `const`、`let`、`class` を置きません。同じフレームに同じ部品が2回読み込まれることがあります
- CSS ファイルのすべてのセレクターに `dfe-` を含めます

**名前**（implementation-plan 4章）：

| 旧 | 新 |
| --- | --- |
| `bec-`、`--bec-`、`bec-scope`、`bec-btn`、`bec-message`、`bec-progress`、`bec-quiz-*`、`bec-file-actions*` | `dfe-` |
| `betterEclass-quiz-copy-btn`、`-quiz-copy-all-btn`、`-quiz-export-all-btn`、`-quiz-export-controls`、`-mark-all-read` | `dfe-<同じ名前>` |
| `betterEclass-video-muted-notice`（ID） | `dfe-video-muted-notice` |
| `bec-notice`（動画の下の案内のクラス） | `dfe-video-notice` |
| 属性 `data-icon`、`data-state`、`data-indeterminate`、`data-tone` | `data-dfe-*`。JavaScript の `dataset.icon`、`dataset.state`、`dataset.indeterminate`、`dataset.tone` は `dataset.dfeIcon`、`dataset.dfeState`、`dataset.dfeIndeterminate`、`dataset.dfeTone` |
| `dataset.betterEclassMutePending`、`MuteDecided`、`AutoplayBound` | `dataset.dfeMutePending`、`dfeMuteDecided`、`dfeAutoplayBound` |
| `window.__betterEclassQuizExportController`、`…UI` | `window.__dfeQuizExportController`、`__dfeQuizExportUI` |
| `window.BetterEclassUtils.<x>` | `DefficaEclass.<x>` |
| `[BetterE-class]` | `[Deffica]` |
| `aria-label`「BetterE-class: 問題のコピーと出力」 | 「Deffica: 問題のコピーと出力」（QUIZ-002） |

e-class の名前（`question`、`previewPlace`、`seloptions`、`page_num`、`TOCLayout`、`bkkhaki`、`data-page`、`MsgListTable`、`downloadmsg`、`UNSET_UNREADFLAG`、`filedownload`）と、フレームの名前（`question`、`answer`、`button`、`webclass_chapter`、`webclass_content`）は変えません。

**フレーム間の `postMessage`**（ECORE-005）：

- 本体は `{ source: "__deffica_eclass", type, ... }` にします。`type` は `videoReady`、`videoEnded`、`videoPlay`、`videoMuteState`、`videoMuteSync`、`quiz-export-ui-ready`、`quiz-export-controller-ready` です
- 受ける側は、`source` の印とオリジンを確かめます。オリジンは移植元より広げません。動画は自分と同じオリジンで、`event.source` が名前で探したフレームのものだけ、小テストは自分と同じオリジンのものだけを受けます
- 送り先のオリジンは移植元のままにします

**移植元との違い**は次のとおりです。これ以外の動きは変えません。どれもコメントに要件の ID を書きます。

- 検知の結果を待つ（COEX-003）
- 動画の知らせに `source` の印を足し、受けるときに確かめる（ECORE-005。移植元の動画の知らせには印がない）。小テストの知らせの印は `"better-eclass"` から替える
- 「問題をコピー」の解答のフレームは、`window.parent.frames["answer"]` でなく、QUIZ-003 の2つ目の方法で探す（QUIZ-001、Q-QUIZ-3 の B）
- 「すべて既読にする」は、送る前に送り先を確かめる（MSG-004）
- `attachment-opener.js` は FILE-004 の部分だけにする（implementation-plan 7章）

**リポジトリ：**

- 仕様と利用者向けの文書は日本語、コード、コメント、コミットメッセージは英語です
- UTF-8（BOM なし）、LF。Prettier は `tools/**/*.js`、`tests/**/*.js`、`extension/**/*.{js,json,css}` だけにかけます
- コミットの件名は `[gitmoji] English subject` で、72字以内にします。毎回 `gitmoji` スキルを使います。`Co-Authored-By` は付けません。ファイルは名前で stage します
- Issue と draft の pull request は、この作業を頼んだ側が作ります
- テストの見立てのページに、実際の e-class の文字（科目名、氏名、学籍番号、問題文、メッセージ）を入れません

## Review Focus

1. 小テストの「別ウインドウ」の PDF のリンクが、代わりのボタンがないまま隠れる（5c の処理が残る）。リンクは見えたままで、`postMessage` も送らないこと（Task 2）
2. `dataset.icon` の形の名前を変え忘れ、ボタンの成功と失敗の見た目が出なくなる。成功のあとに `data-dfe-state="success"` が付くこと（Task 9）
3. 検知を待つので、小テストの左の列と集める係の始まる順が決まらない。どちらが先でも、2つのボタンが押せる状態になること（Task 9）
4. `formaction` のない送信ボタンの `formAction` はページの URL を返すので、素朴な確かめは DUET の `action` を通してしまう。`formaction` 属性の有無を先に見ること（Task 7）
5. 検知を待つ間にページにあったリンクが、新しいタブの対象から漏れる。判定のあとの最初の走査で付くこと（Task 8）

## File Structure

| File | From | Responsibility |
| --- | --- | --- |
| `extension/eclass/content.js` | `EC:extension/content.js` | FILE-003 |
| `extension/eclass/message-interceptor.js`、`message-tools.js` | `EC:extension/` | MSG-002、MSG-003、MSG-004 |
| `extension/eclass/attachment-opener.js` | `EC:extension/attachment-opener.js`（FILE-004 の部分） | FILE-004 |
| `extension/eclass/textbook-video-autoplay.js` | `EC:extension/` | VIDEO-005〜VIDEO-007 |
| `extension/eclass/quiz-copy-button.js` | `EC:extension/` | QUIZ-001 |
| `extension/eclass/quiz-export-all.js`、`quiz-export-controller.js` | `EC:extension/` | QUIZ-002〜QUIZ-004 |
| `extension/eclass/utils/{controls,quiz-text}.js` | `EC:extension/utils/` | 部品 |
| `extension/eclass/utils/duet-guard.js` | 新規 | ECORE-008 の共通の確かめ |
| `extension/eclass/{file-actions,quiz}.css` | `EC:extension/` | 見た目 |
| `tests/eclass-{message-interceptor,quiz-text,quiz-export-all,textbook-video-autoplay}.test.js` | `EC:tests/` | 移したテスト |
| `tests/eclass-{duet-guard,message-tools,files,quiz,video}.test.js` | 新規 | 新しく書くテスト |
| `tests/eclass-dom.js`（Task 3 で足りないものが後で見つかれば、そのタスクで足す）、`extension/manifest.json`、`tests/manifest.test.js`、`tests/eclass-coex.test.js`、`tests/eclass-debug-settings.test.js` | 既存 | 拡張 |

## Commit order and red commits

Task 1 の逐語コピーから Task 4 の終わりまで、`node --test tests/*.test.js` は失敗します（移したテストが移植元のパスと名前を指し、コピーした CSS に `dfe-` がなく、切り詰め前の `attachment-opener.js` に `fetch` があるため）。Prettier の確認は、逐語コピーのコミットで失敗することがあります。ほかのコミットでは失敗しません。push と実際の Chrome への読み込みは、通る先頭だけです。

---

### Task 1: Copy BetterE-class verbatim, then format

**Files:**
- Copy: js 10個（`content.js`、`message-interceptor.js`、`message-tools.js`、`attachment-opener.js`、`textbook-video-autoplay.js`、`quiz-copy-button.js`、`quiz-export-controller.js`、`quiz-export-all.js`、`utils/controls.js`、`utils/quiz-text.js`）、css 2個（`file-actions.css`、`quiz.css`）、テスト4個（File Structure の名前）

- [ ] **Step 1: 逐語コピー。** `git -C "$EC" -c core.autocrlf=false -c core.eol=lf archive v1.8.4 <paths>` で一時ディレクトリに取り出してコピーし、全ファイルで `git diff --no-index --exit-code <取り出したもの> <新しいパス>` が 0 で終わることを確かめる。件名：`Copy the BetterE-class message, quiz and video features verbatim`
- [ ] **Step 2: 整形。** 足した `.js` と `.css` に `npx --yes prettier@3.3.3 --write` を実行し、その結果だけをコミットする。件名：`Format the copied e-class files`

### Task 2: Keep only FILE-004 in the attachment opener

**Files:**
- Modify: `extension/eclass/attachment-opener.js`

- [ ] **Step 1: 残す部分。** 設定 `enableAttachmentTab` と `debugMode` の読み込み、`onSettingsChanged` の `debugMode`、ページを読み終えて 100 ms 後の `processAttachments`、その中の `a[onclick*="filedownload"]` の走査と新しいタブで開く処理
- [ ] **Step 2: 消す部分（5c で足し直す）。** `enableDirectDownload`、`safeDecodeURIComponent`、`handleButtonFrameMessage` とそのリスナー、`sendPdfToButtonFrame`、`addButtonsToSidebar`、`a[href*=".pdf"][target="_blank"]` の走査（「別ウインドウ」を隠す処理を含む）、`processAssignmentPageAttachments`、`addDownloadButton*`、`createFileActions`、`requestBackground`、`downloadFile`、`resolveAbsoluteUrl`、`needsHtmlExtraction`
- [ ] **Step 3:** 消すだけで、残す行は変えない。件名：`Keep only the new-tab part of the attachment opener`

### Task 3: Extend the fake DOM

**Files:**
- Modify: `tests/eclass-dom.js`（`tests/popup-dom.js` は変えない）

**Interfaces:**
- `createFrames({ url, html, name?, frames?: [...] }, { storage? }) → { top, frame(name), load(name, files), flush(), advance(ms) }`。各フレームは自分の `vm` の文脈を持ち、`chrome.storage` と時計は木で1つ
- 各ページの `window`：`name`、`parent`、`top`、`frames`（番号、`length`、名前）、`frameElement`（`load` の出来事を受ける）
- `frame(name).navigate(html)` はそのフレームの文書を入れ替え、`frameElement` の `load` を起こす。`MutationObserver` は、別のフレームの文書も見られる
- `otherWindow.postMessage(data, targetOrigin)`：受ける側の `message` に `{ data（複製）, origin, source }` を渡す。`source` は、受ける側が `frames` や `parent` から得るものと同じ値（`===`）。`targetOrigin` が合わなければ届かない。印やオリジンを偽った知らせは `page.deliver({ data, origin, source })` で渡す

- [ ] **Step 1:** ページに次を足す：`window.open`（呼び出しを記録）、`location.href` への代入の記録、`navigator.clipboard.writeText`（記録し、失敗させられる）、`document.execCommand`（記録し、結果をテストが決める）、`URL.createObjectURL`／`revokeObjectURL`、リンクの `click()`（`download` と `href` を記録）、`getClientRects`（自分か祖先が `display: none` なら空）、`form.requestSubmit(submitter)`（`submitter` 付きの `submit` の出来事）、`formAction`（`formaction` 属性がなければページの URL を返す。ブラウザと同じ）
- [ ] **Step 2:** 出来事を広げる：`addEventListener` の捕捉（`true`）と `{ once: true }`。`click()` は、祖先の捕捉、対象の捕捉、対象の `onclick` 属性と登録した処理の順に動き、`stopPropagation` のあとは進まない
- [ ] **Step 3:** 動画を足す：`createElement("video")` と解析した `<video>` は、そのページの文脈の `HTMLVideoElement` のインスタンスにする（文脈の外のクラスだと `instanceof` が黙って偽になる）。`HTMLMediaElement.HAVE_METADATA`、`readyState`、`play()`（記録し、指定した名前の例外を1回投げられる）、`muted` の変更で `volumechange` が非同期に起きる
- [ ] **Step 4:** 移植元が使い、今の部品にないものも足す：`innerHTML` の読み出し（コントローラーが問題の変化を見る）、`disabled` と属性の対応、`location.origin`／`pathname`／`search`、`Node.ELEMENT_NODE`、`URLSearchParams`、`Blob`、`crypto`、`insertAdjacentElement`、セレクター `form:has(#MsgListTable)`
- [ ] **Step 5:** 部品そのもののテストは足さない。件名：`Extend the fake DOM with frames, messages and media`

### Task 4: Rename and the shared parts

**Files:**
- Modify: Task 1 のファイル

- [ ] **Step 1: 名前の変更。** Global Constraints の「名前」と `postMessage` の本体を当てる。動画の受ける側は `data.source` を確かめる。移したテストは新しいパスと名前を指すようにする。`window.BetterEclassUtils && …` は `window.DefficaEclass && …` の形にする（移した動画のテストの文脈には `DefficaEclass` がなく、`window.` を外すと `ReferenceError` になる）
- [ ] **Step 2:** `quiz-export-all.test.js` の `manifest.json` を読むテスト（`source keeps the UI guard and …`）は、`manifest.json` を読む行を消して残す（`clipboardWrite` は `tests/manifest.test.js` の BASE-005 がすでに確かめている）
- [ ] **Step 3:** 移したテストの名前の頭に要件の ID を付ける（`MSG-002:`、`QUIZ-001:`、`QUIZ-002:`〜`QUIZ-004:`、`VIDEO-005:`〜`VIDEO-007:`）
- [ ] **Step 4:** Task 1 の js と css に `grep -niE "bec-|better[-_ ]?e[-_ ]?class"` をかけて何も出ないこと、`node --test tests/*.test.js` がすべて通ることを確かめる。件名：`Rename the e-class message, quiz and video features`

### Task 5: The shared DUET URL check (ECORE-008)

**Files:**
- Create: `extension/eclass/utils/duet-guard.js`、`tests/eclass-duet-guard.test.js`

**Interfaces:**
- Produces: `DefficaEclass.duetGuard.refusalReason(url, base) → string | null`。`null` は送ってよい。文は「DUET の URL のため、保存もプレビューもしませんでした。」か「URL を読み取れなかったため、保存もプレビューもしませんでした。」。`base` がないときは、相対の URL を読み取れないとする

- [ ] **Step 1: テスト。**
  - `ECORE-008: a DUET URL is refused whatever the scheme, port, case or trailing dot`（`https://duet.doshisha.ac.jp/x`、`HTTP://DUET.doshisha.ac.jp:8080/x.pdf`、`https://duet.doshisha.ac.jp./x.pdf`、`base` が DUET のときの相対の URL）
  - `ECORE-008: an e-class URL is allowed, absolute or relative to an e-class page`
  - `ECORE-008: a relative URL without a base is refused as unreadable`
- [ ] **Step 2:** 件名：`Add the shared DUET URL check for e-class features`

### Task 6: The coexistence gate (COEX-003)

**Files:**
- Modify: 5b の機能のスクリプト8個、移したテスト

- [ ] **Step 1:** 各スクリプトに、Global Constraints の「検知を待つ」の判定を足す。`content.js` の `MutationObserver` の登録は判定のあとに移す。`textbook-video-autoplay.js` は、行 `if (!settingsAPI) return;` をそのまま残し、そのあとで判定する（移したテストがこの行を目印に関数を取り出す）
- [ ] **Step 2:** 移したテストの準備に、両方 `"absent"` を返す `DefficaCoexReader.readCoex` の見立てを足し、判定が終わるのを待ってから使う
- [ ] **Step 3:** すべてのテストが通ることを確かめる。件名：`Wait for the coexistence result in the unit 5b features`

### Task 7: Messages (MSG-002〜MSG-004)

**Files:**
- Modify: `extension/eclass/message-tools.js`
- Test: `tests/eclass-message-interceptor.test.js`、`tests/eclass-message-tools.test.js`

**Interfaces:**
- Consumes: `DefficaEclass.duetGuard.refusalReason(url, base)`（Task 5）

- [ ] **Step 1: テスト（MSG-002）。** messages.md の受け入れ条件の見立てで書く。
  - `MSG-002: the inbox button moves the same tab, the top page button opens a new one`
  - `MSG-002: a link between message pages keeps the tab even with target=_blank`
  - `MSG-002: with the switch off, or for an unrelated onclick, the page's own handler runs`
- [ ] **Step 2: テスト（MSG-003、MSG-004）。**
  - `MSG-003: one button follows each download button, also when run twice`
  - `MSG-003: a click checks the visible boxes and autochecker, disables both buttons and submits once`（`submitter` は `UNSET_UNREADFLAG`）
  - `MSG-003: an empty inbox or a page without the download button gets nothing; without UNSET_UNREADFLAG a click changes nothing`
  - `MSG-004: a DUET form action sends nothing and changes no box or button`（送信ボタンに `formaction` はない）
  - `MSG-004: a DUET formaction on the submit button is refused too`
  - `MSG-004: the e-class inbox action submits once`
- [ ] **Step 3: 実装。** MSG-003 の手順2のあと、チェックを入れる前に、送り先を確かめる。送り先は、ボタンに `formaction` 属性があればその値、なければフォームの `action` 属性の値（どちらもなければページの URL）を、ページの URL を基準に絶対の URL にしたもの。`form.action` は読まない（`name="action"` の入力があると置き換わる）。`refusalReason` が文を返したら何もしない（文は出さない）
- [ ] **Step 4:** 件名：`Port the e-class message features`

### Task 8: Reports and attachments (FILE-002〜FILE-004)

**Files:**
- Test: `tests/eclass-files.test.js`

- [ ] **Step 1: テスト。**
  - `FILE-002: rule 1 removes Content-Disposition on submitted reports`（`eclass/rules.json` の ID 1 の `priority`、`action`、`condition`）
  - `FILE-003: file links get target=_blank and rel=noopener, logout and in-page links do not`
  - `FILE-003: with the switch off no file link changes, and course links lose target=_blank either way`
  - `FILE-003: links present when the check finishes and links added later are both handled`
  - `FILE-004: a filedownload link opens in a new tab and loses onclick`（`window.open("file_down.php?file_name=sample.pdf", "_blank", "noopener,noreferrer")` が1回、ページの `filedownload` は呼ばれない）
  - `FILE-004: with the switch off the link keeps its onclick`
  - `FILE-004: a quiz PDF link stays visible and nothing is posted`（Review Focus 1）
- [ ] **Step 2:** 件名：`Test the e-class report and attachment opening`

### Task 9: Quiz buttons (QUIZ-001, QUIZ-002)

**Files:**
- Modify: `extension/eclass/quiz-copy-button.js`
- Test: `tests/eclass-quiz.test.js`

- [ ] **Step 0: 仕様（D4 が A のとき）。** quiz.md の QUIZ-002 と QUIZ-003、`docs/spec/services/eclass/architecture.md` の ECORE-005 の受け入れ条件を D4 の A のとおりに直し、`node tools/spec-lint.js docs/spec` が通ることを確かめる。件名：`Align quiz acceptance criteria with the ported behaviour`
- [ ] **Step 1: テスト。** quiz.md の受け入れ条件のフレームの木で書く。
  - `QUIZ-001: one copy button before the question, also when run twice`
  - `QUIZ-001: the clipboard gets the prompt and the options, and the success mark leaves after 3 s`（`data-dfe-state="success"`）
  - `QUIZ-001: a rejected write shows コピーに失敗しました`
  - `QUIZ-001: the answer frame is found two levels down`
  - `QUIZ-001: without an answer frame or any text the matching message shows and nothing is written`
  - `QUIZ-001: a question added after 3 s gets the button, after 11 s it does not`
  - `QUIZ-001: a frame not named question gets no button`
  - `QUIZ-002: one group before the page buttons with its label, also when run twice`
  - `QUIZ-002: the first press arms for 6 s and presses no page button`
  - `QUIZ-002: arming one button disarms the other`
  - `QUIZ-002: without a controller both buttons are disabled with 準備しています, and a press does nothing`
  - `QUIZ-002: a ready message without the marker changes nothing`
  - `QUIZ-002: the buttons enable whichever of the two frames starts first`（Review Focus 3）
- [ ] **Step 2: 実装。** `quiz-copy-button.js` の中に解答のフレームを探す関数を足す。順序は `quiz-export-controller.js` の `findFrame` と同じ（自分から6段まで親をたどり、いちばん上から、深さ6まで名前で探す）。コントローラーは変えない
- [ ] **Step 3:** 件名：`Port the e-class quiz buttons`

### Task 10: Collect and export (QUIZ-003, QUIZ-004)

**Files:**
- Test: `tests/eclass-quiz.test.js`、`tests/eclass-quiz-export-all.test.js`（移したもの）

- [ ] **Step 1: テスト。** 移したテストが押さえていない受け入れ条件を、フレームの木で足す。
  - `QUIZ-003: from question 2 the run presses 1, 2, 3, 1 and collects in order`
  - `QUIZ-003: progress shows and the other button is disabled while running`
  - `QUIZ-003: a frame that never reloads fails after 30 s and saves nothing`
  - `QUIZ-003: a textarea-only answer reads [Text area answer field detected]`
  - `QUIZ-003: a press during a run does nothing and starts no second run`
  - `QUIZ-003: the quiz scripts call no fetch, XMLHttpRequest, sendMessage or submit`
  - `QUIZ-004: the written text matches the example character for character`
  - `QUIZ-004: copy all writes to the button frame and reports the count`
  - `QUIZ-004: when both copy methods fail, コピーする retries without recollecting`
  - `QUIZ-004: the file takes contents_name, or quiz_export.txt`
  - `QUIZ-004: an unreadable answer is named in the message and in the line`（`getCompletionMessage` と `formatQuestionsText` は外に出ていない。移した動画のテストと同じく、テストがソースを読み込むときに取り出しの1行を差し込む。コントローラーは変えない）
- [ ] **Step 2:** 件名：`Test the e-class quiz collection and export`

### Task 11: Video playback (VIDEO-005〜VIDEO-007)

**Files:**
- Test: `tests/eclass-video.test.js`

- [ ] **Step 1: テスト。** textbook-video.md の受け入れ条件のフレームの木で書く。
  - `VIDEO-005: the next video on the page plays, then the next section, then nothing`
  - `VIDEO-005: with auto advance off nothing plays`
  - `VIDEO-005: NotAllowedError mutes, retries and shows one notice until unmuted`
  - `VIDEO-005: a marked message from another frame is ignored, and so is an unmarked one`
  - `VIDEO-005: videoReady later than 30 s after the move plays nothing`
  - `VIDEO-006: a user mute is reported once and carried to the next video and section`
  - `VIDEO-006: a mute set by videoMuteSync is not reported`
  - `VIDEO-006: the carry-over works with auto advance off`
  - `VIDEO-007: with always-mute on, videos start muted, also after an unmuted choice`
  - `VIDEO-007: turning the switch on leaves a playing video as it is`
  - `VIDEO-007: a video the user unmutes stays unmuted, and the next one starts muted`
  - `VIDEO-007: with auto advance off, a video the user starts is muted`
- [ ] **Step 2:** 件名：`Test the e-class textbook video playback`

### Task 12: Wire the manifest (rows E3〜E5, E15, E17〜E19)

**Files:**
- Modify: `extension/manifest.json`、`tests/manifest.test.js`、`tests/eclass-coex.test.js`、`tests/eclass-debug-settings.test.js`

行は次のとおりです。js と css の名前は `extension/eclass/` の下のもの、`E` は `*://eclass.doshisha.ac.jp` です。E3〜E5 は E2 のあと、E15〜E19 は E13 のあとに置きます。版と権限は変えません。

| 行 | matches | run_at | all_frames | js | css |
| --- | --- | --- | --- | --- | --- |
| E3 | `E/webclass/course.php/*/my-reports*` | `document_idle` | | `content.js` | |
| E4 | `E/webclass/messages.php/inbox*`、`E/webclass/messages.php/course/*/inbox*` | `document_idle` | | `utils/duet-guard.js`、`message-tools.js` | |
| E5 | `E/webclass/*` | `document_start` | `true` | `message-interceptor.js` | |
| E15 | `E/webclass/txtbk_show_chapter.php*`、`E/webclass/txtbk_show_text.php*` | `document_end` | `true` | `textbook-video-autoplay.js` | `dfe-tokens.css`、`dfe-controls.css` |
| E17 | `E/webclass/loadit.php*` | `document_end` | `true` | `utils/icons.js`、`utils/controls.js`、`attachment-opener.js` | `dfe-tokens.css`、`dfe-controls.css`、`file-actions.css` |
| E18 | `E/webclass/txtbk_show_text.php*` | `document_end` | `true` | E17 と同じ | E17 と同じ |
| E19 | `E/webclass/qstn_frame.php*`、`dqstn_answer.php*`、`dqstn_button.php*`、`dqstn_question.php*`（どれも `E/webclass/` の下） | `document_end` | `true` | `utils/icons.js`、`utils/controls.js`、`utils/quiz-text.js`、`attachment-opener.js`、`quiz-copy-button.js`、`quiz-export-controller.js`、`quiz-export-all.js` | `dfe-tokens.css`、`dfe-controls.css`、`file-actions.css`、`quiz.css` |

- [ ] **Step 1: 失敗するテスト。**
  - `FILE-003: the report and message rows load in order`（E3、E4、E5）
  - `QUIZ-001: the video, attachment and quiz rows run in every frame at document_end`（E15、E17〜E19）
  - `COEX-003: every script a top page receives runs in one context` の期待する並びに、E5 の `message-interceptor.js` を `deadline-highlight.js` の前に足す。`loadit.php`、`txtbk_show_text.php`、`qstn_frame.php` のページを足し、同じく1つの文脈でエラーなく読み込めることを確かめる
  - `COEX-003: with BetterE-class enabled no 5b script touches the page, storage or listeners`（8個を、それぞれの URL と `window.name` で）
  - `ECORE-002:` の `debugMode` のファイルの一覧に `extension/eclass/attachment-opener.js` を足す
- [ ] **Step 2:** 行を足す。`tests/manifest.test.js` の行の位置で比べている2件（`eclassRows.slice(2, 5)` と `slice(5)`）は、足した行に合わせて範囲を直す。すべてのテスト、`node --check`、Prettier の確認、`node tools/build-zip.js` が通ることを確かめる。件名：`Run the message, quiz and video features on e-class pages`

### Task 13: Documents that do not depend on the real-Chrome checks

**Files:**
- Modify: `docs/DEVELOPMENT.md`（自動テストの表）、`AGENTS.md`（「Where Things Are」の `extension/eclass/`）、`docs/plan/implementation-plan.md`（3章の E4 の行に `utils/duet-guard.js` と注記）

- [ ] 件名：`Document the unit 5b features`

### Task 14: Audit gate

- [ ] 新しいサブエージェントが、`git diff main...HEAD` を13件の要件、COEX-003、ECORE-005、ECORE-008、この計画、`EC` v1.8.4 と照らして監査する。報告するのは、要件も承認済みの決定もないのに移植元と動きが違う箇所、判定より前に DOM やリスナーに触れる箇所、`fetch` と 5c の処理、`dfe-` のない CSS、印やオリジンを確かめずに受ける `postMessage` である
- [ ] 指摘は新しいコミットで直し、Task 12 Step 2 の確認をやり直す

### Task 15: Real-Chrome checks, then records and statuses

**Files:**
- Modify: `docs/spec/services/eclass/features/{messages,quiz,textbook-video,files-and-attachments}.md`、`docs/spec/architecture.md`、`docs/spec/services/eclass/architecture.md`

- [ ] **Step 1:** push した先頭で、下の確認を行う
- [ ] **Step 2:** 13件を `Implemented` にし、それぞれに確認方法（テストの名前、日付、Chrome の版、コミット、手順）を書く。確かめなかった条件には「未確認」と理由を書く。ECORE-005、ECORE-008、COEX-003 は `Accepted` のまま、確かめた分だけを書く
- [ ] **Step 3:** spec-lint、テスト、Prettier の確認、`git ls-files --eol`。件名：`Record the unit 5b checks and mark it Implemented`。push して pull request を更新する

## Real-Chrome checks

### Rules

[5a の計画](2026-12-18-phase5a-plan.md)の「Real-Chrome checks」の Rules に従います。5b では、次を足します。

- R2 は、5a の「メッセージの一括既読をしない」の例外です。D1 が A か B のときだけ行う
- 未読のメッセージを開かない。解答を入力せず、「解答」や提出のボタンを押さない
- 問題文、選択肢、メッセージ、クリップボードの中身は読み出さない。コピーの結果と保存されたファイルは、PowerShell で読んで、行数と `Q<番号>. ` で始まる行の数だけを出力する（中身は出力しない）。保存されたファイルは残し、場所を伝える
- フレームの中は、いちばん上のページの `javascript_tool` から `frames[...]` をたどって、要素の数とクラスだけを読む

### Checks, in this order

| # | What | Requirements | 承認する D |
| --- | --- | --- | --- |
| R1 | 受信箱と科目の受信箱に「すべて既読にする」が出る。受信箱を開いて1分待つ間のリクエストを記録し、Deffica を無効にしたときと同じ形であること | MSG-003、MSG-004 | |
| R2 | D1 が A か B なら、選んだページで「すべて既読にする」を1回押し、ページが読み直されること | MSG-003 | D1 |
| R3 | トップページのメッセージのボタンが新しいタブに開く。受信箱の既読のメッセージは同じタブで開く | MSG-002 | |
| R4 | 提出済みレポートの PDF が新しいタブの中に表示され、ダウンロードが増えない。「レポートを新しいタブで開く」をオフにしても、PDF は中に表示される。提出済みの PDF がなければ「未確認」 | FILE-002、FILE-003 | |
| R5 | D3 が A なら：教材の内容のフレームの添付資料が新しいタブで開き（目次のリンクは FILE-008 の対象で 5c）、別ウインドウが開かない | FILE-004 | D3 |
| R6 | D3 が A なら：設定の「教材の動画を連続再生」をオンにする（既定はオフ）。1つ目の節の動画の終わり近くまで送り、次の節へ移って再生される。ミュートの引き継ぎと、教材を閉じて開き直すと音ありで始まること。「教材の動画をミュートで再生」をオンにするとミュートで始まる。設定は始める前の値に戻す | VIDEO-005〜VIDEO-007 | D3 |
| R7 | D2 が A なら：「問題をコピー」、「全て出力」を1回だけ押して6秒待つと戻ること、「全てコピー」、「全て出力」と保存されるファイル | QUIZ-001〜QUIZ-004 | D2 |
| R8 | BetterE-class と Deffica を両方有効にして受信箱とレポートの一覧を開き、`dfe-` の付いた要素が0であること。終わったら BetterE-class を無効に戻す | COEX-003 | |
| R9 | 片付け：3つの拡張機能と設定を、始める前の記録のとおりに戻す | | |

## Acceptance criteria map

| Requirement | Tasks | Checks |
| --- | --- | --- |
| MSG-002 | 4、6、7、12 | R3 |
| MSG-003、MSG-004 | 5、7、12 | R1、R2 |
| FILE-002、FILE-003 | 6、8、12 | R4 |
| FILE-004 | 2、8、12 | R5 |
| QUIZ-001、QUIZ-002 | 3、4、9、12 | R7 |
| QUIZ-003、QUIZ-004 | 4、10、12 | R7 |
| VIDEO-005〜VIDEO-007 | 3、4、11、12 | R6 |
| ECORE-005、ECORE-008、COEX-003（5b の部分） | 4、5、6、12 | R8 |
