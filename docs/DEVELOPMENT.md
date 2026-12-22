# 開発と確認の手順

Deffica を開発し、実際の e-class と DUET で確かめるための手順をまとめます。人が手で行う手順と、AI エージェントが人の手を借りずに行う手順の両方を書いています。開発の進め方（仕様から始める）は [CONTRIBUTING.md](../CONTRIBUTING.md) と [仕様書](spec/README.md) を参照してください。

最終更新: 2026-12-13

> [!IMPORTANT]
> [AGENTS.md](../AGENTS.md) の「Change Safety」は、このファイルより優先します。食い違うときは AGENTS.md に従ってください。このファイルの手順や過去の記録は、そこで禁じている操作や、許可が必要な操作の許可にはなりません。

## 自動テスト

```bash
node --test tests/*.test.js
node tools/spec-lint.js docs/spec
dirs="tools tests"; [ -d extension ] && dirs="$dirs extension"
find $dirs -type f -name '*.js' -print0 | xargs -0 -r -n1 node --check
find . -name '*.json' -not -path './.git/*' -print0 | xargs -0 -r -n1 node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))'
```

書式は Prettier 3.3.3 でそろえています（`.prettierrc`：120桁、インデント4）。`package.json` は作らず、`npx` でバージョンを固定して実行します。Markdown と YAML は Prettier にかけません。

```bash
files=("tools/**/*.js" "tests/**/*.js")
[ -d extension ] && files+=("extension/**/*.{js,json,css}")
npx --yes prettier@3.3.3 --check "${files[@]}"
# 直すときは --check を --write にする
```

GitHub Actions（`.github/workflows/test.yml`）も、`main` への push と Pull Request のたびに、テスト、構文、書式、JSON の構文、仕様書の形を確かめます。

