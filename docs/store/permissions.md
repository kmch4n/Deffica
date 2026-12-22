# ストア審査用: 用途と権限の使用理由

最終更新: 2026-12-22

Chrome ウェブストアの開発者ダッシュボードに入力する内容です。ダッシュボードの入力欄は英語で書くので、各項目に英文を添えます。権限の一覧は [BASE-005](../spec/architecture.md) と `extension/manifest.json` のとおりです。権限を足すときは、先にこの文書を直します。

## 唯一の用途（Single purpose）

日本語: 同志社大学の学習用 Web サービス（e-class と DUET）を使いやすくする。

English: Make Doshisha University's learning web services (e-class and DUET) easier to use.

## 権限ごとの使用理由

| 権限 | 日本語 | English |
|---|---|---|
| `storage` | 設定画面のスイッチ、ピン留めした科目などの画面の状態、DUET の最新の画面の記録を、利用者のブラウザの中に保存する。外へは送らない。 | Stores the user's settings, UI state (such as pinned courses) and a record of the latest DUET screen inside the user's browser. Nothing is sent out. |
| `declarativeNetRequest` | e-class で、提出済みレポートと「表示」ボタンの PDF を、保存せずにブラウザで開くため、応答ヘッダー `Content-Disposition` を取り除くルールを持つ。DUET で、ページの再読み込みやブックマークからの移動（GET）によってログアウトしてしまうのを防ぐため、その移動を拡張機能の着地ページへ付け替えるルールを持つ。どちらも、対象は e-class と DUET のページだけ。 | Declares static rules that (1) remove the `Content-Disposition` response header on specific e-class pages (submitted reports and the preview button) so PDFs open in the browser instead of downloading, and (2) redirect a GET navigation to a DUET page (a reload or a bookmark) to the extension's landing page, because such a request logs the user out of DUET. The rules apply only to e-class and DUET pages. |
| `downloads` | 利用者が保存のボタンを押したとき、教材、添付資料、動画のファイルを、Chrome のダウンロードで保存する。 | Saves course materials, attachments and videos with `chrome.downloads` when the user presses a save button. |
| `clipboardWrite` | 利用者が押したボタンで、小テストの問題の文章をクリップボードにコピーする。 | Copies quiz question text to the clipboard when the user presses a copy button. |
| `management` | BetterE-class と BetterDuet が同時に有効かどうかを調べる。同時に動くと DUET からログアウトすることがあるため、有効な間は Deffica の該当する機能を止める。読むのは拡張機能の名前と有効かどうかだけで、結果の「有効、無効、不明」だけを保存する。 | Reads the name and enabled state of installed extensions only to detect whether BetterE-class or BetterDuet is enabled at the same time (running both can log the user out of DUET); Deffica then pauses its matching features. Only the result (enabled, absent, unknown) is stored; no other extension data is kept or sent. |
| ホストの権限 `*://eclass.doshisha.ac.jp/*` | e-class のページに機能を足す。e-class へのリクエスト（締切の取得、ファイルと動画の取得）を送る。 | Adds features to e-class pages and sends requests to e-class (deadline data, files, video segments). |
| ホストの権限 `*://duet.doshisha.ac.jp/*` | DUET のページで、複数のタブ、再読み込み、戻るでログアウトされないようにする。 | Keeps DUET sessions from being broken by multiple tabs, reloads and the back button. |

## リモートコード（Remote code）

日本語: 使っていない。実行するコードはすべて拡張機能に同梱している。動画を MP4 にまとめる mux.js も同梱している。

English: No. All executed code is bundled in the extension, including the mux.js library used to remux video segments.

## データの扱いの申告（Data usage）に書く内容

ダッシュボードの質問への答えの下書きです。分類の当てはめはダッシュボードの文言を見て、提出する人が決めます。

- 外部のサーバーへ送る情報: なし（開発者のサーバーはない）。送信先は、利用者が開いている e-class と DUET だけ
- 売らない、用途と関係のない目的に使わない、信用や融資の判断に使わない: 3つとも、そのとおりに申告できる
- プライバシーポリシーの URL: <https://github.com/kmch4n/Deffica/blob/main/docs/store/privacy-policy.md>
