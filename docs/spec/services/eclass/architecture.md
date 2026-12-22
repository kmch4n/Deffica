# e-class の全体の仕組み

- 状態: Accepted
- 要件 ID の接頭辞: `ECORE`
- 最終更新: 2026-12-22

e-class の各機能の仕様（`features/`）が共通して使う言葉、拡張機能の中の部品、共通の要件を定めます。全サービスに共通する土台（メッセージの振り分け、保存のキー、ページに追加する UI の名前、ルールセット、`manifest.json` の権限、設定画面の枠組み、元の拡張機能との二重動作）は [../../architecture.md](../../architecture.md) の BASE、UI、COEX の要件が決めます。この文書はそれらを言い直さず、引いて使います。e-class の目的と原則は [product.md](product.md) にあります。

この文書の要件は、BetterE-class v1.8.4 のコードの動きを書いたものです。BetterE-class の文書（`docs/BetterE-class.md`）とコードが食い違うところは、コードに合わせ、食い違いを「未決事項」の Q-ECORE-1〜Q-ECORE-8 に残しました。

## 用語

| 用語 | 意味 |
|---|---|
| いちばん上のページ | タブに開いたページそのもの（`window.top`）。フレームの中のページではないもの |
| フレーム | ページの中に別のページを開く `frame` と `iframe`。e-class の教材と小テストのページは、フレームセットの中にフレームを並べ、その中にさらにフレームを置くことがある。拡張機能は、フレームを名前（`name` 属性）で見分ける。教材の主なフレームは、目次と操作パネルの `webclass_chapter`（以下、章のフレーム）と、節の内容の `webclass_content`（以下、内容のフレーム）。小テストの主なフレームは `question`、`answer`、`button` |
| 全フレームで動く | コンテンツスクリプトが、いちばん上のページだけでなく、その中のフレームのページでも動くこと（`manifest.json` の `all_frames: true`） |
| トップページ | 科目一覧が出るページ。`/webclass/`、`/webclass/?*`、`/webclass/index.php*` の3つ |
| コースページ | 科目ごとのページ。`/webclass/course.php/*` |
| 教材のページ | 教科書の形の教材。章のフレームは `/webclass/txtbk_show_chapter.php*`、内容のフレームは `/webclass/txtbk_show_text.php*`。PDF などの資料は `/webclass/loadit.php*` のフレームに開く |
| 小テストのページ | `/webclass/qstn_frame.php*`、`/webclass/dqstn_answer.php*`、`/webclass/dqstn_button.php*`、`/webclass/dqstn_question.php*` |
| 中間ページ | 添付ファイルや資料のリンク先のうち、ファイルそのものではなく、ファイルへのリンクや埋め込み（`iframe`、`video` など）を含む HTML を返すページ。URL に `loadit.php` か `file_down.php` を含むものを中間ページとして扱う（BetterE-class の `background.js:168-170`） |
| 本物のファイルの URL | 中間ページの中のリンクや埋め込みから見つけた、ファイルそのものの URL。見つけ方は `FILE` の要件が決める |
| 設定 | 設定画面のスイッチで切り替える項目。13個ある（ECORE-001） |
| 画面の状態 | 設定ではないが、ページを開き直しても残したい状態。ピン留め科目、折りたたんだセクション、タイムラインの開閉の3つ（BASE-002 の `deffica:eclass:ui:<キー>`） |

## 部品

e-class の機能は次の部品で動きます。部品の分け方はファイルの分け方を縛りませんが、責任の境目はこの表に従います。「元のファイル」は、BetterE-class v1.8.4 で同じ役割を持つファイルです。

| 部品 | 動く場所 | 責任 | 元のファイル |
|---|---|---|---|
| 保存の係 | Service Worker | 振り分け係（BASE-001）から `eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile` を受け取る。中間ページを取りに行って本物のファイルの URL を探し、`chrome.downloads.download` で保存するか、プレビューのタブを `chrome.tabs.create` で開く。DUET の URL と、`http:` と `https:` 以外の URL は、ECORE-008 のとおり断る。保存名は ECORE-006 のとおり整える。動きの詳細は `FILE` の要件が決める | `background.js` |
| ルールセット `eclass_headers` | `declarativeNetRequest` の静的なルール | e-class の応答から `Content-Disposition` ヘッダーを取り除く2つのルール（ルールの ID 1 はレポートのページ、ID 2 はプレビューの URL）。中身は `FILE` の要件が決める。有効・無効は BASE-004 と BASE-006 のとおりで、e-class の設定では切り替えない | `rules.json`（`ruleset_1`） |
| 設定の係 | コンテンツスクリプト（全フレーム、`document_start`、e-class のスクリプトの中で最初に読み込む）、Service Worker、設定画面 | `deffica:eclass:settings` を読み、既定値で補い、変更を知らせる。書くのは設定画面だけ（ECORE-001） | `utils/settings.js` |
| 画面の状態の係 | コンテンツスクリプト | `deffica:eclass:ui:<キー>` を読み書きする（BASE-002）。キーは `pinnedCourses`、`collapsedSections`、`courseTimelineCollapsed` の3つ。どのキーをどう使うかは `TOP` と `PAGE` の要件が決める。古い版の値を移す処理は持たない | `utils/ui-state.js` |
| 共通の部品 | コンテンツスクリプト | 注入する画面で使うアイコン、教材の種類のアイコンの対応表、ボタンの部品、開閉のアニメーション、締切の取得、小テストの問題文の読み取り、HLS から MP4 への変換、同梱の mux.js、色と余白の変数（`--dfe-*`）と共通の見た目。それぞれの動きは、使う機能の要件が決める | `utils/icons.js`、`utils/material-icons.js`、`utils/controls.js`、`utils/expand-transition.js`、`utils/deadline-api.js`、`utils/quiz-text.js`、`utils/hls-mp4.js`、`vendor/mux.js/`、`bec-tokens.css`、`bec-controls.css`、`side-widgets.css`、`file-actions.css` |
| 機能のスクリプト | コンテンツスクリプト | 各機能の部品をページに足し、ページの動きを差し替える。動くページとフレームは、各機能の要件が決める | 機能ごとのファイル（[README.md](README.md) の目録） |
| お知らせ帯 | コンテンツスクリプト（いちばん上のページ） | 二重動作で e-class の機能を止めている間に、ページの上に帯を出す（COEX-003）。見た目は ECORE-007 | なし（Deffica で足す） |
| 設定画面の「e-class」のまとまり | 設定画面（UI-001） | e-class のカテゴリとスイッチを並べ（ECORE-002）、切り替えた設定を e-class のタブに伝える（ECORE-003） | `popup.html`、`popup.js`、`popup.css` |

## 共通の要件

### ECORE-001 設定の項目と既定値

- 状態: Implemented
- 優先度: 必須

e-class の設定は、`chrome.storage.local` のキー `deffica:eclass:settings` に、項目名と値を並べた1つのオブジェクトとして保存します。キーの付け方と、サービスごとに1つのキーにまとめることは BASE-002 が決めます。この要件は、キーの中身を決めます。

項目は次の13個で、どれも真偽値です。既定値は BetterE-class v1.8.4 の `utils/settings.js:8-37` のとおりです。カテゴリは ECORE-002、反映のしかたは ECORE-003 が決めます。

| 項目 | 既定値 | カテゴリ | 対象の機能（仕様ファイル） |
|---|---|---|---|
| `enableVideoAutoAdvance` | オフ（`false`） | `video` | 教材動画の連続再生（`VIDEO`） |
| `enableVideoMute` | オフ（`false`） | `video` | 教材動画のミュート再生（`VIDEO`） |
| `enableVideoMergeDownload` | オフ（`false`） | `video` | 教材の全動画の結合保存（`VIDEO`） |
| `enableDirectDownload` | オン（`true`） | `files` | 添付ファイルと PDF の保存ボタン、教材の操作パネルと目次の保存ボタン、教材動画の保存ボタン（`FILE`、`VIDEO`） |
| `enableNewTab` | オン（`true`） | `files` | レポートのファイルを新しいタブで開く（`FILE`） |
| `enableAttachmentTab` | オン（`true`） | `files` | 添付資料を新しいタブで開く（`FILE`） |
| `preventMessagePopup` | オン（`true`） | `files` | メッセージをタブで開く（`MSG`） |
| `enableDeadlineHighlight` | オン（`true`） | `top` | 締切警告の強調表示と締切課題リスト（`DUE`） |
| `hideSaturday` | オフ（`false`） | `top` | 時間割表の土曜日の非表示（`TOP`） |
| `hide67thPeriod` | オフ（`false`） | `top` | 時間割表の6・7限の非表示（`TOP`） |
| `enableTocSidebar` | オン（`true`） | `course` | コースの目次（`PAGE`） |
| `enableDarkMode` | オフ（`false`） | `appearance` | ダークモード（`LOOK`） |
| `debugMode` | オフ（`false`） | `developer` | コンソールへの詳しいログ（Q-ECORE-9） |

読み出し:

- 設定の係は、`deffica:eclass:settings` を読み、オブジェクトにない項目を上の既定値で補って返す。キーそのものがないとき（Deffica を入れた直後など）は、13個すべてが既定値になる
- 読み出しで例外が出たときは、例外を外に投げず、求められた項目の既定値を返す。機能は既定値のまま動き続ける（BetterE-class の `utils/settings.js:96-105` と同じ）
- 元の拡張機能の保存データは読まない（BASE-002）。BetterE-class の `betterEclass_<項目>` のキー、接頭辞のない `chrome.storage.local` のキー、`chrome.storage.sync` は読まない。`chrome.storage.sync` は使わない
- `deffica:eclass:settings` の値がオブジェクトでないとき（配列、`null`、文字列など）は、項目がないものとして読み、13個すべてを既定値にする
- オブジェクトにある項目は、値が真偽値でなくても、そのまま返す（BetterE-class の `utils/settings.js:74-75` と同じ）。値を書くのは設定画面だけで、設定画面は真偽値だけを書く

書き込み:

- `deffica:eclass:settings` を書くのは設定画面だけにする。コンテンツスクリプトと Service Worker は読むだけにする
- 設定画面は、スイッチを切り替えるたびに、その時点で保存されている値を読み、切り替えた項目だけを変えたオブジェクトを書く。ほかの項目の値は変えない。保存の失敗の知らせ方は UI-002 が決める
- 書き込みの前の読み出しに失敗したときは、何も書かずに、保存の失敗として扱う（UI-002）

変更の知らせ:

- 設定の係は、`chrome.storage.onChanged` のうち、`local` の `deffica:eclass:settings` の変更だけを受ける（BASE-006）。変更の前と後のオブジェクトを項目ごとに比べ、値が変わった項目だけを、項目ごとの前の値と後の値として、登録した処理に渡す。変わった項目がなければ、処理を呼ばない
- ほかのキー（`deffica:duet:settings`、`deffica:eclass:ui:` で始まるキーなど）の変更と、`local` 以外の変更では、処理を呼ばない
- 前と後の値は、上の13個の項目だけを、保存されている値のまま（既定値で補わずに）比べる。値がオブジェクトでないときは、項目がないものとして比べる。項目がないときの値は `undefined` として渡す（BetterE-class で、項目ごとのキーがなかったときと同じ）

