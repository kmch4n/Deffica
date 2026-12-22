# メッセージ

- 状態: Accepted
- 要件 ID の接頭辞: `MSG`
- 最終更新: 2026-12-20

## この機能が解決すること

e-class のメッセージの画面は、ツールバーもアドレスバーもない小さな別ウインドウで開きます。ブラウザの「戻る」が使えず、タブとして並べることもできず、ポップアップを止める設定にかかると開きません。また、受信箱のメッセージを既読にするには、1件ずつ選ぶか、一覧の上のチェックボックスで選んでから「既読にする」を押す必要があります。

Deffica は、メッセージの画面を通常のタブで開くようにし、受信箱に「すべて既読にする」のボタンを足します。

この文書の要件は、BetterE-class v1.8.4 のコードの動きを書いたものです。BetterE-class の文書（`docs/BetterE-class.md`）とコードが食い違うところはコードに合わせ、食い違いを「未決事項」に残しました。

## 利用者から見た動き

- メッセージを開くボタンやリンクを押すと、別ウインドウではなく新しいタブでメッセージの画面が開く。メッセージの画面の中で別のメッセージの画面へ移るときは、同じタブで移る（MSG-002）
- 受信箱の「ダウンロード」の右に「すべて既読にする」が出る。押すと、表示しているページのメッセージがすべて既読になる（MSG-003）

## この文書の要件に共通する決まり

- 設定の項目と既定値は [../architecture.md](../architecture.md) の ECORE-001、設定画面での並べ方は ECORE-002、設定を変えたときの e-class のタブへの伝え方は ECORE-003 が決める。`preventMessagePopup` は、切り替えると e-class のタブを再読み込みして反映する。スクリプトは、ページを読み込んだときに設定を1回読む
- 受信箱の「すべて既読にする」（MSG-003）には設定がなく、いつも動く（[../architecture.md](../architecture.md) の Q-ECORE-1 の決定）
- ページに足す要素の名前（クラス、ID、`data-` 属性）は `dfe-` で始める（[../../../architecture.md](../../../architecture.md) の BASE-003）。BetterE-class の `betterEclass-mark-all-read` は `dfe-mark-all-read` のように替えてよく、具体的な名前は実装で決めてよい。e-class のボタンと同じ見た目にするために、[course-top.md](course-top.md) の Q-TOP-1 の決定（選択肢 A）のとおり、e-class のクラス（`btn btn-default btn-sm`）を一緒に付けてよい
- 部品を足す処理は、同じ場所に部品を2つ以上足さない
- 前提にした要素が見つからないときは、その要件の処理は何もせず、e-class 本来の表示と動きに任せる（G-2）。利用者にエラーを出さない
- この文書の機能が e-class へ送るリクエストと、ECORE-008 の確かめは MSG-004 にまとめる
- BetterE-class が有効な間は、この文書の要件はどれも動かない（COEX-003）。メッセージをタブで開く機能も、ページの動きを差し替えない
- 実際の e-class での確かめでは、メッセージを送らず、メッセージを既読にしない。未読のメッセージを開くと既読になることがあるので、開くのは既読のメッセージだけにする。既読にする操作（MSG-003）と未読のメッセージを開く操作は、メンテナーがその回の確かめのために認めたときだけ行い、認められないときは見立てのページでのテストだけにして、実際の e-class では確かめていないと記録する

## 要件

### MSG-001 設定画面の「メッセージのポップアップを抑止」のスイッチ

- 状態: Implemented
- 優先度: 必須

ECORE-002 の「ファイル・リンク」（`files`）のカテゴリに並べるスイッチのうち、`preventMessagePopup` の名前、説明、補足を決めます。文言は BetterE-class の `popup.html:141-143` のとおりで、製品名は含みません。同じカテゴリのほかの3つのスイッチの文言は [files-and-attachments.md](files-and-attachments.md) の FILE-001 が決めます。

| スイッチ（ECORE-001 の項目） | 名前 | 説明 | 補足 |
|---|---|---|---|
| `preventMessagePopup` | メッセージのポップアップを抑止 | メッセージ画面を小さな別ウインドウではなく通常のタブで開きます | 切り替えると、開いている e-class のページを再読み込みします |

