# ストア審査用: 用途と権限の使用理由

最終更新: 2026-12-22

Chrome ウェブストアの開発者ダッシュボードに入力する内容です。ダッシュボードの入力欄は英語で書くので、各項目に英文を添えます。権限の一覧は [BASE-005](../spec/architecture.md) と `extension/manifest.json` のとおりです。権限を足すときは、先にこの文書を直します。

## 唯一の用途（Single purpose）

日本語: 同志社大学の学習用 Web サービス（e-class と DUET）を使いやすくする。

English: Make Doshisha University's learning web services (e-class and DUET) easier to use.

## 権限ごとの使用理由

| 権限 | 日本語 | English |
|---|---|---|
| `storage` | 設定画面のスイッチ、ピン留めした科目などの画面の状態、DUET の画面の移り変わりの記録を、利用者のブラウザの中に保存する。開発者や第三者のサーバーへは送らない。 | Stores the user's settings, UI state (such as pinned courses) and a record of DUET screen transitions inside the user's browser. Nothing is sent to the developer or to third parties. |
| `declarativeNetRequest` | e-class で、提出済みレポートと「表示」ボタンの PDF を、保存せずにブラウザで開くため、応答ヘッダー `Content-Disposition` を取り除くルールを持つ。DUET で、ページの再読み込みやブックマークからの移動（GET）によってログアウトしてしまうのを防ぐため、その移動を DUET のホストの上の代わりの URL（`/deffica-landing`）へ付け替えるルールを持つ。付け替えたあとは、拡張機能が自分の画面を出す。SSO ポータルから開く移動も同じルールの対象で、SSO の再試行の URL 1つだけは、付け替えずに通す。どのルールも、対象は e-class と DUET のページだけ。 | Declares static rules that (1) remove the `Content-Disposition` response header on specific e-class pages (submitted reports and the preview button) so PDFs open in the browser instead of downloading, and (2) redirect a GET navigation to a DUET page (a reload or a bookmark) to a placeholder URL on the DUET host (`/deffica-landing`), where the extension shows its own screen, because such a request logs the user out of DUET. Navigations from the university's SSO portal are covered by the same rule, and a single SSO retry URL is allowed through unchanged. The rules apply only to e-class and DUET pages. |
| `downloads` | 利用者が保存のボタンを押したとき、教材と添付資料のファイルを Chrome のダウンロードで保存する。動画と小テストの書き出しは、リンクの保存か、保存先を選ぶ画面で保存する。 | Saves course material and attachment files with `chrome.downloads` when the user presses a save button. Videos and quiz exports are saved through a link download or a save-file dialog. |
| `clipboardWrite` | 利用者が押したボタンで、小テストの問題の文章と選択肢をクリップボードにコピーする。 | Copies quiz question text and answer options to the clipboard when the user presses a copy button. |
| `management` | BetterE-class と BetterDuet が同時に有効かどうかを調べる。BetterDuet と同時に動くと DUET からログアウトすることがあり、BetterE-class とは機能が重なるため、有効な間は Deffica の該当する機能を止める。読むのは拡張機能の名前と有効かどうかだけで、結果の「有効、無効、不明」だけを保存する。 | Reads the name and enabled state of installed extensions only to detect whether BetterE-class or BetterDuet is enabled at the same time (running Deffica together with BetterDuet can log the user out of DUET, and BetterE-class overlaps in features); Deffica then pauses its matching features. Only the result (enabled, absent, unknown) is stored; no other extension data is kept or sent. |
| ホストの権限 `*://eclass.doshisha.ac.jp/*` | e-class のページに機能を足す。e-class へのリクエスト（締切の取得、ファイルと動画の取得）を送る。教材のファイルや動画がほかのサイトにあるときは、利用者がボタンを押したときに、そのサイトからも取得する。 | Adds features to e-class pages and sends requests to e-class (deadline data, files, video segments). When a course file or video is hosted on another site, the file is fetched from that site when the user presses a button. |
| ホストの権限 `*://duet.doshisha.ac.jp/*` | DUET のページで、複数のタブ、再読み込み、戻るでログアウトされにくくする。 | Makes DUET sessions less likely to break with multiple tabs, reloads and the back button. |

## リモートコード（Remote code）

日本語: 使っていない。実行するコードはすべて拡張機能に同梱している。動画を MP4 にまとめる mux.js も同梱している。

English: No. All executed code is bundled in the extension, including the mux.js library used to remux video segments.

## データの扱いの申告（Data usage）に書く内容

ダッシュボードの質問への答えの下書きです。分類の当てはめはダッシュボードの文言を見て、提出する人が決めます。

- 画面の内容（Website content）: e-class と DUET の画面の内容を、利用者のブラウザの中で読む。開発者や第三者へは送らない。ダッシュボードの「収集」にどう当てはめるかは、提出する人が文言を読んで決める
- 認証に関わる情報（Authentication information）: DUET のセッションに関わる隠し項目が、`chrome.storage.session` に一時的に入ることがある。ピン留めの URL に、e-class のログインの印（`acs_`）が入ることがある。どちらも、ブラウザの中にだけ置く。ダッシュボードの分類に当てはめるかは、提出する人が決める
- 外部のサーバーへ送る情報: 開発者のサーバーはない。通信する相手は e-class と DUET で、例外として、教材のファイルや動画がほかのサイトにあるときは、利用者がボタンを押したときにそのサイトへ取りに行く（[privacy-policy.md](privacy-policy.md) の「外部への送信」）
- 売らない、用途と関係のない目的に使わない、信用や融資の判断に使わない: 3つとも、そのとおりに申告できる
- Limited Use: [privacy-policy.md](privacy-policy.md) の冒頭に、Chrome ウェブストアのユーザーデータポリシー（Limited Use の要件を含む）に従う旨を書いた
- プライバシーポリシーの URL: <https://github.com/kmch4n/Deffica/blob/main/docs/store/privacy-policy.md>