| テスト | 対象 |
|---|---|
| `tests/spec.test.js` | `tools/spec-lint.js`（仕様書の形の確認）を確かめる。あわせて、`docs/spec/` に問題がないことと、DUET の仕様に BetterDuet の古い名前が残っていないことを確かめる |
| `tests/manifest.test.js` | `extension/manifest.json` の権限、対象ホスト、Chrome の下限、ルールセット、参照しているファイルの有無。あわせて、ツールバーのアイコンで設定画面（`popup/popup.html`）が開くことと、その画面が読むファイルがそろっていること、行 E1 のスクリプトが1つの文脈で動くこと（UI-001、SET-001、COEX-001）。e-class の行の並びと、ページや小テスト・教材のフレームが受け取るスクリプトが必要な部品を含めて動くこと、スタイルのセレクター。`fetch` を呼ぶのが ECORE-008 の4か所だけで、取得するスクリプトより先に `duet-guard.js` を読み込むこと（PAGE-002、LOOK-002、TOP-002、FILE-003、FILE-007、QUIZ-001、COEX-003、DUE-003、ECORE-008） |
| `tests/names.test.js` | `extension/` の保存のキーと、ページに足すものの名前の接頭辞（BASE-002、BASE-003） |
| `tests/service-worker.test.js` | `background.js` と読み込むファイルを `node:vm` の1つの文脈で動かし、起動時の読み込み、併用の検出、ルールセットの切り替え、e-class の保存の係へメッセージが届くことを確かめる |
| `tests/router.test.js` | メッセージの振り分け（BASE-001） |
| `tests/coex.test.js` | 元の拡張機能の検出と結果の保存（COEX-001） |
| `tests/coex-reader.test.js` | 検出結果の読み取りと、結果がないときの待ち時間（COEX-001） |
| `tests/rulesets.test.js` | 設定と検出結果に合わせたルールセットの切り替え（BASE-006、SET-007） |
| `tests/rules.test.js` | DUET の遮断ルール `extension/duet/rules.json`（GUARD-001、GUARD-004） |
| `tests/core.test.js` | `extension/duet/core.js` の判定と計算（DUET の仕様の要件） |
| `tests/background.test.js` | DUET の送信係 `extension/duet/background.js`。1つずつ順に送る列、書き換えと取り消し、入り直し、二重動作のときの停止と再開（COEX-002、COEX-004） |
| `tests/early-hook.test.js` | DUET の早期フック `extension/duet/content/early-hook.js`。送信の横取り、ログアウトの検知、「戻る」、差し替えた関数の戻し方 |
| `tests/links.test.js` | DUET の外部リンクの書き換え `extension/duet/content/links.js`（LINK-001、LINK-002） |
| `tests/duet-content.test.js` | DUET の画面側の `page.js`、`nav.js`、着地ページの `landing.js`、お知らせ帯 `notice.js`。二重動作のときに何もしないことと、戻したあとの入り直しの制限 |
| `tests/build-zip.test.js` | `tools/build-zip.js` が作る zip の中身（BASE-007） |
| `tests/eclass-settings.test.js` | e-class の設定の係 `extension/eclass/utils/settings.js`（ECORE-001） |
| `tests/eclass-popup-settings.test.js` | 設定画面の e-class のまとまりと、e-class のタブへの伝え方（ECORE-002、ECORE-003） |
| `tests/eclass-appearance.test.js` | ダークモードの適用と解除、CSS の条件、ダークモードが対応しないページの表示、フッターのリンク（LOOK-002〜LOOK-005） |
| `tests/eclass-dark-mode.test.js` | ダークモードの inline style の書き換えと、元に戻す処理（LOOK-003） |
| `tests/eclass-course-page.test.js` | コースページの目次、読んでいる回の強調、タイムラインの開閉、「E-class Top」（PAGE-002〜PAGE-005） |
| `tests/eclass-top-page.test.js` | 時間割の表示の切り替え、見出しの開閉、ピン留め科目（TOP-002〜TOP-006） |
| `tests/eclass-pinned-courses.test.js` | ピン留め科目の同じ科目の扱い（TOP-005） |
| `tests/eclass-ui-state.test.js` | 画面の状態の保存と、古いキーを移行しないこと（BASE-002、TOP-005） |
| `tests/eclass-deadline-highlight.test.js` | 締切の知らせの見た目と、締切課題の一覧の表示（DUE-002、DUE-003） |
| `tests/eclass-deadline-list.test.js` | 締切課題の一覧に並べる知らせと、取得した課題の表示（DUE-003、DUE-005） |
| `tests/eclass-debug-settings.test.js` | `debugMode` の変更への反応と、ダークモードの走査の記録（ECORE-002） |
| `tests/eclass-coex.test.js` | BetterE-class が有効な間は e-class の画面の機能が何もしないこと（COEX-003） |
| `tests/eclass-notice.test.js` | BetterE-class が有効な間だけ出すお知らせの帯の条件、文言、見た目と、BetterE-class を無効にしたあとの動き（COEX-003〜COEX-005、ECORE-007） |
| `tests/eclass-duet-guard.test.js` | URL が DUET のものかを確かめる部品 `extension/eclass/utils/duet-guard.js`（ECORE-008） |
| `tests/eclass-message-interceptor.test.js` | メッセージの画面を同じタブや新しいタブで開くこと（MSG-002） |
| `tests/eclass-message-tools.test.js` | 「すべて既読にする」と、送り先の確かめ（MSG-003、MSG-004） |
| `tests/eclass-files.test.js` | 提出物のヘッダーのルール、提出物の一覧と添付資料のリンクを新しいタブで開くこと（FILE-002〜FILE-004）。スイッチがオフなら小テストの PDF のリンクを隠さないこと（FILE-006） |
| `tests/eclass-background.test.js` | e-class の保存の係 `extension/eclass/background.js`。保存とプレビュー、中間ページからのファイルの選び方、ファイル名、DUET の URL と http・https 以外の URL を断ること（FILE-010〜FILE-012、ECORE-004、ECORE-006、ECORE-008、BASE-001） |
| `tests/eclass-attachments.test.js` | 添付資料と PDF の保存とプレビューのボタン、小テストの左の列のボタン（FILE-005、FILE-006、FILE-013、ECORE-008） |
| `tests/eclass-quiz-attachments.test.js` | 小テストの解答の画面の添付の保存ボタン（FILE-009） |
| `tests/eclass-textbook-panel.test.js` | 教材の目次の上のパネルと、目次の行の保存ボタン、フレームの間の PDF の URL（FILE-007、FILE-008、ECORE-005） |
| `tests/eclass-textbook-download.test.js` | パネルが保存する URL の選び方とファイル名（FILE-007） |
| `tests/eclass-video-download.test.js` | 動画の節の「保存」と「保存先」、結合保存のボタン（VIDEO-002、VIDEO-004、VIDEO-008） |
| `tests/eclass-hls-mp4.test.js` | 動画の配信の読み取り、MP4 への変換と結合 `extension/eclass/utils/hls-mp4.js`。断片は `tests/fixtures/hls/`（VIDEO-002〜VIDEO-004、VIDEO-008） |
| `tests/eclass-deadline-api.test.js` | 締切の取得と選び方 `extension/eclass/utils/deadline-api.js`（DUE-004、DUE-006、ECORE-008） |
| `tests/eclass-deadline-fetch.test.js` | トップページでの締切の取得と一覧の表示（DUE-004〜DUE-006、ECORE-008） |
| `tests/eclass-quiz.test.js` | 「問題をコピー」、「全てコピー」と「全て出力」、フレームの間の知らせ（QUIZ-001〜QUIZ-004、ECORE-005） |
| `tests/eclass-quiz-text.test.js` | 問題文の読み取り（QUIZ-001） |
| `tests/eclass-quiz-export-all.test.js` | 問題を順に表示して集める処理と、結果の出力（QUIZ-002〜QUIZ-004） |
| `tests/eclass-video.test.js` | 教材の動画の連続再生とミュート、フレームの間の知らせ（VIDEO-005〜VIDEO-007、ECORE-005） |
| `tests/eclass-textbook-video-autoplay.test.js` | 次に再生する動画と節の判定、ミュートの扱いの判定（VIDEO-005、VIDEO-006） |
| `tests/popup.test.js` | 設定画面の枠組みと DUET のまとまり（UI-001、UI-002、UI-004、UI-005、SET-001、SET-002）と、機能を止めている間の文（COEX-002〜COEX-005）。あわせて、偽の DOM `tests/popup-dom.js` を確かめる |