受け入れ条件:
- 設定の係のテストで、`chrome.storage.local` が空の状態で13個の項目を読むと、上の表の既定値がそのまま返る
- 同じテストで、`deffica:eclass:settings` に `{ "enableDarkMode": true }` だけを置いて読むと、`enableDarkMode` が `true` で、ほかの12個は既定値になる
- 同じテストで、`chrome.storage.local.get` が例外を投げるようにして読むと、例外は外に出ず、13個の既定値が返る
- 同じテストで、`chrome.storage.local` に `betterEclass_enableDarkMode: true` と `enableDarkMode: true` を置き、`chrome.storage.sync` に `enableDarkMode: true` を置いて読むと、`enableDarkMode` は `false` である。`chrome.storage.sync` は1回も呼ばれない
- 同じテストで、`deffica:eclass:settings` が `{ "hideSaturday": false, "enableDarkMode": false }` から `{ "hideSaturday": true, "enableDarkMode": false }` に変わったという変更を渡すと、登録した処理が1回呼ばれ、渡されるのは `hideSaturday`（前の値 `false`、後の値 `true`）だけである。`deffica:duet:settings` だけの変更と、`session` の変更では、処理は呼ばれない
- 設定画面のテストで、`deffica:eclass:settings` に `{ "enableDarkMode": true }` を置いた状態で `hideSaturday` のスイッチをオンにすると、書かれたオブジェクトの `hideSaturday` が `true`、`enableDarkMode` が `true` のままである
- `extension/` のコードを検索すると、`chrome.storage.sync` の呼び出しがなく、`betterEclass_` で始まる文字列がない

確認方法: `node --test tests/*.test.js`。
- `tests/eclass-settings.test.js`：「ECORE-001: an empty storage gives the thirteen defaults」（条件1）、「ECORE-001: one stored item is used and the other twelve are defaults」（条件2）、「ECORE-001: a failing read returns the defaults and does not throw」（条件3）、「ECORE-001, BASE-002: the originals' keys and chrome.storage.sync are not read」（条件4）、「ECORE-001: a change passes only the items that changed」「ECORE-001: other keys, other areas and unchanged items do not call back」（条件5）、「ECORE-001: extension/ has no storage.sync call and no betterEclass_ string」（条件7）
- `tests/eclass-popup-settings.test.js`「ECORE-001: toggling hideSaturday keeps the stored enableDarkMode」（条件6）
- 読み出しと書き込みの箇条書き：`tests/eclass-settings.test.js`「ECORE-001: a stored value of the wrong shape reads as the defaults」「ECORE-001: a missing old value is passed as undefined」「ECORE-001: a failed read or write is reported and a failed read writes nothing」

### ECORE-002 設定画面の「e-class」のまとまり

- 状態: Implemented
- 優先度: 必須

Deffica の設定画面の「e-class」の見出しの下に並べる、カテゴリと、カテゴリごとのスイッチを決めます。設定画面の枠組み（見出しの並べ方、見た目、検索、キーボード操作、保存に失敗したときの知らせ方、最後に開いたカテゴリの記憶）は UI-001〜UI-005 が決めます。この要件は、e-class が UI-001 の枠組みに渡す中身だけを決めます。

- 左の列の見出しは「e-class」（UI-001）。その下に、次の6つのカテゴリをこの順に置く。識別子、名前、1行の説明、スイッチの順は、BetterE-class v1.8.4 の `popup.html:33-240` のとおりである

| カテゴリの識別子（`data-category`） | カテゴリの名前 | 右の列の1行の説明 | 並べるスイッチ（この順） |
|---|---|---|---|
| `video` | 動画 | 教材ページの動画の再生と保存 | `enableVideoAutoAdvance`、`enableVideoMute`、`enableVideoMergeDownload` |
| `files` | ファイル・リンク | レポートや添付ファイル、メッセージの開き方と保存 | `enableDirectDownload`、`enableNewTab`、`enableAttachmentTab`、`preventMessagePopup` |
| `top` | トップページ | 科目一覧の締切と時間割表の表示 | `enableDeadlineHighlight`、`hideSaturday`、`hide67thPeriod` |
| `course` | コース | 各科目のコースページの表示 | `enableTocSidebar` |
| `appearance` | 外観 | e-class 全体の見た目 | `enableDarkMode` |
| `developer` | 開発者向け | 不具合を調べるときの設定 | `debugMode` |

- UI-001 が挙げる e-class のカテゴリ（動画、ファイル・リンク、トップページ、コース、外観、開発者向け）は、この表と一致する。カテゴリの識別子は、DUET のカテゴリの識別子（DUET の SET-001 の `protection`、`links`）と重ならない
- カテゴリの識別子は、UI-001 の `data-category` と、UI-005 が `deffica:base:popupCategory` に覚える値に、そのまま使う
- スイッチの識別子は、ECORE-001 の項目名と同じにする
- スイッチの名前、説明、補足（再読み込みの注意など）は、対象の機能の仕様ファイルが決める。どの機能にも属さない `debugMode` だけは、この要件で決める。名前は「デバッグモード」、説明は「コンソールに詳細なデバッグ情報を表示します」（BetterE-class の `popup.html:234-235` のとおり）で、補足はない（Q-ECORE-9 の決定、選択肢 A）
- 二重動作で e-class の機能を止めている間に「e-class」の下のカテゴリに出す文は、COEX-003 が決める

受け入れ条件:
- 設定画面を開くと、左の列の「e-class」の見出しの下に「動画」「ファイル・リンク」「トップページ」「コース」「外観」「開発者向け」がこの順に並び、この6つはほかの見出しの下にない
- テストで、設定画面の HTML の「e-class」の下のカテゴリの `data-category` が、`video`、`files`、`top`、`course`、`appearance`、`developer` の順で、各カテゴリに上の表のスイッチだけが、表の順で並ぶ
- テストで、6つのカテゴリの名前と1行の説明、`debugMode` のスイッチの名前と説明が、上の表と箇条書きの文言と1文字も違わない
- 設定画面で「外観」を選んで閉じ、開き直すと「外観」が選ばれていて、設定画面の `localStorage` の `deffica:base:popupCategory` の値が `appearance` である

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト：`tests/popup.test.js`「UI-001: one popup page, and every category is under one service heading」（条件1）。`tests/eclass-popup-settings.test.js`「ECORE-002: the e-class categories, in order, with their switches in order」（条件2）、「ECORE-002: category names, summaries and the debugMode texts are exact」（条件3）、「ECORE-002: the stored category appearance is restored」（条件4）
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：「e-class」の見出しの下に6つのカテゴリが順に並び、名前、1行の説明、スイッチと順が仕様の表と一致した。「外観」を選んで開き直すと「外観」が選ばれ、`deffica:base:popupCategory` は `appearance` だった

### ECORE-003 設定の変更を e-class のタブに伝える

- 状態: Implemented
- 優先度: 必須

設定画面でスイッチを切り替えたあと、開いている e-class のタブにどう反映するかを、項目ごとに決めます。設定画面の側の規則（再読み込みは e-class のタブに限る、DUET のタブには触れない、`tabs` 権限を使わない）は UI-003 が決めます。対応は BetterE-class v1.8.4 の `popup.js:37-47`（`applySettingChange`）のとおりです。

| 反映のしかた | 対象のタブ（`chrome.tabs.query` の `url`） | 項目 |
|---|---|---|
| タブを再読み込みする | `*://eclass.doshisha.ac.jp/*` | `enableNewTab`、`enableAttachmentTab`、`enableDirectDownload`、`preventMessagePopup`、`enableDeadlineHighlight` |
| タブを再読み込みする | `*://eclass.doshisha.ac.jp/webclass/course.php*` | `enableTocSidebar` |
| メッセージ `eclass:darkModeSettingChanged` を送る | `*://eclass.doshisha.ac.jp/*` | `enableDarkMode` |
| メッセージ `eclass:scheduleSettingsChanged` を送る | `*://eclass.doshisha.ac.jp/webclass/*` | `hideSaturday`、`hide67thPeriod` |
| 設定画面は何もしない。ページのスクリプトが、ECORE-001 の変更の知らせを受けて反映する | なし | `enableVideoAutoAdvance`、`enableVideoMute`、`enableVideoMergeDownload`、`debugMode` |

- 再読み込みとメッセージの送信は、保存に成功したあとにだけ行う。保存に失敗したときは、どのタブにも何もしない
- メッセージの中身は ECORE-004 のとおり。送るときは、保存し直した設定を読み直して入れる
- メッセージを受け取るスクリプトがないタブ（e-class のログインのページなど）へ送って失敗しても、設定画面にエラーを出さず、ほかのタブへの送信を続ける（BetterE-class の `popup.js:239-252`）
- 二重動作で e-class の機能を止めている間は、どの項目でも、再読み込みもメッセージの送信もしない（COEX-003、UI-003）
- 対象のタブの `url` の指定は、どれも `*://eclass.doshisha.ac.jp/*` の中に収まる。DUET のタブには触れない（e-class の P-3）
- 再読み込みする項目のスイッチの補足には、再読み込みが起きることを書く（UI-003）。文言は各機能の仕様ファイルが決める