- 既定値はオンで（ECORE-001）、切り替えると e-class のタブを再読み込みする（ECORE-003、UI-003）
- このスイッチは MSG-002 だけを切り替える。MSG-003 は、このスイッチに従わない

受け入れ条件:
- テストで、設定画面の HTML の `files` のカテゴリにある `preventMessagePopup` のスイッチの名前、説明、補足が、上の表と1文字も違わない
- 設定画面で「ファイル・リンク」を開くと、`preventMessagePopup` のスイッチが ECORE-002 の順（4つ目）に並び、最初はオンである

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/eclass-popup-settings.test.js`）：「MSG-001: the message switch text」（条件1）。条件2は 「ECORE-002: the e-class categories, in order, with their switches in order」 と 「ECORE-001, ECORE-002: an empty storage shows every e-class switch at its default」
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：`preventMessagePopup` は「ファイル・リンク」の4つ目に並び、名前、説明、補足は仕様のとおりで、最初はオンだった
- このスイッチで e-class のページの動きが変わることは、そのスクリプトの要件を実装するときに確かめる

### MSG-002 メッセージの画面をタブで開く

- 状態: Implemented
- 優先度: 必須

e-class がメッセージの画面を別ウインドウで開く操作を捕まえて、通常のタブで開きます。BetterE-class の `message-interceptor.js` の動きです。`/webclass/*` のページで、全フレームで、`document_start` に読み込みます（BetterE-class の `manifest.json:69-72`）。

メッセージの画面（`message-interceptor.js:21-23`）:

- URL の文字に、`/messages.php` に続いて `/`、`?`、`#` か文字の終わりが来るもの、`msg_editor.php`、`msg_viewer.php` のどれかを含むものを、メッセージの画面とする

捕まえ方（`message-interceptor.js:26-83`）:

- `preventMessagePopup` を読み終えてから、ページの `click` を、捕捉の段階（`addEventListener` の第3引数 `true`）で受ける。読む前に押された分は捕まえない。`preventMessagePopup` がオフなら、何もしない
- 押された要素から上へたどって最初の `<a>` に `href` があり、今のページと `href` の両方がメッセージの画面なら、ページ本来の動きを止め（`preventDefault`、`stopPropagation`）、同じタブで `href` へ移る。リンクの `target` は見ない
- そうでなければ、押された要素から上へたどって最初の `onclick` 属性を持つ要素を見る。`onclick` の文字が `openMessageWindow(` か `openMessage(` の呼び出しで、最初の引数が引用符（`'` か `"`）で囲まれた文字なら、その文字を開く先の URL とする。ページ本来の動きを止め、今のページと開く先の両方がメッセージの画面なら同じタブで開く先へ移り、そうでなければ `window.open(<開く先>, "_blank")` で新しいタブに開く
- 当たらないクリックには何もしない
- 開く先は、e-class のページ自身が別ウインドウで開こうとしていた URL で、Deffica は開き方（別ウインドウ、新しいタブ、同じタブ）だけを変える。利用者が押したことによる移動なので、ECORE-008 の確かめの対象にしない（MSG-004）
- 修飾キー（Ctrl、Shift など）を押しながらのクリックも、同じように扱う（Q-MSG-1）

受け入れ条件:
- テストで、受信箱を見立てたページ（URL が `https://eclass.doshisha.ac.jp/webclass/messages.php/inbox`）に `<button onclick="openMessageWindow('/webclass/msg_viewer.php?id=1')">` を置き、`preventMessagePopup` をオンにして押すと、`window.open` は呼ばれず、同じタブの移動先が `/webclass/msg_viewer.php?id=1` になる
- 同じテストで、トップページを見立てたページ（URL が `https://eclass.doshisha.ac.jp/webclass/`）に同じボタンを置いて押すと、`window.open` が `("/webclass/msg_viewer.php?id=1", "_blank")` で1回呼ばれ、同じタブは移らない。`onclick` が `openMessage("/webclass/messages.php/inbox")` のボタンでも同じである
- 同じテストで、受信箱を見立てたページの `<a href="/webclass/messages.php/sent" target="_blank">` を押すと、同じタブで移り、新しいタブは開かない
- 同じテストで、`preventMessagePopup` をオフにすると、上のどのボタンとリンクを押しても、ページ本来の処理が呼ばれ、`window.open` と同じタブの移動は Deffica から起きない
- 同じテストで、`onclick` に `openMessageWindow` を含まないボタンを押すと、ページ本来の処理だけが呼ばれる
- 実際の e-class で、トップページのメッセージのボタンを押すと、メッセージの画面が新しいタブに開き、別ウインドウは開かない。受信箱で既読のメッセージを開くと、同じタブで開く（未読のメッセージは、この文書の「共通する決まり」のとおり開かない）

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-20 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.110）に Deffica（バージョン 0.1.0、コミット 14bb8cb）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-message-interceptor.test.js`）：「MSG-002: the inbox button moves the same tab, the top page button opens a new one」（条件1、2）、「MSG-002: a link between message pages keeps the tab even with target=_blank」（条件3）、「MSG-002: with the switch off, or for an unrelated onclick, the page's own handler runs」（条件4、5）、ほか `MSG-002` の名前を持つテスト
- 実際の e-class（条件6）：トップページのメッセージのボタンを押すと、受信箱が新しいタブ1つに開き、元のタブはトップページのままだった。受信箱で既読のメッセージを押すと、新しいタブは増えず、同じタブで開いた
- 未確認：別ウインドウが追加で開いていないこと（条件6の一部）。押した前後で、ブラウザのウインドウの数を数えていない

### MSG-003 受信箱のメッセージをまとめて既読にする

- 状態: Accepted
- 優先度: 推奨

受信箱の「ダウンロード」のボタンの右に「すべて既読にする」のボタンを足し、押すと、表示しているページのメッセージをすべて選んで、e-class 自身の「既読にする」を送ります。BetterE-class の `message-tools.js` の動きです。設定はなく、いつも動きます（Q-ECORE-1）。

動くページ（BetterE-class の `manifest.json:64-66`）:

- `/webclass/messages.php/inbox*` と `/webclass/messages.php/course/*/inbox*`。いちばん上のページだけで、`document_idle` に読み込む

ボタンを置く（`message-tools.js:11-13`、`:49-74`）:

- 一覧のフォームは、ID が `message-form` の `form`。なければ、`#MsgListTable` を含む最初の `form`。フォームがないか、フォームの中に `input[type="checkbox"][name="id[]"]` が1つもない（受信箱が空）ときは、何もしない
- フォームの中の `[name="downloadmsg"]` の要素（一覧の上と下にある「ダウンロード」）それぞれの直後に、空白1つとボタンを足す。直後の要素がすでにこのボタンなら、足さない
- ボタンは `<button type="button">`。文字は「すべて既読にする」、`title` は「このページのメッセージをすべて既読にします」