`tests/popup-dom.js` と `tests/eclass-dom.js` はテストではありません。`tests/popup-dom.js` は、設定画面の2つのテスト（`tests/eclass-popup-settings.test.js` と `tests/popup.test.js`）が使う偽の DOM です。`tests/eclass-dom.js` は、`tests/popup-dom.js` を土台にした e-class のページの偽物で、e-class の画面のテストと `tests/manifest.test.js` が使います。レイアウトと CSS のカスケードは再現しないので、見た目は実機で確かめてください。

テストで確かめられる範囲は限られるので、ページとのやり取りを変えたときは実機でも確かめてください。

## 配布用の zip

```bash
node tools/build-zip.js
```

`extension/` から `release/deffica-<version>.zip` を作り、そのパスを表示します（BASE-007）。`<version>` は `extension/manifest.json` の値で、同じ名前のファイルがあれば上書きします。`.` で始まる名前のファイルとフォルダ、`extension/` の直下にある `_` で始まる名前（`_metadata/` など）は入れません。それ以外は、Git で追跡していないファイルも入ります。`release/` は Git で管理しません。

## 実機での確認（人が行う場合）

DUET の手順です。e-class は「e-class での確認」を見てください。

1. `chrome://extensions/` でデベロッパー モードをオンにし、「パッケージ化されていない拡張機能を読み込む」で `extension` フォルダを選ぶ
2. SSO ポータルから DUET を開く
3. コードを変えたら、`chrome://extensions/` で Deffica の再読み込みボタンを押す。開いている DUET のタブには古いスクリプトが残るので、SSO ポータルから開き直す

DUET で確かめきれていないことは、[product.md](spec/services/duet/product.md) の「確かめきれていないこと」にあります。

確認の観点は、各仕様の「受け入れ条件」と「確認の記録」の表です。次の順で行うと、セッションを壊す操作を最後に回せます。

GUARD-001 → CORE-001/003 → TAB-001 → TAB-002 → TAB-003 → TAB-004 → BACK-001〜004 → GUARD-002 → GUARD-003 → NOTICE-001/002 → CORE-006 と TAB-005（ログアウト。最後に行う）

> [!WARNING]
> 登録やアンケートの送信など、DUET 側のデータを変える操作はしないでください。最新のタブでダウンロードのボタンを押すと、実際にファイルが保存されます。

## e-class での確認

1. `chrome://extensions/` で `extension` フォルダを読み込む（読み込み済みなら、Deffica の再読み込みボタンを押す）
2. 開いている e-class のタブを再読み込みする。DUET のタブは再読み込みしない（再読み込みは GET なので、ログアウトする）
3. 教材と小テストのページは、フレームごとに確かめる。フレームの入れ子は1段とは限らない
4. 設定を切り替えて、オンとオフのそれぞれの状態を確かめる
5. e-class へのリクエストは、DevTools のネットワークタブで観察する（`experiments/probe` の対象は DUET と SSO だけ）