受け入れ条件:
- 次の条件は、どれも元の拡張機能が有効になっていない状態（COEX-001 の `deffica:base:coex` が両方とも `"absent"`）で確かめる
- 設定画面のテストで、`enableNewTab` のスイッチを切り替えると、`chrome.tabs.query` が `{ url: "*://eclass.doshisha.ac.jp/*" }` で1回呼ばれ、その結果のタブそれぞれに `chrome.tabs.reload` が1回ずつ呼ばれる
- 同じテストで、`enableTocSidebar` を切り替えると、`chrome.tabs.query` の `url` は `*://eclass.doshisha.ac.jp/webclass/course.php*` である
- 同じテストで、`enableDarkMode` をオンにすると、`*://eclass.doshisha.ac.jp/*` のタブそれぞれに `{ type: "eclass:darkModeSettingChanged", settings: { enableDarkMode: true } }` が送られ、`chrome.tabs.reload` は呼ばれない
- 同じテストで、`hideSaturday` をオンにすると、`*://eclass.doshisha.ac.jp/webclass/*` のタブそれぞれに `{ type: "eclass:scheduleSettingsChanged", settings: { hideSaturday: true, hide67thPeriod: false } }` が送られる（`hide67thPeriod` は既定値のまま）
- 同じテストで、`enableVideoMute` と `debugMode` を切り替えると、`chrome.tabs.query`、`chrome.tabs.reload`、`chrome.tabs.sendMessage` はどれも呼ばれない
- 同じテストで、`chrome.storage.local.set` を失敗させてから `enableNewTab` を切り替えると、`chrome.tabs.reload` は呼ばれない
- 同じテストで、`chrome.tabs.sendMessage` が1つ目のタブで失敗するようにして `enableDarkMode` を切り替えると、2つ目のタブにも送られ、設定画面にエラーの文は出ない

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/eclass-popup-settings.test.js`。元の拡張機能がない状態は、見立ての `deffica:base:coex` で作る）：「ECORE-003: enableNewTab reloads every e-class tab once」「ECORE-003: enableTocSidebar reloads course pages only」「ECORE-003: enableDarkMode sends the dark mode message and reloads nothing」「ECORE-003: hideSaturday sends both schedule values」「ECORE-003, VIDEO-001: the video switches and debugMode touch no tab」「ECORE-003: a failed save reaches no tab」「ECORE-003: a failed message does not stop the next one or show an error」、ほかの再読み込みの項目は「ECORE-003: the five reload items reload e-class tabs only」
- 二重動作のときのテスト（同じファイル）：「ECORE-003: nothing reaches the tabs while BetterE-class is enabled」「ECORE-003: an unknown or missing detection result does not stop it」「ECORE-003: a failed detection read does not stop it」
- 手動確認はメンテナー自身のプロファイル（入っている BetterDuet はオンのまま）で行った。元の拡張機能が両方オフの状態ではない。e-class にはログインしておらず、e-class の2つのタブは `/webclass/login.php` だった。再読み込みは、ページに付けた印が消えるかで見た
  - BetterE-class をオフにして「レポートを新しいタブで開く」を切り替えると、e-class の2つのタブが再読み込みされ、DUET の `/deffica-landing` のタブは再読み込みされなかった。そのあと元に戻した。ダークモードのオンとオフ、DUET の各スイッチの切り替えでは、どのタブも再読み込みされなかった。`chrome://extensions` の Deffica にエラーはなかった
  - BetterE-class をオンにして「レポートを新しいタブで開く」を切り替えると、スイッチは切り替わり、e-class の2つのタブも DUET のタブも再読み込みされなかった。そのあと元に戻した。このとき、検知の結果と保存した値は読んでいない
- メッセージが受け手に届くことは、2026-12-19 の段階 5a の確認で確かめた（UI-003）

### ECORE-004 e-class のメッセージ

- 状態: Implemented
- 優先度: 必須

e-class が `chrome.runtime.sendMessage` と `chrome.tabs.sendMessage` で送るメッセージは、次の5つだけです。名前は BetterE-class の名前に `eclass:` を付けたもので、振り分けの規則は BASE-001 が決めます（Q-BASE-5 の決定）。ページの中のフレームどうしの `postMessage` は、このメッセージに含めず、ECORE-005 が決めます。

| `type` | 送る側 → 受ける側 | 中身 | 応答 |
|---|---|---|---|
| `eclass:downloadDirect` | 保存のボタンのスクリプト → Service Worker の保存の係 | `url`（文字列）、`filename`（文字列。省いてもよい）、`rejectStreamManifest`（真偽値。教材の操作パネルだけが `true` を付ける） | 保存を始めたら `{ success: true, downloadId }`、失敗したら `{ error: <文> }`、`rejectStreamManifest` が `true` で本物のファイルの URL が動画の配信（`.m3u8`）なら `{ streamOnly: true }` |
| `eclass:downloadWithDialog` | 同上 | 同上 | 同上。保存先を選ぶ画面を出して保存する（`saveAs: true`） |
| `eclass:previewFile` | 保存のボタンのスクリプト → Service Worker の保存の係 | `url`、`filename` | タブを開いたら `{ success: true, tabId }`、失敗したら `{ error: <文> }` |
| `eclass:darkModeSettingChanged` | 設定画面 → e-class のタブのコンテンツスクリプト | `settings: { enableDarkMode }` | なし |
| `eclass:scheduleSettingsChanged` | 設定画面 → e-class のタブのコンテンツスクリプト | `settings: { hideSaturday, hide67thPeriod }` | なし |

- 保存の係は、上の3つの `type` を、振り分け係に受け付ける一覧として登録する（BASE-001）。3つとも非同期で応答する。保存とプレビューの動き（中間ページの扱い、プレビューの URL、応答の文言）は `FILE` の要件が決める
- 下の2つは Service Worker を通らない。受けるのは e-class のタブのコンテンツスクリプト（ダークモードと時間割の表示の調整）で、`type` がちょうど一致するものだけを扱い、ほかの `type` は無視する。受けたあとの動きは `LOOK` と `TOP` の要件が決める
- 接頭辞のない BetterE-class の名前（`downloadDirect`、`darkModeSettingChanged` など）は送らず、受けても扱わない
- `filename` は、保存の係が `chrome.downloads.download` に渡す前に ECORE-006 のとおり整える
- 保存の係は、上の3つの `type` の `url` と、中間ページから見つけた本物のファイルの URL を、ECORE-008 のとおり確かめる。ホストが DUET の URL と、`http:` と `https:` 以外の URL には、取りに行かず、保存もプレビューもせず、ECORE-008 の文で `{ error: <文> }` を返す

受け入れ条件:
- 振り分け係のテストで、e-class の処理を登録した状態で `eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile` を渡すと、どれも e-class の処理が1回呼ばれ、受け口が `true` を返し、処理の応答が送り元に届く
- 同じテストで、`downloadDirect`（接頭辞なし）と `eclass:darkModeSettingChanged` を渡すと、e-class の処理は呼ばれない（`eclass:darkModeSettingChanged` は Service Worker 宛てではないため、一覧に登録しない）
- ダークモードのスクリプトのテストで、`{ type: "eclass:darkModeSettingChanged", settings: { enableDarkMode: true } }` を受けると反映し、`{ type: "darkModeSettingChanged", settings: { enableDarkMode: true } }` を受けても何もしない
- `extension/` の e-class のコードを検索すると、`chrome.runtime.sendMessage` と `chrome.tabs.sendMessage` に渡す `type` は、上の表の5つのどれかである

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-background.test.js`、`tests/service-worker.test.js`）：`ECORE-004` の名前を持つテスト
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：教材の操作パネルの「保存」「保存先」「表示」と、目次の行のダウンロードのボタンで、保存の係が保存またはタブに表示した

### ECORE-005 フレームと `postMessage`

- 状態: Implemented
- 優先度: 必須

e-class の教材と小テストの機能は、フレームをまたいで部品を連携させます（e-class の P-2）。この要件は、フレームの探し方、`postMessage` の送り方と受け方、メッセージの名前を決めます。どのフレームがどのメッセージを送るかは、各機能の要件が決めます。

メッセージの形と名前:

- この節の名前の付け方は、すべてのメッセージに印を付け、`betterEclass_` を外す。Q-ECORE-13 の決定（選択肢 B）で、理由は Q-ECORE-13 にある
- ページの中の `postMessage` で送る本文は、`{ source: "__deffica_eclass", type: <名前>, ... }` の形にする。`source` の値 `__deffica_eclass` は、BetterE-class の印 `source: "better-eclass"`（BetterE-class の `quiz-export-all.js:225`、`quiz-export-controller.js:688`）に当たる Deffica の印で、DUET の印 `__deffica_duet`（DUET の Q-CORE-3 の決定）と対になる
- BetterE-class で `source` を付けていなかったメッセージにも、同じ印を付ける。`postMessage` はページと、同じページで動くほかの拡張機能（BetterE-class を含む）にも届くため、印で Deffica のメッセージを見分ける
- `type` の名前は次の表のとおりにする。BetterE-class の名前から `betterEclass_` を外したもので、BetterE-class の受け手とは名前が一致しない

| BetterE-class の `type` | Deffica の `type` | 使う機能 |
|---|---|---|
| `betterEclass_pdfUrl` | `pdfUrl` | 教材の操作パネル（`FILE`） |
| `betterEclass_quizPdfUrl` | `quizPdfUrl` | 小テストの PDF の保存ボタン（`FILE`） |
| `betterEclass_videoReady`、`betterEclass_videoEnded`、`betterEclass_videoPlay`、`betterEclass_videoMuteState`、`betterEclass_videoMuteSync` | `videoReady`、`videoEnded`、`videoPlay`、`videoMuteState`、`videoMuteSync` | 教材動画の連続再生とミュート（`VIDEO`） |
| `quiz-export-ui-ready`、`quiz-export-controller-ready`（`source: "better-eclass"` 付き） | `quiz-export-ui-ready`、`quiz-export-controller-ready` | 小テストの全てコピー・全て出力（`QUIZ`） |

受け取り:

- 受け取る側は、最初に `event.origin` が自分のページのオリジンか `https://eclass.doshisha.ac.jp` のどちらかであることを確かめ、そうでなければ何もしない（BetterE-class の `attachment-opener.js:58`、`textbook-chapter-buttons.js:381`）
- 次に、本文の `source` が `__deffica_eclass` で、`type` が自分の受ける名前であることを確かめ、そうでなければ何もしない
- 機能の要件は、これより狭く決めてよい。BetterE-class では、連続再生は自分のページのオリジンだけを受け、さらに `event.source` が相手のフレームであることを確かめる（`textbook-video-autoplay.js:126-128`）。小テストの書き出しは、自分のページのオリジンだけを受ける（`quiz-export-all.js:241`、`quiz-export-controller.js:681`）。これらの確かめ方は、各機能の要件にそのまま残す

送り方:

- 送り先のオリジン（`postMessage` の第2引数）は、BetterE-class のとおりにする。連続再生と小テストの書き出しは、自分のページのオリジンを指定する。`pdfUrl` と `quizPdfUrl` は `"*"` を指定している（`attachment-opener.js:101`、`textbook-loadit-extractor.js:98`、`:154`）。Q-ECORE-11 の決定のとおり、移植では `"*"` を残す。e-class の実際のページで `http` と `https` が混ざらないことを確かめたら、`pdfUrl` と `quizPdfUrl` も自分のページのオリジンを指定する形に、この要件を書き直す

フレームの探し方:

- 相手のフレームは、名前（`name`）で探す。重なりの深さを1段と決めつけない。BetterE-class は、親のフレームの子、いちばん上のページの子、そこからたどれる入れ子のフレームの順に探している。どこまで深く探すかは、各機能の要件が決める
- 別のオリジンのフレームに触れて例外が出たら、そのフレームを飛ばして探し続ける。例外を外に投げない
- 見つからなければ何もしない（G-2）。利用者にエラーを出さず、e-class 本来の表示のままにする
- 同じオリジンのフレームの `document` を直接読む機能（小テストのコピーと書き出し）も、読めないときは何もしない

ページに置く名前:

- フレームをまたいで使う、コンテンツスクリプトの中の変数の名前（BetterE-class の `__betterEclassQuizExportController`、`__betterEclassQuizExportUI`）は、BetterE-class の名前を含まない名前にする。具体的な名前は実装で決めてよい。ページに追加する要素の名前（クラス、ID、`data-` 属性）は BASE-003 に従う