押したとき（`message-tools.js:16-47`）:

1. フォームの中の `[name="UNSET_UNREADFLAG"]`（e-class の「既読にする」）を探す。なければ、何もしない（コンソールにだけ出す）
2. フォームの中の `input[type="checkbox"][name="id[]"]` のうち、画面に表示されているもの（`getClientRects()` が1つ以上）を選ぶ。表示されているものがなければ、`#MsgListTable` の中のものを選ぶ。選んだものがなければ、何もしない。受信箱は、同じ一覧を PC 用の表と隠れたスマートフォン用の一覧の2回出しているので、表示されている方だけを選ぶためである
3. 送り先の URL を MSG-004 のとおり確かめる。通らなければ、ここでやめる。チェックボックスもボタンも変えない
4. 選んだチェックボックスをすべてオンにする。`input[type="checkbox"][name="autochecker"]`（一覧の上の、すべてを選ぶチェックボックス）があれば、それもオンにする
5. 二重に送らないよう、ページの「すべて既読にする」のボタンをすべて押せない状態（`disabled`）にし、押したボタンの文字を「既読にしています…」に変える
6. フォームを `requestSubmit`（送る元は「既読にする」の要素）で送る。`requestSubmit` がなければ、「既読にする」の要素を押す。送ったあとは、e-class がページを読み込み直す

- 既読にするのは、表示しているページのメッセージだけである。受信箱が複数のページに分かれているときは、ページごとに押す
- 送るのは e-class 自身の「既読にする」の送信と同じ中身で、Deffica が送る中身を作らない