> [!WARNING]
> 利用者の許可なしに、課題や小テストの解答を提出する、メッセージを送る、メッセージをまとめて既読にする、といった操作をしないでください。氏名、学生番号、成績、科目名は出力に出さないでください。

## 実機での確認（AI エージェントが行う場合）

BetterDuet の 2026-10-17 の実装では、Claude Code が人の手を借りずに実機確認まで行いました。そのときの手順と、はまった点です。

### 道具

| 道具 | 使いどころ |
|---|---|
| Claude in Chrome（`mcp__claude-in-chrome__*`） | 利用者の Chrome（DUET にログインしているプロフィール）でタブを開き、ページの中で JavaScript を実行する。DUET の確認の大半はこれで行う |
| `tools/chrome-ext.ps1` | `chrome://extensions` の操作（読み込み、再読み込み、オン・オフ、状態の表示）。Claude in Chrome は `chrome://` のページに触れないため、Windows の UI Automation で操作する |
| PowerShell からの本物の入力 | Chrome の「戻る」ボタン、Alt+←、確認ダイアログの OK は、本物のマウスやキーの入力でないと動かない。`SetCursorPos`／`mouse_event`／`keybd_event` を使う |
| `experiments/probe` | DUET の通信を記録する検証用の拡張機能。新しい挙動を調べるときに一時的にオンにする（ふだんはオフ） |

```powershell
pwsh tools/chrome-ext.ps1 -Action status -Name Deffica
pwsh tools/chrome-ext.ps1 -Action reload -Name Deffica
pwsh tools/chrome-ext.ps1 -Action load -Path C:\path\to\extension
pwsh tools/chrome-ext.ps1 -Action disable -Name "Deffica Probe"
```

### はまった点