受け入れ条件:
- 受け取りのテストで、`origin` が `https://example.com` で本文が `{ source: "__deffica_eclass", type: "pdfUrl", url: "https://eclass.doshisha.ac.jp/webclass/data/〇〇演習.pdf" }` のメッセージを渡すと、何もしない。`origin` を `https://eclass.doshisha.ac.jp` にすると、受け取った URL を使う
- 同じテストで、`origin` が `https://eclass.doshisha.ac.jp` で本文が `{ type: "betterEclass_pdfUrl", url: … }`（BetterE-class の形）のメッセージを渡すと、何もしない
- フレームを探す処理のテストで、目的の名前のフレームがいちばん上のページから2段下にある見立てのフレームの木を渡すと、そのフレームが見つかる。途中のフレームが触れると例外を投げる木では、そのフレームを飛ばして探し続け、例外は外に出ない。目的の名前のフレームがない木では、何も見つからず、例外も出ない
- `extension/` のコードを検索すると、`better-eclass`、`betterEclass_`、`__betterEclass` の文字列がない
- 実際の e-class で、PDF の節がある教材を開き、操作パネルの「保存」を押すと、その節の PDF が保存される
- 小テストの全て出力のテストで、小テストのフレームを見立てたページ（`qstn_frame.php` の役のページの中に `question`、`answer`、`button` のフレームを2段に重ねたもの）を使う。`button` のフレームから印付きの `quiz-export-ui-ready` を送ると、集める処理の状態が `button` のフレームの表示に映る（集める処理は `quiz-export-controller-ready` を返さない）。印のない同じ `type` を送っても、表示は変わらない
- 実際の e-class の小テストで「全て出力」を押す確かめは、問題を順に表示する操作が解答を保存することがあるため、メンテナーがその回の確かめのために使ってよいと認めた小テスト（採点されない練習用の小テストなど）だけで行う。認められた小テストがないときは、上の見立てのページでのテストだけにし、実際の e-class では確かめていないと記録する

確認方法: 次のテストと手動の確認。段階 5b の分は、次のとおり。

- テスト（`tests/eclass-quiz.test.js`）：「ECORE-005: a marked quiz-export-ui-ready shows the state on the button frame without a reply」
- テスト（`tests/eclass-video.test.js`）：「ECORE-005: the video frames find each other two levels down, past frames that throw」
- 小テストと教材のフレームは、段階 5b では実際の e-class で確かめていない

段階 5c の分は、次のとおり。

- テスト（`tests/eclass-textbook-panel.test.js`）：`ECORE-005` の名前を持つテスト
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：PDF の節がある教材の操作パネルの「保存」で、大きさが0でない PDF が1つ増えた
- 未確認：保存したファイルが、選んでいる節の PDF であること（ファイルは開いていない）
- 未確認：小テストの `quizPdfUrl`（FILE-006）と「全て出力」

### ECORE-006 保存名を整える

- 状態: Implemented
- 優先度: 必須

保存の係は、`eclass:downloadDirect` と `eclass:downloadWithDialog` で受け取った `filename` を、`chrome.downloads.download` に渡す前に整えます。`chrome.downloads` は、Windows で使えない文字や名前を含む保存名を「Invalid filename」で断るためです。手順は BetterE-class v1.8.4 の `background.js:185-209`（`sanitizeDownloadFilename`）のとおりです。

次の順に整えます。

1. `filename` が文字列でなければ、保存名を渡さない（Chrome が URL から名前を決める）
2. `\`、`/`、`:`、`*`、`?`、`"`、`<`、`>`、`|` と、制御文字（U+0000〜U+001F と U+007F）を、1文字ずつ `_` に置き換える
3. 続いた空白を、半角の空白1つにまとめる
4. 先頭と末尾の空白とドット（`.`）を取り除く
5. 200文字を超えていたら、末尾の拡張子（`.` と1〜8文字の英数字）を残して、全体が200文字になるように前の部分を切る。切った部分の末尾に空白かドットが残ったら取り除き、拡張子をつなぐ
6. 名前が、大文字と小文字を区別せずに `con`、`prn`、`aux`、`nul`、`com1`〜`com9`、`lpt1`〜`lpt9` のどれかで始まり、その直後が `.` か名前の終わりなら、先頭に `_` を付ける
7. 何も残らなければ、保存名を渡さない

- この手順は、`chrome.downloads.download` に渡す保存名だけに使う。コンテンツスクリプトがリンクの `download` 属性で保存するもの（添付ファイルの「ダウンロード」でファイルを直接取りに行く場合、小テストの書き出し、教材動画の保存）は、ブラウザが保存名を整えるので、この手順の対象にしない。それらの保存名の決め方は、各機能の要件が決める
- 整えた結果で保存が断られたときは、ECORE-004 のとおり `{ error: <文> }` を返す

受け入れ条件:
- 保存名を整える処理のテストで、次の入力が、それぞれ右の結果になる
  - `〇〇演習: 第1回?.pdf` → `〇〇演習_ 第1回_.pdf`
  - `  .資料.pdf. ` → `資料.pdf`
  - `第1回\t資料\n.pdf`（タブと改行を含む） → `第1回_資料_.pdf`
  - `〇〇   演習.pdf`（空白が3つ） → `〇〇 演習.pdf`
  - `CON.txt` → `_CON.txt`、`com1` → `_com1`、`console.txt` → `console.txt`（変えない）
  - `a` を246個並べたあとに `.pdf` を付けた250文字の名前 → `a` が196個と `.pdf` の200文字
  - `...` → 保存名なし
  - `null`、数値の `1` → 保存名なし
- 保存の係のテストで、`{ type: "eclass:downloadDirect", url: "https://eclass.doshisha.ac.jp/webclass/data/〇〇演習.pdf", filename: "〇〇演習: 第1回?.pdf" }` を渡すと、`chrome.downloads.download` に `filename: "〇〇演習_ 第1回_.pdf"` と `saveAs: false` が渡る。`filename: "..."` を渡すと、`chrome.downloads.download` の引数に `filename` がない

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-background.test.js`）：`ECORE-006` の名前を持つテスト
- 実際の e-class では確かめていない

### ECORE-007 e-class のお知らせ帯の見た目

- 状態: Implemented
- 優先度: 必須

二重動作で e-class の機能を止めている間に出すお知らせ帯（COEX-003）の見た目を決めます。帯を出す場所、要素の ID `dfe-notice`、見出し、`role="status"`、「×」で閉じられること、e-class の操作を隠さないことは COEX-003 が、文言（NOTICE-COEX-2）は COEX-005 が決めます。この要件は、それ以外の見た目を決めます。

帯は、e-class の画面の一部に見えるようにします。BetterE-class が注入する画面を e-class にそろえた色と余白の値（BetterE-class の `bec-tokens.css:7-51` の明るい配色）を、名前を `--bec-` から `--dfe-` に変えて、e-class 用の変数として持ち（BASE-003）、帯はその変数だけを参照します。

| 部分 | 見た目 | 変数と値（`bec-tokens.css` の値） |
|---|---|---|
| 帯の外枠 | `body` の先頭に置く、ページの流れの中のブロック（`position: fixed` などで重ねない）。左に太い線を引いた枠 | 背景 `--dfe-color-paper-2`（`oklch(97% 0.004 253)`）、枠線 1px `--dfe-color-rule`（`oklch(89.8% 0.004 253)`）、左の線 4px `--dfe-color-accent`（`oklch(50.5% 0.146 253)`）、角丸 `--dfe-radius-panel`（4px）、内側の余白 `--dfe-space-sm` `--dfe-space-md`（8px 12px） |
| 見出し | 「Deffica からのお知らせ」。太字 | 文字 `--dfe-color-ink`（`oklch(32% 0.01 253)`）、大きさ `--dfe-text-md`（13px） |
| 本文 | NOTICE-COEX-2 の文 | 文字 `--dfe-color-ink`、大きさ `--dfe-text-md`（13px）。書体はページから引き継ぐ |
| 「×」 | 帯の右端の `<button type="button">`。`aria-label` は「お知らせを閉じる」 | 文字 `--dfe-color-muted`（`oklch(51% 0.01 253)`）、背景なし。キーボードのフォーカスでは 2px の輪郭線 `--dfe-color-focus`（`oklch(50.5% 0.146 253)`） |

- e-class の帯の種類は「情報」だけにする。NOTICE-COEX-2 の種類は「情報」で、COEX-003 のとおり `role="status"` にする。DUET の「注意」のバッジは付けない
- 帯の CSS には、色の値を直接書かず、`--dfe-` の変数だけを参照する。変数の定義は、帯の要素（`#dfe-notice`）か、`dfe-` で始まるクラスを条件にした指定の中に置く（COEX-003 の CSS の条件）
- 文字の色と背景の色は、帯の要素に自分で指定し、ページから引き継がない。ページの文字色が変わっても、帯の本文の文字と背景のコントラストは 4.5:1 以上に保つ
- 帯を出すのは、Deffica の e-class の機能を止めている間だけなので、Deffica のダークモード（`LOOK`）が同時に効くことはない。帯は明るい配色だけを持つ
- e-class のクラス名（`.alert` など）は使わない。e-class と BetterE-class の CSS が `dfe-` のクラスに当たらないようにするためである

受け入れ条件:
- Chrome で BetterE-class と Deffica を両方有効にして e-class のトップページを開くと、ページの最上部に帯が1つ出て、左に青い線、薄い灰色の背景、太字の「Deffica からのお知らせ」、NOTICE-COEX-2 の文、右端の「×」が並ぶ。帯の下に e-class のヘッダーが続き、帯に重なって隠れる e-class の要素はない
- 同じ状態で DevTools を開くと、帯の要素の計算済みの `position` が `static` か `relative` で、背景色が `oklch(97% 0.004 253)`、本文の文字の大きさが 13px である
- テストで、帯の CSS の色の指定（`color`、`background`、`background-color`、`border-color`、`outline-color` など）が、`--dfe-` の変数の定義の行を除いて、すべて `var(--dfe-` で始まる
- 帯の「×」に Tab キーで移ると、輪郭線が見える
- テストで、帯の本文の文字色 `oklch(32% 0.01 253)` と背景色 `oklch(97% 0.004 253)` のコントラスト比が 4.5:1 以上である

確認方法: 段階 5d のテストの分は、次のとおり。