受け入れ条件:
- テストで、受信箱を見立てたページ（`#message-form` の中に `#MsgListTable`、表示されたチェックボックス `id[]` が3つ、`display: none` の一覧の中のチェックボックス `id[]` が3つ、`autochecker`、上と下の `downloadmsg`、`UNSET_UNREADFLAG` の送信ボタン）を読み込むと、2つの `downloadmsg` の直後に「すべて既読にする」が1つずつ足される。処理をもう一度走らせても、ボタンは増えない
- 同じテストで、上の「すべて既読にする」を押すと、表示された3つのチェックボックスと `autochecker` がオンになり、隠れた3つはオフのままである。2つのボタンがどちらも `disabled` になり、押した方の文字が「既読にしています…」になる。フォームの `submit` の出来事が1回起き、その `submitter` は `UNSET_UNREADFLAG` の要素である
- 同じテストで、チェックボックス `id[]` が1つもないページ、`downloadmsg` がないページでは、ボタンは足されない。`UNSET_UNREADFLAG` がないページでボタンを押すと、どのチェックボックスも変わらず、フォームは送られない
- 実際の e-class で、受信箱と科目の受信箱を開くと、「ダウンロード」の右に「すべて既読にする」が出る。押して既読になることは、この文書の「共通する決まり」のとおり、メンテナーが認めた回だけ確かめる

確認方法: （`Accepted` のまま。実際の e-class で「すべて既読にする」を押す確かめが残る）ここまでの分は、次のとおり。

- テスト（`tests/eclass-message-tools.test.js`）：`MSG-003` の名前を持つテスト（条件1〜3）
- 実際の e-class（2026-12-20、コミット 14bb8cb、BetterE-class と BetterDuet は無効）：受信箱と科目の受信箱で、「すべて既読にする」が2つずつ出た。ボタンは押しておらず、「ダウンロード」との位置関係は画面では確かめていない

### MSG-004 メッセージの機能が送るリクエスト

- 状態: Implemented
- 優先度: 必須

この文書の機能が e-class へ送るリクエストを1か所にまとめます。どれも、利用者がボタンかリンクを押したときだけ起きます（e-class の P-1）。ページを開いただけでのリクエストと、決まった間隔でのリクエストはしません。

| 経路 | 始まる操作 | 送り先 | ECORE-008 の確かめ | 決める要件 |
|---|---|---|---|---|
| メッセージの画面への移動（同じタブ、または `window.open` の新しいタブ） | 利用者がメッセージのボタンかリンクを押す | e-class のページが開こうとしていた URL | しない。e-class のリンクの開き方を変えるだけで、利用者が押したことによる移動である（ECORE-008 の「対象にしない」移動。[files-and-attachments.md](files-and-attachments.md) の FILE-004 と同じ扱い） | MSG-002 |
| 受信箱のフォームの送信（e-class の「既読にする」） | 利用者が「すべて既読にする」を押す | フォームの送り先 | する（下の箇条書き） | MSG-003 |

- 「すべて既読にする」で送る前に、送り先の URL（「既読にする」の要素の `formAction`。`formaction` 属性がなければフォームの `action` で、どちらもページの URL を基準にした絶対の URL）を ECORE-008 のとおり確かめる。確かめは、チェックボックスをオンにする前、ボタンを押せない状態にする前に行う（MSG-003 の手順 3）。DUET の URL か、絶対の URL として解釈できない URL なら、送らず、チェックボックスもボタンも変えない。BetterE-class は送り先を確かめていなかったが、Deffica は DUET のホストの権限も持つので、スクリプトが始める送信は ECORE-008 に従う（e-class の P-3）
- この確かめは送る前の URL の文字だけを見る。e-class のフォームの送信はページの移動で、`fetch` ではない。送ったあとのリダイレクトは、BetterE-class と同じく、残りの危険として受け入れる（[../architecture.md](../architecture.md) の Q-ECORE-14 の末尾）。送り先は e-class の受信箱で、送る前の URL は上のとおり確かめる
- 上の表にない経路で、この文書の機能がリクエストを始めることはない