- **Chrome のプロフィールを間違えない**：DUET にログインしているのは「Univ」と名付けたプロフィール。Claude in Chrome に複数の Chrome がつながっているときは、利用者に選んでもらう
- **タブグループのタブを閉じない**：Claude in Chrome のタブグループは、タブを閉じたり利用者がタブを出し入れしたりすると外れることがある。外れたら新しいグループを作り、必要なタブを移してもらうか、新しく開く
- **`chrome://extensions` のウィンドウを前面に出す**：裏に隠れている間は、UI Automation でボタンを押しても何も起きず、状態も古いまま読める。`tools/chrome-ext.ps1` は最初に前面に出す
- **フォルダ選択のダイアログを開いたままにしない**：「読み込む」のダイアログが残ると、管理画面全体が止まり、オン・オフも効かなくなる。ボタンは名前（「フォルダーの選択」）とクラス（`Button`）で探す。ID の `1` だけで探すと、一覧の項目を押してしまう
- **画面の拡大率は 200%**：PowerShell からマウスを動かすときは `SetProcessDpiAwarenessContext(-4)` を先に呼び、物理ピクセルで指定する
- **`chrome://extensions` は画面キャプチャで真っ黒に写ることがある**：状態は `tools/chrome-ext.ps1 -Action status` で読む
- **Claude in Chrome から送るキー入力では、Chrome の「戻る」は動かない**：Alt+← は `keybd_event` で送る。対象のタブを前面にするには、UI Automation でタブを選び、ページの `document.visibilityState` が `visible` になったことを確かめる
- **DUET の確認ダイアログ（`confirm`）**：Claude in Chrome の JavaScript 実行を止めてしまう。ボタンには `focus()` だけをして、本物の Enter で押す
- **個人情報を出力に出さない**：DUET の画面には氏名、学生番号、成績、科目名がある。ページの文字を取得するときは、画面名（パンくず）やエラーの有無など、必要な項目に絞る。ツールが「Cookie/query string data」として出力を止めることがあるので、そのときは値ではなくハッシュや長さだけを出す
- **前面化のために Alt を押すと、ページが「操作済み」になる**：`SetForegroundWindow` を通すために Alt を1回押す手がよく使われるが、Chrome がすでに前面にあると、そのキーがページに届いて `navigator.userActivation.hasBeenActive` が true になる。ページを操作していない状態を確かめる実験（E-031）では、Chrome が前面にないときだけ Alt を押す
- **ダウンロードのあとは別のウィンドウが前面に出ることがある**：2026-10-19 の確認では、ダウンロードのたびに Explorer の「Downloads」が前面に出て、本物のキー入力がそちらに送られた。キーを送る直前に `GetForegroundWindow` で Chrome が前面かを確かめる
- **DUET はボタンの上の Enter を自分で処理する**：LOGOUT ボタンに `focus()` して Enter を送っても押されない。ボタンは本物のマウスで押し、確認ダイアログの OK だけを Enter で押す
- **どのタブが前面かは `visibilityState` では分からない**：Claude in Chrome のタブグループのタブは、裏にあっても `visible` を返すことがある。`requestAnimationFrame` の1秒あたりの回数（前面は約60、裏は約30）で見分ける。UI Automation でタブを選ぶときは、Claude in Chrome がタブを作った直後だと、そのタブがまだ選ばれていないことがある
- **「デバッグを開始しました」の帯が消えると、ページの位置がずれる**：画面の座標でクリックするときは、直前に撮った画面で位置を確かめる
- **SSO 切れ（GUARD-004）は、DUET 側の Shibboleth のログインだけを切って作れる**：次の操作は、行うたびにメンテナーの明示的な許可を得てから行う。LOGOUT のあと、DUET のページで `fetch('/Shibboleth.sso/Logout', { credentials: 'include', redirect: 'manual' })` を呼ぶ。大学の SSO（ex-tic）のログインは残るので、パスワードを入れ直さずに SSO の往復を確かめられる（E-035）。ex-tic まで切れるとパスワードが要るので、利用者がいるときに行う
- **`chrome://restart` は、最後に使ったプロフィールのウィンドウしか開き直さないことがある**：Chrome の再起動と前回のタブの復元は、DUET のタブの再読み込み（GET）になり、保護が効いていなければログアウトする（E-034 では BetterDuet が有効で、GET は DUET に届かなかった）。行うたびにメンテナーの明示的な許可を得てから行う。Univ のプロフィール（`Profile 1`）は、`chrome.exe --profile-directory="Profile 1" --restore-last-session` で前回のタブごと開き直せる（E-034）。再起動のあと、Claude in Chrome は再起動の前に作ったタブグループを操作できない
- **DevTools のコンソールには、自動操作の文字入力が届かないことがある**：2026-10-19 は `SendKeys` で入力しても何も入らなかった。ページの中の値は、なるべく Claude in Chrome の JavaScript 実行で読む
- **設定画面は、ツールバーのアイコンを本物のマウスで押して開く**：Claude in Chrome は `chrome-extension://` のページを開けない。UI Automation でツールバーの「Deffica の設定」ボタンを探して押す（名前の後ろにサイトのアクセスの説明が付くことがあるので、前方一致で探す）。設定画面は OS の画面キャプチャで撮れ、スイッチも本物のクリックで切り替えられる。閉じるときは Esc
- **DUET の「戻る」の警告は `alert`**：「戻る」をオフにした画面で「戻る」を押すと出て、Claude in Chrome の JavaScript 実行が止まる。警告が出ている間は JavaScript を実行せず、OS の画面キャプチャで確かめ、本物の Enter で閉じる（E-037）
- **Claude in Chrome のタブを閉じると、グループごと外れることがある**：2026-10-19 は、SSO ポータルのタブを閉じたあと、DUET のタブで画面を移ったところでグループがなくなった。外れたタブは閉じられないので、確認が終わるまでタブを閉じないでおく
- **過去の記録（行わないこと）**：BetterDuet の開発では、`fetch` で DUET のページを GET してセッションを壊す実験をした（遮断ルールは `main_frame` しか対象にしないため、拡張機能が有効でも壊れる）。AGENTS.md は DUET のページの URL への GET を禁じているので、この実験は行わない

### DUET の見た目を測り直す

NOTICE-002 の表の値は、Claude in Chrome で DUET の画面を開き、`getComputedStyle` で次の要素を測ったものです。

- ホームの `#contents div.block`、その `h3`、`div.content`、`ul.data li`、`ul.data li a`
- 授業評価アンケートの `p.message`（説明文の枠）と `input[type=button]`（検索ボタン）
- 入力欄の `span.required`（「必須」バッジ。画像 `required_icon.png`）

## 新しい挙動を調べるとき

1. `experiments/probe` を一時的にオンにする（`tools/chrome-ext.ps1 -Action enable -Name "Deffica Probe"`）。Deffica や BetterDuet と同時に動かすと `addEventListener` の差し替えがぶつかるため、調べる内容によっては Deffica と BetterDuet の両方をオフにする
2. 調べた結果は、[platform.md](spec/services/duet/platform.md) の観察ログに `E-NNN` として、日付、手順、結果を書く。本文も更新する
3. 終わったらプローブをオフに戻す。手順 1 で Deffica や BetterDuet をオフにしたときは、元の状態に戻す