- テスト（`tests/eclass-notice.test.js`）：「ECORE-007: outside variable definitions every colour of the banner is a --dfe- variable」（条件3）、「ECORE-007: the text of the banner has a contrast of at least 4.5:1」（条件5）、「ECORE-007: the banner uses the values of the table, stays in the page flow and is light only」（CSS に書いた値が上の表と同じこと）
- 実際の e-class（2026-12-22、Chrome 159、コミット abcf6e9。BetterE-class と BetterDuet と Deffica を有効）：トップページを開くと、`body` の先頭に帯が1つ出た（条件1）。`#dfe-notice` の計算済みの値は、`position` が `static`、背景色が `oklch(0.97 0.004 253)`、左の線が 4px で `oklch(0.505 0.146 253)`、ほかの枠線が 1px、角丸が 4px、内側の余白が `8px 12px`、本文が 13px で `oklch(0.32 0.01 253)`、「×」が 24px 四方で 14px、`oklch(0.51 0.01 253)`、背景なしで、表の値と同じだった（条件2）。帯の下に e-class のヘッダーが続き、重なる要素はなかった（スクリーンショットで確かめた）。Tab キーを1回押すと「×」にフォーカスが移り、2px の実線の輪郭線が付いた（条件4）。Enter キーで帯が消えた（キーは `computer` の `key`（Chrome DevTools の入力）で送った）
- 未確認（実際の Chrome）：BetterE-class のダークモードをオンにしたときの「×」の色、PDF や画像を直接開いたページの帯（Q-ECORE-16 の枠の外）
### ECORE-008 e-class の機能から DUET へリクエストを送らない

- 状態: Implemented
- 優先度: 必須

Deffica の `manifest.json` は、DUET のホストの権限（`*://duet.doshisha.ac.jp/*`）も持ちます（BASE-005）。そのため、e-class の機能が DUET の URL を取りに行くと、DUET のセッションの Cookie が付いた GET が DUET に届きます。DUET は、現在の画面に合わない GET を1回でも受けると、すべてのタブでログアウトすることがあります（DUET の [platform.md](../duet/platform.md)）。BetterE-class 単体では DUET のホストの権限がなかったので、この危険は Deffica で新しく生じるものです。e-class の教材や添付資料に DUET へのリンクがあっても、e-class の機能がそのリンク先へリクエストを送らないようにします（e-class の P-3）。

対象にする URL:

- URL を絶対の URL として解釈したときのホスト名（`new URL(...).hostname`。大文字と小文字は区別しない）が `duet.doshisha.ac.jp` のものを、DUET の URL とする。ホスト名の末尾に `.` が1つあれば、取り除いてから比べる（`duet.doshisha.ac.jp.` も DUET の URL とする）。`http` か `https` か、ポート番号、パスにはよらない
- 絶対の URL として解釈できない URL も、同じく断る。DUET の URL かどうかを決められないためである。このときの文は、下の表の DUET の文ではなく「URL を読み取れなかったため、保存もプレビューもしませんでした。」にする（表のどの場所でも同じ。文を出さない場所では出さない）
- Service Worker の保存の係は、これに加えて、スキーム（`new URL(...).protocol`）が `http:` と `https:` のどちらでもない URL も断る（Q-ECORE-15 の決定）。`view-source:https://duet.doshisha.ac.jp/…` のような URL は、ホストが空になり、上の確かめを通るためである。このときの文は「http と https 以外の URL のため、保存もプレビューもしませんでした。」にする。上の2つの確かめを先に行い、それに当たる URL には上の文を返す。表のほかの場所は、ホストの確かめのまま変えない

断る場所と、それぞれを決める要件:

| 場所 | 確かめる URL | 断ったときの動き | この規則を引く要件 |
|---|---|---|---|
| Service Worker の保存の係（`eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile`） | メッセージの `url` と、中間ページから見つけた本物のファイルの URL の両方 | `fetch`、`chrome.downloads.download`、`chrome.tabs.create` のどれも呼ばず、`{ error: "DUET の URL のため、保存もプレビューもしませんでした。" }` を返す。`http:` と `https:` 以外の URL も、同じように断る（文は上の箇条書き） | ECORE-004、`FILE` |
| コンテンツスクリプトがファイルを直接取りに行く保存（添付ファイルの「ダウンロード」で、中間ページでない URL。BetterE-class の `attachment-opener.js:412-432`） | 取りに行くファイルの URL | `fetch` を呼ばず、ボタンを失敗の状態にして、同じ文を理由として示す | `FILE` |
| 教材動画の変換（BetterE-class の `utils/hls-mp4.js:91-95`、`:140-144`） | 配信の一覧（`.m3u8`）の URL と、一覧の中から解決したすべての URL（画質ごとの一覧、映像の断片） | 一覧の中に DUET の URL が1つでもあれば、その URL を取りに行かず、変換をやめ、何も保存せず、同じ文を理由として示す。取りに行く前に、一覧から解決した URL をすべて確かめる | `VIDEO` |
| 締切課題リストの締切の取得（BetterE-class の `utils/deadline-api.js:47-63`。`credentials: "same-origin"`） | 取りに行く `score_summary_table/contents` の URL | `fetch` を呼ばず、その科目の取得を失敗として扱う（その科目は詳細のない行のまま）。利用者に文は出さない | `DUE`（DUE-004） |
| 受信箱の「すべて既読にする」のフォームの送信（BetterE-class の `message-tools.js:16-47`） | 「既読にする」の要素の `formAction`（なければフォームの `action`） | 送らず、チェックボックスもボタンも変えない。利用者に文は出さない | `MSG`（MSG-003、MSG-004） |
| e-class 自身のボタンを押させる移動。送り先はページが決める（教材の連続再生で次の節の `gopage` のボタンを押す。BetterE-class の `textbook-video-autoplay.js:163`。小テストの問題を集めるときに問題の切り替えボタン `input[name="page_num"]` を押す。`quiz-export-controller.js:201`） | 確かめない（下の箇条書き） | — | `VIDEO`（VIDEO-005）、`QUIZ`（QUIZ-003） |

- e-class の機能が自分から始めるリクエスト（`fetch`、`XMLHttpRequest`、`chrome.downloads.download`、`chrome.tabs.create`、保存のためにスクリプトで押すリンク、スクリプトが送るフォーム）は、どれも DUET の URL に向けない。機能の要件で新しくリクエストを足すときも、この規則に従う。ただし、表の最後の行の、e-class 自身のボタンを押させる移動は除く
- e-class 自身のボタンを押させる移動では、Deffica は送り先の URL を渡さず、知ることもできない。押すのは、Deffica が中を読める（同じオリジンの）e-class のフレームの中にある e-class 自身のボタンだけで、押すと e-class のページのスクリプト（`gopage`、`setpage`）が、そのフレームを次の節や次の問題へ移す。送り先は、利用者が同じボタンを押したときと同じで、e-class が決める。Deffica が DUET の URL を選ぶことはないので、この要件の確かめの対象にしない。e-class のスクリプトが DUET へ送る場合と、送ったあとのリダイレクトは防げない。この残りの危険は、BetterE-class と同じく受け入れる（Q-ECORE-14 に書いてある）。小テストの問題の切り替えは、e-class が表示中の問題の解答を保存することがある（QUIZ-003）
- 利用者がページのリンクを自分で押して開く移動は、この要件の対象にしない。`target="_blank"` を付けるなど、e-class のリンクの開き方を変える機能（`FILE`）も、リンク先へ Deffica から送ることはしない
- 断ったことを e-class へも DUET へも知らせない。断った URL を保存もしない（G-1）
- DUET 以外のホストは BetterE-class のとおりに扱い（保存の係では `http:` と `https:` の URL に限る）、中間ページを e-class だけには限らない（Q-ECORE-12 の決定、選択肢 B）
- 上の確かめは、送る前の URL の文字列だけを見る。`fetch` は既定でリダイレクトに従い、`chrome.downloads.download` と `chrome.tabs.create` もリダイレクトに従うので、e-class の URL が DUET の URL へリダイレクトすると、確かめを通ったあとで DUET に GET が届く。BetterE-class も同じ動きなので、この危険は受け入れ、Deffica では防がない。`fetch` に `redirect` の指定は付けず、`loadit.php?action=redirect` のリンクも断らない（Q-ECORE-14 の決定は 2026-12-11 のあと取り消した。改善の案は GitHub の Issue #15）

受け入れ条件:
- 保存の係のテストで、`url` が `https://duet.doshisha.ac.jp/gakusei/〇〇.pdf` の `eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile` をそれぞれ渡すと、`fetch`、`chrome.downloads.download`、`chrome.tabs.create` はどれも1回も呼ばれず、応答は `{ error: "DUET の URL のため、保存もプレビューもしませんでした。" }` である
- 同じテストで、`url` が `https://eclass.doshisha.ac.jp/webclass/loadit.php?file=〇〇演習.pdf` で、その中間ページの HTML（見立て）に `<a href="https://duet.doshisha.ac.jp/gakusei/〇〇.pdf" target="_blank">` だけがあるとき、`fetch` は中間ページへの1回だけで、`chrome.downloads.download` と `chrome.tabs.create` は呼ばれず、同じ `{ error }` が返る
- 同じテストで、`url` が `HTTP://DUET.doshisha.ac.jp:8080/x.pdf` でも、`https://duet.doshisha.ac.jp./x.pdf`（ホスト名の末尾に `.`）でも、同じ `{ error }` で断る。`url` が `〇〇.pdf`（絶対の URL でない）なら、どの呼び出しも起きず、応答は `{ error: "URL を読み取れなかったため、保存もプレビューもしませんでした。" }` である
- 同じテストで、`url` が `https://eclass.doshisha.ac.jp/webclass/data/〇〇演習.pdf` なら、断らずに `chrome.downloads.download` が1回呼ばれる
- 同じテストで、`url` が `view-source:https://duet.doshisha.ac.jp/x.pdf`、`javascript:void("x.pdf")`、`data:application/pdf,x`、`view-source:https://eclass.doshisha.ac.jp/webclass/loadit.php?file=x.pdf` のとき、どの呼び出しも起きず、応答は `{ error: "http と https 以外の URL のため、保存もプレビューもしませんでした。" }` である。中間ページの HTML に `view-source:` の DUET の `.pdf` のリンクだけがあるときは、`fetch` が中間ページへ1回呼ばれたあと、同じ `{ error }` が返る。`url` が `ftp://duet.doshisha.ac.jp/x.pdf` のときは、DUET の文を返す
- 添付ファイルの「ダウンロード」のテストで、中間ページでない DUET の URL のリンクのボタンを押すと、`fetch` は呼ばれず、ボタンが失敗の状態になり、上の文が出る
- 教材動画の変換のテストで、配信の一覧の URL が DUET の URL のとき、また e-class の一覧の中の映像の断片の1つが DUET の URL のとき、DUET の URL への `fetch` は1回も起きず、何も保存されず、上の文が出る

確認方法: 次のテストで確かめた。