受け入れ条件:
- MSG-003 のテストで、フォームの `action` を `https://duet.doshisha.ac.jp/x` にしてボタンを押すと、フォームの `submit` の出来事は起きず、チェックボックスは押す前の状態のままで、ボタンは押せる状態で文字が「すべて既読にする」である
- 同じテストで、フォームの `action` が `/webclass/messages.php/inbox` なら、送信が1回起きる
- `extension/` の、この文書の機能のスクリプトを検索すると、`fetch` と `XMLHttpRequest` の呼び出しがない
- 実際の e-class で受信箱を開き、何も押さずに1分待つ間、DevTools のネットワークに、Deffica のスクリプトが始めたリクエストが1つもない

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-20 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.110）に Deffica（バージョン 0.1.0、コミット 14bb8cb）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-message-tools.test.js`）：「MSG-004: a DUET form action sends nothing and changes no box or button」（条件1）、「MSG-004: the e-class inbox action submits once」（条件2）、「MSG-004: a DUET formaction on the submit button is refused too」「MSG-004: a destination that is not a URL is refused」（本文の、`formaction` と解釈できない URL の扱い）
- テスト（`tests/manifest.test.js`）：「DUE-003, ECORE-008: fetch is called only by the four ECORE-008 sites」（条件3。`extension/eclass/` で `fetch` か `XMLHttpRequest` を呼ぶのは ECORE-008 の4つのファイル（`background.js`、`attachment-opener.js`、`utils/hls-mp4.js`、`utils/deadline-api.js`）だけで、`message-tools.js` はその中にないことを確かめる）
- 実際の e-class：受信箱を開いて何も押さずに1分待つ間のリクエストを、Claude in Chrome のネットワークの記録で読んだ。e-class へのリクエストは、ページの GET 1回と、ページが読み込む CSS と JavaScript の6件だけで、Deffica を無効にして同じ手順で記録したものと同じだった（ほかの拡張機能が自分のファイルを読むリクエストは除く）

## 確かめていないこと

| 内容 | 関係する要件 |
|---|---|
| e-class の `openMessageWindow` と `openMessage` の最初の引数が、いつも開く先の URL か。URL でない値（メッセージの番号など）を最初に渡す呼び出しがあると、その値を URL として開いてしまう | MSG-002 |
| 今の e-class に、`msg_editor.php` と `msg_viewer.php` の画面がまだあるか | MSG-002 |
| メッセージの画面を開くだけで、そのメッセージが既読になるか | MSG-002 |
| 受信箱の一覧がいつも PC 用とスマートフォン用の2回出ているか。1ページに出る件数（BetterE-class の文書は最大30件と書いている） | MSG-003 |
| 受信箱のフォームの送り先が、いつも `eclass.doshisha.ac.jp` の URL か。送ったあとにリダイレクトするか（リダイレクトの危険は、BetterE-class と同じく受け入れる。[../architecture.md](../architecture.md) の Q-ECORE-14 の末尾） | MSG-004 |

## 未決事項

メンテナーが段階 1 の受け入れのときに決めます。2026-12-11 に、勧める答えのとおりに決まり、要件はその答えで書いています。設定のない「すべて既読にする」は [../architecture.md](../architecture.md) の Q-ECORE-1 が扱います。

### Q-MSG-1 メッセージの画面どうしの移動で、修飾キーとリンクの `target` を見ない

BetterE-class の文書は、「タブでメッセージを開く」を「メッセージツールをポップアップウィンドウではなく、通常のタブで開きます」とだけ書き、利点に「タブとして管理できる」を挙げています（`docs/BetterE-class.md:90-96`）。コードでは、メッセージの画面からメッセージの画面へのリンクとボタンは、リンクの `target` と、Ctrl キーや Shift キーを押しながらのクリックかどうかを見ずに、いつも同じタブで移ります（`message-interceptor.js:33-48`、`:69-75`）。そのため、受信箱で Ctrl キーを押しながらメッセージを押しても、新しいタブには開きません。

- 選択肢 A：コードのとおり、修飾キーと `target` を見ずに同じタブで移る
- 選択肢 B：修飾キーを押しながらのクリックと、`target="_blank"` のリンクは捕まえず、ブラウザの動きに任せる。「タブとして管理できる」には合うが、BetterE-class と動きが変わる

勧める答え：選択肢 A。移植では BetterE-class の動きを変えない。B は移植が終わってから、仕様を書いて検討する。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。選択肢 B は、移植が終わってから仕様を書いて検討する。