- 段階 5b の分：テスト（`tests/eclass-duet-guard.test.js`）の `ECORE-008` の名前を持つテスト（URL の見分け方）と、テスト（`tests/eclass-message-tools.test.js`）の `MSG-004` の名前を持つテスト（受信箱の送信を断る）
- 段階 5c の分：テスト（`tests/eclass-duet-guard.test.js`、`tests/eclass-background.test.js`、`tests/eclass-attachments.test.js`、`tests/eclass-deadline-api.test.js`、`tests/eclass-deadline-fetch.test.js`、`tests/manifest.test.js`）の `ECORE-008` の名前を持つテスト。教材動画の変換の受け入れ条件は、テスト（`tests/eclass-hls-mp4.test.js`、`tests/eclass-video-download.test.js`）の `VIDEO-008` の名前を持つテストが確かめる
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、スキームの確かめを足したコード、Deffica と BetterDuet を有効、BetterE-class を無効）：使ったことのある PDF の教材で、操作パネルの「保存」は PDF を1件保存し、「表示」は `_preview=1` の付いた e-class の PDF のタブを開いた。確かめを足しても、`https:` の URL の保存とプレビューは変わらなかった
- 未確認：実際の e-class で URL を断る場面は確かめていない（DUET の URL や、`http:` と `https:` 以外の URL を持つページは探していない）

### ECORE-009 リダイレクトの先へ e-class の機能から送らない

- 状態: Deprecated
- 優先度: 必須

2026-12-12 に、メンテナーが撤回しました。この要件は、e-class の機能の `fetch` に `redirect: "manual"` を指定することと、`loadit.php?action=redirect` のリンクを断ることを決めていましたが、BetterE-class v1.8.4 にない動きを足すものでした。Deffica は BetterE-class の動きをそのまま移すので、`fetch` は BetterE-class と同じく既定のまま（リダイレクトに従う）にし、`loadit.php?action=redirect` のリンクも断りません。

残る危険は、e-class の URL が DUET の URL へリダイレクトしたとき、送る前の URL だけを見る ECORE-008 の確かめにはそれが見えないことです。この危険は、BetterE-class と同じく受け入れます。扱いを足す案は、改善の案として GitHub の [Issue #15](https://github.com/kmch4n/Deffica/issues/15) に残しています。

この ID は再利用しません。Q-ECORE-14 の決定は取り消しました（Q-ECORE-14 の末尾）。

## 確かめていないこと

| 内容 | 関係する要件 |
|---|---|
| `http` の e-class のページと `https` のフレームが混ざる場合があるか。BetterE-class の受け手が、自分のページのオリジンに加えて `https://eclass.doshisha.ac.jp` を受けている理由は、コードからは分からない | ECORE-005、Q-ECORE-11 |
| BetterE-class のダークモードがオンのとき、BetterE-class が `button` に当てる指定（`!important` 付き）で、帯の「×」の色が変わるか。変わっても本文の読みやすさには関わらないので、受け入れる | ECORE-007 |
| e-class の PDF や画像をタブに直接開いたとき、お知らせ帯がどう出るか。帯のスクリプトは e-class のすべての URL のいちばん上のページで動く | COEX-003、ECORE-007 |
| `tabs` 権限なしで、設定画面の `chrome.tabs.sendMessage` が、受け手のある e-class のタブに届くこと（Q-BASE-9 の決定）は、2026-12-19 の段階 5a の確認で確かめた（ダークモードと時間割表の切り替えが届いた）。`tabs.query`、`tabs.reload`、`index` を指定した `tabs.create` が動くことと、`sendMessage` が権限のエラーにならないことは、2026-12-13 に確かめた（[../../architecture.md](../../architecture.md) の BASE-005） | ECORE-003、ECORE-004 |

## 未決事項

Q-ECORE-1〜Q-ECORE-8 は、機能の目録（[README.md](README.md)）の「文書とコードの食い違い」の各項に1つずつ対応します。どれも、コードの動きを残すことを勧めます（[../../product.md](../../product.md) の「含める機能」のとおり、機能を減らさずに移すため）。Q-ECORE-9 と Q-ECORE-10 は、Deffica で決め直す必要がある項目です。Q-ECORE-11 と Q-ECORE-12 は、この文書を書くときにコードを読んで見つけた、e-class の P-2 と P-3 に関わる項目です。Q-ECORE-13 は、ECORE-005 で BetterE-class にない名前の付け方を案にしたものです。Q-ECORE-14 は、ECORE-008 の確かめをリダイレクトがすり抜ける問題で、`FILE` と `VIDEO` の要件を書くときに見つけました。

どれも、メンテナーが段階 1 の受け入れ（`Accepted` にするかの確認）のときに決めます。2026-12-11 に、Q-ECORE-1〜Q-ECORE-12 は勧める答えのとおりに、Q-ECORE-13 と Q-ECORE-14 は案のとおりに決まりました。各機能の仕様は、その答えで書いています。Q-ECORE-14 の決定は、2026-12-12 にメンテナーが取り消しました（Q-ECORE-14 の末尾。ECORE-009 は `Deprecated`）。Q-ECORE-15 は段階 5c の実装のレビューで足したもので、2026-12-22 にメンテナーが選択肢 A に決めました。

### Q-ECORE-1 設定のない機能と、レポートの直接閲覧

BetterE-class の文書の設定の一覧（`docs/BetterE-class.md:318-334`）は13項目で、設定画面の13個のスイッチと一致します。ただし、次の機能には設定がなく、コードでは常にオンです。文書はこの点を書いていません。

- レポートのブラウザでの直接閲覧（`rules.json:2-18` のルール ID 1。ルールセットは常に有効）、メッセージの一括既読、科目のピン留め、セクションの折りたたみ、タイムラインの開閉、E-class Top ボタン、小テストの各機能、フッターのバージョン表示、ミュート状態の引き継ぎ

特に、「レポートを新しいタブで開く」（`enableNewTab`）を切っても、`content.js:10`、`:44` が新しいタブで開くのをやめるだけで、ルール ID 1 は `Content-Disposition` を外し続けます。レポートのファイルはダウンロードにならず、ブラウザの中で表示されたままです。文書（`docs/BetterE-class.md:20`）は、直接閲覧を設定と結び付けて書いていません。

- 選択肢 A：コードのとおり、設定のない機能は常にオンにし、`eclass_headers` は `enableNewTab` と結び付けない。ルールセットの有効・無効は、二重動作だけで決まる（BASE-006）
- 選択肢 B：ルール ID 1 を `enableNewTab` に結び付ける。ルールを1つずつ止めるか、ルールセットを分ける必要があり、ルールセットごとに切り替える BASE-004 の決まりを変えることになる
- 選択肢 C：常にオンの機能に設定を足す。元の拡張機能にない新機能に当たり、[../../product.md](../../product.md) の「やらないこと」に反する

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-ECORE-2 小テストの添付ファイルの保存ボタンと「ダウンロードボタンを表示」

文書は、`enableDirectDownload`（ダウンロードボタンを表示）を「教材や添付ファイルに保存ボタンを追加」と説明しています（`docs/BetterE-class.md:325`）。コードでは、課題・小テストの添付ファイルの保存ボタン（`quiz-attachment-buttons.js`）は `debugMode` だけを読み（`quiz-attachment-buttons.js:21-25`）、この設定を切っても消えません。

- 選択肢 A：コードのとおり、課題・小テストの添付ファイルの保存ボタンは設定にかかわらず出す
- 選択肢 B：このボタンも `enableDirectDownload` に従わせる。切ったときに消えるボタンが増え、BetterE-class と動きが変わる

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-ECORE-3 保存のボタンの名前

文書は、教材の操作パネルの3つのボタンを「保存」「保存先」「表示」と書いています（`docs/BetterE-class.md:36-39`）。コードでは、教材の操作パネルはこの名前ですが（`textbook-chapter-buttons.js:397`、`:461`、`:522`）、添付ファイルと PDF の保存ボタン（`attachment-opener.js:374-378`）は「ダウンロード」「保存先を選ぶ」「プレビュー」です。

- 選択肢 A：コードのとおり、部品ごとに今の名前を残す
- 選択肢 B：どちらかの名前にそろえる。利用者に見える文字が変わる

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-ECORE-4 ピン留め科目と折りたたみの状態の保存先

文書は、ピン留め科目の保存を「ブラウザを閉じても保持される」とだけ書いています（`docs/BetterE-class.md:148`）。コードでは、保存先は `chrome.storage.local` の `betterEclass_ui_pinnedCourses` で（`pinned-courses.js:4`、`utils/ui-state.js:5`）、古い版が置いたページの `localStorage` の `betterEclassPinnedCourses` から、初回だけ移します（`pinned-courses.js:3`、`:31`、`utils/ui-state.js:17-35`）。セクションの折りたたみ（`collapsible-sections.js:3-4`、`:10`、`betterEclassCollapsedSections`）も同じです。

- 選択肢 A：コードのとおり、`chrome.storage.local` に置き、ブラウザを閉じても残す。キーは BASE-002 の `deffica:eclass:ui:pinnedCourses`、`deffica:eclass:ui:collapsedSections`。古い版から移す処理は、BASE-002 の決定（引き継ぎをしない）で移さない
- 選択肢 B：ブラウザを閉じれば消える場所（`chrome.storage.session` など）に置く。ピン留めをやり直す手間が増え、BetterE-class と動きが変わる

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-ECORE-5 折りたたむセクションの範囲

文書の「セクション折りたたみ」は、対象を「時間割表」と書いています（`docs/BetterE-class.md:197-204`）。コードは、「参加している科目」の見出し（`h3.page-header`）のあとから、次の `h2` か `h3` の手前までの要素をすべてまとめて折りたたみます（`collapsible-sections.js:123-150`）。学期のフィルターのフォームと時間割表の両方が入ります。

- 選択肢 A：コードのとおり、見出しの下の要素をまとめて折りたたむ
- 選択肢 B：時間割表だけを折りたたむ。フィルターのフォームが常に見えるようになり、BetterE-class と動きが変わる

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-ECORE-6 ダークモードが効く範囲

文書の「ダークモード」は「すべてのe-classページに適用」と書いています（`docs/BetterE-class.md:283`）。コードでは、旧いメッセージ画面（`msg_editor.php`、`msg_viewer.php`）では暗くせず、「ダークモードはメッセージページに対応していません」を5秒だけ出します（`dark-mode.js:976-981`、`:1015-1043`）。また、`all_frames` を付けていないので（`manifest.json:80-84`）、フレームの中のページは暗くなりません。

- 選択肢 A：コードのとおり、旧いメッセージ画面とフレームの中は対象外にし、旧いメッセージ画面では案内を出す
- 選択肢 B：フレームの中も暗くする。教材や小テストのフレームの見た目の確認が要り、新しい動きになる

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-ECORE-7 E-class Top ボタンを足す場所

文書の「E-classトップボタン」は「コースページの『トップへ戻る』ボタンの隣」と書いています（`docs/BetterE-class.md:289`）。コードが探すのは `button[onclick="scrollGoTop()"]` で、見つからなければ何もしません（`eclass-top-button.js:22-26`）。ボタンの文字では探しません。

- 選択肢 A：コードのとおり、`scrollGoTop()` を呼ぶボタンを探し、その隣に足す
- 選択肢 B：ボタンの文字（「Top」など）で探す。e-class の表示の言語や文字が変わると見つからなくなる

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-ECORE-8 `docs/TechNote.md` に載っていないファイル

BetterE-class の `docs/TechNote.md` には、9つの JS ファイル（`course-timeline-toggle.js`、`quiz-attachment-buttons.js`、`quiz-export-controller.js`、`textbook-panel.js`、`textbook-video-autoplay.js`、`textbook-video-download.js`、`utils/expand-transition.js`、`utils/hls-mp4.js`、`utils/ui-state.js`）が載っていません（[README.md](README.md) の「目録の作り方と読み方」）。動きの食い違いではなく、文書が古いことによる抜けです。

- 選択肢 A：Deffica の仕様は、BetterE-class のコードを元に書き、`docs/TechNote.md` は引き継がない。9つのファイルの動きも、各機能の仕様に書く
- 選択肢 B：`docs/TechNote.md` を直してから仕様を書く。BetterE-class のリポジトリは読むだけで、直さない決まり（AGENTS.md）に反する

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-ECORE-9 `debugMode` の扱い

`debugMode`（開発者向けの「デバッグモード」）は、オンにするとコンソールに詳しいログを出す設定です（`utils/settings.js:36`、`popup.html:225-240`、`docs/BetterE-class.md:334`）。Service Worker の `background.js`（`:153-166` など）と、7つのコンテンツスクリプト（`attachment-opener.js`、`dark-mode.js`、`eclass-top-button.js`、`quiz-attachment-buttons.js`、`textbook-chapter-buttons.js`、`textbook-loadit-extractor.js`、`textbook-video-autoplay.js`）が読みます。利用者に見える機能ではなく、ログはブラウザの外へ出ません。

- 選択肢 A：設定画面の「開発者向け」のカテゴリにスイッチとして残す（ECORE-001、ECORE-002）。名前と説明は BetterE-class の `popup.html:234-235` の文言（「デバッグモード」「コンソールに詳細なデバッグ情報を表示します」）を引き継ぐ。ログの中身は機能の要件で決めず、実装に任せる。切り替えてもタブは再読み込みしない（ECORE-003）
- 選択肢 B：設定画面から外し、ログはいつも出さない。不具合の報告を受けたときに調べる手段がなくなり、設定のスイッチが1つ減る
- 選択肢 C：設定画面から外し、`deffica:eclass:settings` に手で書いたときだけ効く隠れた設定にする

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。ECORE-002 の `debugMode` の名前と説明は、この答えで書いてある。

### Q-ECORE-10 フッターに出す名前とリンク先

BetterE-class は、e-class のページ下部の「Powered by WebClass」（`.ft-footer_message`）の後ろに「 | 」と「BetterE-class v<バージョン>」のリンクを足します。リンク先は `https://github.com/kmch4n/BetterE-class` で、新しいタブ（`target="_blank"`、`rel="noopener"`）に開き、`title` は「BetterE-class - E-classを便利にする拡張機能」です（`footer-branding.js:10-29`、`docs/BetterE-class.md:293-298`）。Deffica では、出す名前とリンク先を決め直す必要があります。

- 選択肢 A：「Deffica v<バージョン>」のリンクにし、リンク先を `https://github.com/kmch4n/Deffica` にする。バージョンは `manifest.json` の `version` から読み、新しいタブで開く（`target="_blank"`、`rel="noopener"`）。`title` は「Deffica - e-class と DUET を便利にする拡張機能」にする。設定画面の「使い方」と「不具合の報告」のリンク（UI-002）と同じリポジトリを指す
- 選択肢 B：リンク先を Chrome ウェブストアの Deffica のページにする。ページの URL は段階 6 の公開まで決まらない
- 選択肢 C：フッターの表示をやめる。機能を減らすことになり、[../../product.md](../../product.md) の「含める機能」に反する

勧める答え：選択肢 A。`LOOK` の要件は、この答えで書き、答えが決まっていないことを書き添えます。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。LOOK-005 は、この答えで書いてある。

### Q-ECORE-11 `postMessage` の送り先のオリジン

BetterE-class は、教材と小テストの PDF の URL を相手のフレームへ送るときに、送り先のオリジンを `"*"`（どのオリジンでもよい）にしています（`attachment-opener.js:101`、`textbook-loadit-extractor.js:98`、`:154`）。受け取る側は、自分のページのオリジンか `https://eclass.doshisha.ac.jp` からのものだけを受けます（`attachment-opener.js:58`、`textbook-chapter-buttons.js:381`）。送る中身は e-class のファイルの URL とファイル名です。相手のフレームは、いちばん上のページから名前（`button`、`webclass_chapter`）で探したフレームなので、ふつうは e-class のページですが、`"*"` ではその確かめを送る側でしていません。

- 選択肢 A：コードのとおり `"*"` を残す。受け取る側の確かめ（ECORE-005）で、e-class 以外からのメッセージは扱わない
- 選択肢 B：自分のページのオリジン（`window.location.origin`）を指定する。`http` のページと `https` のフレームが混ざる場合（「確かめていないこと」）は、メッセージが届かなくなり、保存ボタンが出なくなるおそれがある
- 選択肢 C：`https://eclass.doshisha.ac.jp` を指定する。相手が `http` のページなら届かない

勧める答え：移植では選択肢 A。e-class の実際のページで `http` と `https` が混ざらないことを確かめられたら、選択肢 B に変える。

決定（2026-12-11、メンテナー）：勧める答えのとおり、移植では選択肢 A、e-class の実際のページで `http` と `https` が混ざらないと確かめたら選択肢 B。

### Q-ECORE-12 保存の係が DUET 以外のホストの URL をどこまで扱うか

BetterE-class の Service Worker は、受け取った `url` のホストを確かめません（`background.js:249-301`）。中間ページなら `credentials: "include"` を付けて取りに行き（`background.js:172-183`）、そうでなければ、どのホストの URL でも `chrome.downloads.download` で保存し、プレビューのタブを開きます。プレビューの URL に `_preview=1` を付けるのは、ホストが `eclass.doshisha.ac.jp` のときだけです（`background.js:241-246`）。コンテンツスクリプトのファイルの直接の取得（`attachment-opener.js:420`）と、教材動画の取得（`utils/hls-mp4.js:92`、`:144`）も、ホストを確かめません。

Deffica の `manifest.json` は DUET のホストの権限も持つので（BASE-005）、このままでは e-class の教材にある DUET へのリンクから、DUET のセッションの Cookie が付いた GET が DUET に届きます。これは BetterE-class 単体にはなかった危険です。

- 選択肢 A：コードのとおり、ホストを確かめない。**選べない。** e-class の P-3 と、AGENTS.md の「DUET へ GET を送らない」に反するためである。DUET の URL を断ることは、ECORE-008 で要件にした
- 選択肢 B：DUET の URL だけを断り（ECORE-008）、ほかのホストはコードのとおり扱う
- 選択肢 C：B に加えて、Service Worker が中間ページとして取りに行くのを `eclass.doshisha.ac.jp` の URL だけにする。保存とプレビューは、DUET 以外のホストを許す。e-class 以外のサイトへ資格情報を付けて中間ページを取りに行くことも防げるが、URL に `loadit.php` か `file_down.php` を含む e-class 以外のリンクは、取りに行かずにそのまま保存することになり、BetterE-class と動きが変わる

残っているのは、B と C のどちらにするかです。

勧める答え：選択肢 B。DUET を守る分は ECORE-008 で足りていて（リダイレクトの分は Q-ECORE-14）、ほかのホストの扱いは BetterE-class のままにできるため。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 B。

補足（2026-12-12）：「リダイレクトの分は Q-ECORE-14」とした部分は、Q-ECORE-14 の決定の取り消しにより、BetterE-class と同じく受け入れることになった。この決定（選択肢 B）は変わらない。

### Q-ECORE-13 ページの中の `postMessage` の名前の付け方

メンテナーが決めたのは、BetterE-class の印 `source: "better-eclass"`（`quiz-export-all.js:225`、`quiz-export-controller.js:688`）を `__deffica_eclass` に変えることだけです。BetterE-class には、ほかに `source` を付けないメッセージがあり、その `type` は `betterEclass_pdfUrl`、`betterEclass_quizPdfUrl`、`betterEclass_video*` の名前です（`attachment-opener.js:62`、`:76`、`textbook-loadit-extractor.js:70`、`:127`、`textbook-video-autoplay.js:9-15`）。ECORE-005 は、これらにも印を付け、`type` から `betterEclass_` を外す案で書いています。

- 選択肢 A：決めた範囲だけを変える。`source: "better-eclass"` を付けていた2つのメッセージの印だけを `__deffica_eclass` にし、ほかのメッセージの名前は BetterE-class のまま（`betterEclass_pdfUrl` など）にする
- 選択肢 B：ECORE-005 の案のとおり、すべてのメッセージに `source: "__deffica_eclass"` を付け、`type` から `betterEclass_` を外す

決定（2026-12-11、メンテナー。2026-12-10 の ECORE-005 の案を承認）：選択肢 B。理由は次のとおり。

- BetterE-class が有効な間は、Deffica の e-class のコードは COEX-003 で何もしないので、2つの拡張機能のメッセージが同じページで行き交うのは、検知の前に読み込まれたページだけである。印を付けておけば、そのページでも、Deffica の受け手は BetterE-class のメッセージを取り違えない。A では、`betterEclass_pdfUrl` などが同じ名前のまま残り、BetterE-class が送った PDF の URL を Deffica の操作パネルが受け取る
- どのメッセージも、送る側と受ける側の両方が Deffica のスクリプトである。名前を変えても、BetterE-class やページとの間で合わせるものはなく、利用者に見える動きは変わらない
- `betterEclass_` を外すと、`extension/` に BetterE-class の名前が残らず、ECORE-005 の検索の受け入れ条件で確かめられる

### Q-ECORE-14 リダイレクトで DUET へ届くリクエスト

ECORE-008 は、送る前の URL の文字列を確かめます。しかし、e-class の機能が使う次の呼び出しは、どれも応答のリダイレクト（3xx）に従います。

- Service Worker の中間ページの取得（BetterE-class の `background.js:173`）、コンテンツスクリプトのファイルの直接の取得（`attachment-opener.js:420`）、教材の動画の取得（`utils/hls-mp4.js:92`、`:144`）。どれも `fetch` に `credentials: "include"` を付け、`redirect` を指定していないので、既定の `"follow"` でリダイレクトの先へ資格情報付きで送る
- `chrome.downloads.download` と `chrome.tabs.create`。リダイレクトを止める指定がない
- 締切課題リストの締切の取得（`utils/deadline-api.js:47-63`、[features/deadlines.md](features/deadlines.md) の DUE-004）。`fetch` に `credentials: "same-origin"` を付け、`redirect` を指定していないので、既定の `"follow"` でリダイレクトの先へ送る。e-class の外（DUET を含む）へのリダイレクトの先には Cookie が付かない。それでも、DUET の URL へリダイレクトすると、Cookie のない GET が DUET に届く。Cookie がないので DUET のセッションとは結び付かない見込みだが、DUET が Cookie のない GET をどう扱うかは確かめていない（DUET の [platform.md](../duet/platform.md)）。トップページを開くたびに、科目の数だけ起きる経路である
- 受信箱の「すべて既読にする」のフォームの送信（[features/messages.md](features/messages.md) の MSG-004）。ページの移動なので、ブラウザがリダイレクトに従い、`fetch` の指定は効かない。送ったあとのリダイレクトの先は e-class が決める
- e-class 自身のボタンを押させる移動（ECORE-008 の表の最後の行）。教材の連続再生で次の節の `gopage` のボタンを押す（[features/textbook-video.md](features/textbook-video.md) の VIDEO-005）ことと、小テストの問題を集めるときに問題の切り替えボタン `page_num` を押す（[features/quiz.md](features/quiz.md) の QUIZ-003）ことである。ページの移動なので、`fetch` の指定は効かない。送り先も、送ったあとのリダイレクトの先も e-class のスクリプトが決め、Deffica は送る前の URL も知らない。問題の切り替えは、e-class が表示中の問題の解答を保存することがある

e-class には、外のサイトへ転送するリンク `loadit.php?action=redirect` があります（`attachment-opener.js:276-279`。Panopto の動画などに使われ、`loadit.php` の PDF のボタンからは除かれている）。ほかの保存の経路（「別ウインドウ」の PDF、添付ファイル、教材の操作パネル、目次の行、Service Worker のメッセージ）は、このリンクを除いていません。e-class の URL が DUET の URL へリダイレクトすると、ECORE-008 の確かめを通ったあとで、DUET のセッションの Cookie が付いた GET が DUET に届きます。Deffica は DUET のホストの権限も持つためです（BASE-005）。

- 選択肢 A：`fetch` の4つの経路（上の3つと締切の取得）に `redirect: "error"` を指定し、リダイレクトを受けたら取得を失敗にする（`"manual"` では、応答が中身の見えない `opaqueredirect` になり、リダイレクトの先を確かめられないので、`"error"` と同じく先へは進めない）。`"error"` は、リダイレクトの先がどこでも取得を失敗にする。DUET へのリダイレクトだけでなく、e-class の同じホストの中へのリダイレクトも、e-class から配信用の CDN などの別のホストへのリダイレクトも、すべて失敗になる。そうしたリダイレクトを返すファイルや動画は、どれも保存できなくなる。`chrome.downloads.download` と `chrome.tabs.create` には効かない。失敗したときに利用者に示す文は、案として「転送されたため、保存もプレビューもしませんでした。」にする（ECORE-008 の文と同じ形。`fetch` はリダイレクトの先を教えないので、「e-class の外へ」とは書けない）。締切の取得では、DUE-004 のとおり文を出さない
- 選択肢 B：すべての保存とプレビューの経路で、パスに `loadit.php` を含み、クエリの `action` が `redirect` の URL を、ECORE-008 と同じ時点で断る。分かっている転送のリンクはふさげるが、ほかの URL のリダイレクトには効かない。断ったときの文を決める必要がある（案：「e-class の外へ転送するリンクのため、保存もプレビューもしませんでした。」）
- 選択肢 C：ルールセットに、DUET のホストへのリクエストを止める `declarativeNetRequest` のルール（`block`）を足す。`requestDomains` に `duet.doshisha.ac.jp` を、`resourceTypes` に `xmlhttprequest`、`media`、`other` などのページの移動でない種類を指定する。リダイレクトの先へのリクエストにもルールが当たるので、取得の経路をまとめてふさげる見込みがある。ただし、次の点が確かでない、または別の決まりとぶつかる
  - 送り元の条件は `initiatorDomains` で指定する。コンテンツスクリプトの `fetch` の送り元は e-class のページのオリジンとして扱われるので、`eclass.doshisha.ac.jp` で指定できる見込みだが、e-class のページ自身が DUET へ送るリクエストも止めてしまう
  - Service Worker の `fetch` の送り元は `chrome-extension://<拡張機能の ID>` で、パッケージ化していない拡張機能の ID は機械ごとに違う（`manifest.json` の `key` で固定しない限り）。拡張機能が自分で送るリクエストにルールが当たるか、`chrome.downloads.download` のリクエストにルールが当たるかは、実際の Chrome で確かめていない
  - `chrome.tabs.create` で開くタブの移動は `main_frame` で、送り元がない。これを止めるルールは、利用者が自分で DUET を開く移動も止めるので、使えない。`tabIds` で絞れるのはセッションのルールだけで、BASE-004 が使わないと決めている
  - `eclass_headers` のルールは ID 1 と 2 だけと決めている（BASE-004、FILE-012）。足すには BASE-004 を変える。ルールセットは BetterE-class が有効な間は無効になる（BASE-006）が、その間は Deffica の e-class の機能も止まるので、穴にはならない
- 選択肢 D：実際の e-class で、中間ページ、`/webclass/data/` のファイル、教材の動画の配信が、e-class の外へリダイレクトしないことを確かめ、仕様には何も足さない。確かめた時点の e-class のことしか言えず、教員が教材に置いた転送のリンクの先は、e-class の側では決まらない

決定（2026-12-11、メンテナー。2026-12-10 の Q-ECORE-14 の案を承認）：選択肢 A と B を合わせ、段階 3 で選択肢 D の観察をしてから `Accepted` にする。C は採らない。理由は次のとおり。

- A は、`fetch` の4つの経路（締切の取得を含む）で、リダイレクトの先へ何も送らないことを、コードの1か所の指定で保証できる。DUET を守る側に倒れる（G-2 の「前提が崩れたら何もしない」と同じ向き）。失うのは、リダイレクトを返すファイルと動画の保存のすべてである。リダイレクトの先が e-class の同じホストの中でも、CDN などの別のホストでも失敗になる。D で、e-class のファイルと動画がリダイレクトを返さないことを確かめる。D でリダイレクトを返すものが見つかったら、その経路だけを C で守る案に戻って決め直す
- B は、`chrome.downloads.download` と `chrome.tabs.create` のように、A が効かない経路で、分かっている転送のリンクをふさぐ。転送のリンクのファイルは e-class のものではないので、保存できなくても e-class のファイルの保存は減らない
- C は、拡張機能自身のリクエストやダウンロードにルールが当たるかが確かでなく、ルールセットの決まり（BASE-004）も変える。確かめずに頼ると、守れていると思い込む危険がある
- A と B を合わせても、`loadit.php?action=redirect` でない e-class の URL が DUET へリダイレクトし、それを `chrome.downloads.download` か `chrome.tabs.create` で開いたときは防げない。この残りの危険は D の観察で小さいことを確かめ、ここに残す。受信箱のフォームの送信（MSG-004）と、e-class 自身のボタンを押させる移動（VIDEO-005 の `gopage`、QUIZ-003 の `page_num`）も、A も B も効かない経路として残す。受信箱のフォームの送信は、送り先が e-class の受信箱で、送る前の URL は ECORE-008 で確かめる。ボタンを押させる移動は、送り先を e-class のスクリプトが決めるので、送る前の URL も確かめられない。締切の取得は、A でリダイレクトの先へ何も送らなくなり、その科目の取得を失敗として扱う（DUE-004 のとおり、その科目は詳細のない行のまま残る）

補足（2026-12-11、実装の案。メンテナーの確認待ち）：選択肢 A は `redirect: "manual"` で実装し、`opaqueredirect` の応答を断る。`"error"` と同じくリダイレクトの先へは送らず、ネットワークの失敗と見分けられるため。ECORE-009 を Accepted にするときに確かめる。

補足（2026-12-11）：この決定の規則は ECORE-009 に書いた。送る前の URL の確かめ（ECORE-008）は `Accepted` にし、ECORE-009 だけを、選択肢 D の観察まで `Draft` にしている。ECORE-009 を使う要件は `Accepted` にし、ECORE-009 が `Accepted` になるまでその経路を出さないことを、それぞれに注記した。

決定の取り消し（2026-12-12、メンテナー）：プロジェクトの目標は BetterE-class v1.8.4 の動きをそのまま引き継ぐことなので、上の決定（選択肢 A と B）を取り消した。ECORE-009 は `Deprecated` にした。`fetch` は BetterE-class と同じく既定のままで、`redirect` を指定せず、`loadit.php?action=redirect` のリンクも断らない。ECORE-008（送る前の URL の確かめ）は変えない。残る危険（e-class の URL が DUET の URL へリダイレクトすること）は、BetterE-class と同じく受け入れる。これを防ぐ案は、改善の案として GitHub の Issue #15 に残す。選択肢 D の観察は、ECORE-009 を `Accepted` にするためのものだったので、その目的では行わない。上の本文と決定は、経緯として残す。

### Q-ECORE-15 http と https 以外の URL の確かめ

ECORE-008 は、ホストが `duet.doshisha.ac.jp` の URL を DUET の URL とします。見るのはホストだけなので、`http:` と `https:` 以外の URL のうち、URL を解析するとホストが空になるもの（`view-source:`、`javascript:`、`data:` など）は、この確かめを通ります。`view-source:https://duet.doshisha.ac.jp/…` のような URL がその例です。たとえば中間ページに `view-source:` の DUET のリンクがあると、「プレビュー」で `chrome.tabs.create` にその URL が渡ります。

`javascript:` と `data:` の href も同じです。`attachment-opener.js` は `a[href*=".pdf"][target="_blank"]` に一致するリンクにボタンを足すので、`.pdf` を含むこれらの href にも「プレビュー」のボタンが付き、押すとその URL が `chrome.tabs.create` に渡ります。

Chrome がこれらの URL を開くか、または実行するか、その結果 DUET へリクエストを送るかは、確かめていません。送る場合は、DUET からログアウトされることがあります。BetterE-class も同じ動きです。e-class のページがそのようなリンクを持つ実際の例は、見つかっていません。

- 選択肢 A（勧める）：保存の係が、`http:` と `https:` 以外の URL を断る。BetterE-class と動きが変わる
- 選択肢 B：今のまま、ホストの確かめだけにする

決定: 選択肢 A（2026-12-22、メンテナー）。保存の係の確かめを ECORE-008 に足した。表のほかの場所（ファイルの直接の取得、教材動画の変換、締切の取得、受信箱の送信）は、ホストの確かめのまま変えない。

### Q-ECORE-16 お知らせ帯の、表にない見た目の値

ECORE-007 は、帯の外側の余白、「×」の大きさと文字の大きさ、行の高さを決めていません。段階 5d の実装では、外側の余白を 0、「×」を 24px 四方で文字は `--dfe-text-lg`（14px）、行の高さを 1.5 にしています。ECORE-007 の受け入れ条件には関わりません。

- 選択肢 A（勧める）：今の値のままにし、ECORE-007 の表に書き足す
- 選択肢 B：実際の画面を見て値を決め直す。`extension/eclass/notice.css` の値だけを変える

決める人と時期：メンテナーが、段階 5d の実際の Chrome の確認のときに決める。
