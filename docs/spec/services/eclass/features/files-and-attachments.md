# ファイルと添付資料

- 状態: Accepted
- 要件 ID の接頭辞: `FILE`
- 最終更新: 2026-12-20

## この機能が解決すること

e-class では、添付資料のリンクを押すと、ツールバーもアドレスバーもない小さな別ウインドウが開きます。提出済みのレポートのファイルは、開くたびにダウンロードになります。教材や小テストの資料を手元に残すには、資料を開いてからブラウザのメニューで保存し直す必要があります。

Deffica は、これらのファイルを新しいタブで開き、添付ファイルや教材の資料の横に「保存する」「保存先を選んで保存する」「プレビューする」のボタンを足します。e-class のリンク先がファイルそのものではなく中間ページ（[../architecture.md](../architecture.md) の用語）のときは、Service Worker が中間ページを読んで本物のファイルを探します。

この文書の要件は、BetterE-class v1.8.4 のコードの動きを書いたものです。BetterE-class の文書（`docs/BetterE-class.md`）とコードが食い違うところはコードに合わせ、食い違いを「未決事項」に残しました。教材の動画（ストリーミング配信）の保存は [textbook-video.md](textbook-video.md) の `VIDEO` が決めます。

## 利用者から見た動き

- 提出済みレポートの一覧でファイルを押すと、ダウンロードにならず、新しいタブにファイルが表示される（FILE-002、FILE-003）
- 教材や小テストの添付資料を押すと、小さな別ウインドウではなく、新しいタブで開く（FILE-004、FILE-008）
- 添付ファイルや「別ウインドウ」の PDF のリンクの下に、「ダウンロード」「保存先を選ぶ」「プレビュー」のボタンが並ぶ（FILE-005）。小テストでは、左の列にまとめて出る（FILE-006）
- 教科書の形の教材では、目次の上の操作パネルに、選んでいる節の「保存」「保存先」「表示」が並ぶ（FILE-007）。目次の行の添付ファイルにも、同じ3つの操作がアイコンのボタンで出る（FILE-008）
- 課題や小テストの解答の画面の添付ファイルの横に、保存と「保存先を選んで保存」のボタンが出る（FILE-009）
- 保存やプレビューの対象が DUET の URL のときは、何も取りに行かず、「DUET の URL のため、保存もプレビューもしませんでした。」と示す（FILE-013、[../architecture.md](../architecture.md) の ECORE-008）。保存の係は、`http:` と `https:` 以外の URL も断る

## この文書の要件に共通する決まり

- 設定の項目と既定値は [../architecture.md](../architecture.md) の ECORE-001、設定画面での並べ方は ECORE-002、設定を変えたときの e-class のタブへの伝え方は ECORE-003 が決める。この文書の要件のスクリプトは、ページを読み込んだときに設定を1回読む。`enableDirectDownload`、`enableNewTab`、`enableAttachmentTab` を切り替えると、設定画面が e-class のタブを再読み込みして反映する（ECORE-003）
- Service Worker へのメッセージは `eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile` の3つで、中身と応答の形は ECORE-004、振り分けは [../../../architecture.md](../../../architecture.md) の BASE-001 が決める
- フレームをまたぐ `postMessage` の形、名前、送り元の確かめ方、フレームの探し方は ECORE-005 に従う。名前の付け方は [../architecture.md](../architecture.md) の Q-ECORE-13 の決定に、送り先のオリジンは Q-ECORE-11 の決定に従う
- `chrome.downloads.download` に渡す保存名は ECORE-006 のとおり整える。コンテンツスクリプトがリンクの `download` 属性で保存するものは、ECORE-006 の対象にしない
- e-class の機能が自分から始めるリクエストは、DUET の URL に向けない（e-class の P-3、ECORE-008）。この文書のリクエストの経路は FILE-013 にまとめる。ECORE-008 が確かめるのは送る前の URL だけで、リダイレクトは BetterE-class と同じく、取得も保存も従う（`fetch` に `redirect` は指定しない。残る危険は受け入れる。[../architecture.md](../architecture.md) の Q-ECORE-14 の末尾）
- ページに足す要素の名前（クラス、ID、`data-` 属性）と CSS 変数は、`dfe-` と `--dfe-` で始める（BASE-003）。BetterE-class の `betterEclass-`、`bec-` の名前を `dfe-` に替えたもの（例：保存のボタンの組の `dfe-file-actions`）を使ってよく、具体的な名前は実装で決めてよい。ボタンの組の見た目（並べ方、間隔、枠）は BetterE-class の `file-actions.css` と `textbook-panel.css` にならい、色と余白は `--dfe-` の変数で指定する
- 部品を足す処理は、同じページで何度走っても、同じ場所に部品を2つ以上足さない。重なりを避ける確かめ方は各要件に書く
- 前提にした要素やフレームが見つからないときは、その要件の処理は何もせず、e-class 本来の表示と動きに任せる（G-2）。利用者にエラーを出さない
- BetterE-class が有効な間は、この文書の要件はどれも動かない。ルールセット `eclass_headers` も無効になる（COEX-003、BASE-006）

## 要件

### FILE-001 設定画面の「ファイル・リンク」の3つのスイッチ

- 状態: Implemented
- 優先度: 必須

ECORE-002 の「ファイル・リンク」（`files`）のカテゴリに並べるスイッチのうち、この文書の機能のものの名前、説明、補足を決めます。文言は BetterE-class の `popup.html:111-113`、`:121-123`、`:131-133` のとおりで、製品名は含みません。同じカテゴリの `preventMessagePopup` の文言は、メッセージの仕様（`MSG`）が決めます。

| スイッチ（ECORE-001 の項目） | 名前 | 説明 | 補足 |
|---|---|---|---|
| `enableDirectDownload` | ダウンロードボタンを表示 | 教材や添付ファイルにダウンロード・保存ボタンを追加します | 切り替えると、開いている e-class のページを再読み込みします |
| `enableNewTab` | レポートを新しいタブで開く | レポート一覧のファイルを現在の画面から離れずに開きます | 切り替えると、開いている e-class のページを再読み込みします |
| `enableAttachmentTab` | 添付ファイルを新しいタブで開く | 添付ファイルの小さな別ウインドウ表示を新しいタブに置き換えます | 切り替えると、開いている e-class のページを再読み込みします |

- `enableDirectDownload` は、FILE-005〜FILE-008 のボタンと、教材の動画の保存（[textbook-video.md](textbook-video.md) の VIDEO-002）のボタンの表示を決める。課題・小テストの添付ファイルの保存ボタン（FILE-009）は、この設定に従わない（Q-ECORE-2）
- 3つとも、切り替えると e-class のタブを再読み込みする（ECORE-003、UI-003）

受け入れ条件:
- テストで、設定画面の HTML の `files` のカテゴリにある上の3つのスイッチの名前、説明、補足が、上の表と1文字も違わない
- 設定画面で「ファイル・リンク」を開くと、上の3つのスイッチが ECORE-002 の順に並び、どれも最初はオンである

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/eclass-popup-settings.test.js`）：「FILE-001: the three file switch texts」（条件1）。条件2は 「ECORE-002: the e-class categories, in order, with their switches in order」 と 「ECORE-001, ECORE-002: an empty storage shows every e-class switch at its default」
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：「ファイル・リンク」の3つのスイッチは ECORE-002 の順に並び、名前、説明、補足は仕様のとおりで、どれも最初はオンだった
- このスイッチで e-class のページの動きが変わることは、そのスクリプトの要件を実装するときに確かめる

### FILE-002 提出済みレポートのファイルをブラウザの中で表示する

- 状態: Implemented
- 優先度: 必須

提出済みレポートのページの応答から `Content-Disposition` ヘッダーを取り除き、ファイルをダウンロードではなくブラウザの中で表示させます。ルールセット `eclass_headers`（BASE-004）のルールの ID 1 で、BetterE-class の `rules.json:2-18` と同じ中身にします。

| 項目 | 値 |
|---|---|
| `id` | `1` |
| `priority` | `1` |
| `action` | `{ "type": "modifyHeaders", "responseHeaders": [{ "header": "Content-Disposition", "operation": "remove" }] }` |
| `condition.urlFilter` | `eclass.doshisha.ac.jp/webclass/course.php/*/my-reports*` |
| `condition.resourceTypes` | `main_frame`、`sub_frame` |

- このルールは設定で切り替えない。`enableNewTab` を切っても取り除き続ける（Q-ECORE-1 の決定、選択肢 A）
- ルールセットの有効・無効は BASE-006 だけが決める。BetterE-class が有効な間は無効になる（COEX-003）
- このルールは e-class へのリクエストを足さない。利用者が開いたページの応答のヘッダーを変えるだけである

受け入れ条件:
- テストで `eclass_headers` のルールのファイルを読むと、ID 1 のルールの `priority`、`action`、`condition` が上の表と一致する
- 実際の e-class で、コースの「レポート」から提出済みのレポートの一覧を開き、PDF のファイル（例：`sample.pdf`）を押すと、ダウンロードの一覧に何も増えず、ブラウザのタブの中に PDF が表示される
- 同じ確かめを、設定画面で「レポートを新しいタブで開く」をオフにしてから行っても、PDF はブラウザの中に表示される

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-20 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.110）に Deffica（バージョン 0.1.0、コミット 14bb8cb）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-files.test.js`）：「FILE-002: rule 1 removes Content-Disposition on submitted reports」（条件1）
- 実際の e-class（条件2）：提出済みの PDF がある過去の科目のレポートの一覧で PDF を押すと、新しいタブの中に表示され（`document.contentType` は `application/pdf`）、ダウンロードの保存先フォルダのファイルは増えなかった。一覧のタブから同じ URL へ移っても、同じくタブの中に表示された
- 実際の e-class（条件3。2026-12-20、コミット 4cb661a）：設定画面で「レポートを新しいタブで開く」をオフにしてから PDF を押すと、同じタブの中に表示され（`document.contentType` は `application/pdf`）、ダウンロードの保存先フォルダのファイルは増えなかった

### FILE-003 提出済みレポートのファイルを新しいタブで開く

- 状態: Implemented
- 優先度: 必須

提出済みレポートのページで、ファイルへのリンクを新しいタブで開くようにします。BetterE-class の `content.js` の動きです。

動くページ: `*://eclass.doshisha.ac.jp/webclass/course.php/*/my-reports*`。いちばん上のページだけで動き、フレームの中では動かない。ページを読み終えたあと（`document_idle`）に動く。

ファイルらしいリンクの見分け方（`content.js:19-40`）:

- リンクの `href` を、ページの URL を基準に絶対の URL にする。解釈できなければ、ファイルらしくないとする
- パスが `/logout` か `/logout/` で終わるものは、ファイルらしくない
- パスに `/download` が語の区切りで含まれるもの（例：`/my-reports/download`）は、ファイルらしい
- クエリの名前に `file`、`download`、`attachment`、`content`、`view` のどれか（大文字と小文字を区別しない）があるものは、ファイルらしい
- パスの末尾の拡張子が次の31個のどれか（大文字と小文字を区別しない）なら、ファイルらしい：`pdf`、`doc`、`docx`、`ppt`、`pptx`、`xls`、`xlsx`、`csv`、`txt`、`rtf`、`odt`、`odp`、`ods`、`png`、`jpg`、`jpeg`、`gif`、`svg`、`webp`、`zip`、`rar`、`7z`、`tar`、`gz`、`bz2`、`xz`、`mp4`、`webm`、`ogg`、`mp3`、`wav`

リンクの書き換え（`content.js:42-71`）:

- `enableNewTab` がオンで、`href` が空でも `#` や `javascript:` で始まるものでもなく、ファイルらしいリンクには、`target="_blank"` と `rel="noopener"` を付ける
- それ以外のリンクのうち、ページと同じオリジンで、パスが `/webclass/course.php/` で始まり、ファイルらしくなく、`target` が `_blank` のものは、`target` を外す。科目の中の移動を同じタブで行うためで、`enableNewTab` がオフでも外す（Q-FILE-5）
- ページを読み終えたときにページ全体のリンクを書き換え、そのあとに足されたリンクと、`href` が変わったリンクも、同じ規則で書き換える。設定を読み終える前に足されたリンクは、既定値（オン）で判断する
- 書き換えは属性を付けるか外すだけなので、何度走っても結果は変わらない

- この要件は、Deffica からリクエストを送らない。リンクを押して開くのは利用者の操作である（ECORE-008 の対象外）

受け入れ条件:
- テストで、提出済みレポートのページを見立てたページに次のリンクを置いて動かすと、それぞれ右の結果になる
  - `href="/webclass/course.php/〇〇/my-reports/download?id=1"` → `target="_blank"`、`rel="noopener"` が付く
  - `href="sample.pdf"` → `target="_blank"` が付く
  - `href="/webclass/logout/"` → 何も付かない
  - `href="#top"`、`href="javascript:void(0)"` → 何も付かない
  - `href="/webclass/course.php/〇〇/" target="_blank"` → `target` が外れる
- 同じテストで、`enableNewTab` をオフにして動かすと、`sample.pdf` のリンクには何も付かず、`/webclass/course.php/〇〇/` のリンクの `target="_blank"` は外れる
- 同じテストで、読み終えたあとに `href="sample.docx"` のリンクを足すと、`target="_blank"` が付く
- 実際の e-class で提出済みのレポートの一覧を開き、ファイルを押すと、新しいタブでファイルが開き、元のタブは一覧のままである

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-20 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.110）に Deffica（バージョン 0.1.0、コミット 14bb8cb）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-files.test.js`）：「FILE-003: file links get target=_blank and rel=noopener, logout and in-page links do not」（条件1）、「FILE-003: with the switch off no file link changes, and course links lose target=_blank either way」（条件2と、条件1の最後の項目）、「FILE-003: links present when the check finishes and links added later are both handled」（条件3）
- 実際の e-class：提出済みのレポートの一覧のファイルへのリンクには `target="_blank"` と `rel="noopener"` が付いていた。PDF を押すと新しいタブでファイルが開き、元のタブは一覧のままだった（条件4）
- 実際の e-class（2026-12-20、コミット 4cb661a）：「レポートを新しいタブで開く」をオフにすると、押した PDF へのリンクに `target` と `rel` は付いていなかった

### FILE-004 添付資料をポップアップではなく新しいタブで開く

- 状態: Accepted
- 優先度: 必須

教材や小テストの添付資料のリンクを押したときに、e-class が開く小さな別ウインドウの代わりに、新しいタブで開きます。BetterE-class の `attachment-opener.js:140-167` の動きです。

動くページ（全フレーム、`document_end`）:

- `/webclass/loadit.php*`
- `/webclass/txtbk_show_text.php*`（教材の内容のフレーム）
- 小テストのページ（`/webclass/qstn_frame.php*`、`/webclass/dqstn_answer.php*`、`/webclass/dqstn_button.php*`、`/webclass/dqstn_question.php*`）

動き:

- ページを読み終えてから約 100 ms 後に1回だけ、`onclick` 属性に `filedownload` を含み、`href` 属性を持つ `<a>` を探す。そのあとに足されたリンクは扱わない
- `enableAttachmentTab` がオンのとき、見つけたリンクごとに、捕捉フェーズのクリックの処理を1つ足す。処理は、既定の動きと伝わりを止め（`preventDefault`、`stopPropagation`）、リンクの `href` 属性の URL を `window.open(href, "_blank", "noopener,noreferrer")` で新しいタブに開く。あわせて、リンクの `onclick` 属性を外す
- `enableAttachmentTab` がオフのときは、リンクに手を加えず、e-class の別ウインドウのままにする
- 教材の目次（章のフレーム）の添付ファイルのリンクは、このスクリプトの動くページではない。目次のリンクの開き方は FILE-008 が決める（Q-FILE-2）
- 新しいタブで開くのは利用者のクリックによる移動で、Deffica からのリクエストではない（ECORE-008 の対象外）

受け入れ条件:
- テストで、教材の内容のフレームを見立てたページに `<a href="file_down.php?file_name=sample.pdf" onclick="filedownload(…); return false;">` を置いて動かし、リンクを押すと、`window.open` が `("file_down.php?file_name=sample.pdf", "_blank", "noopener,noreferrer")` で1回だけ呼ばれ、ページの `filedownload` は呼ばれず、リンクに `onclick` 属性がない
- 同じテストで、`enableAttachmentTab` をオフにして動かすと、リンクの `onclick` 属性は残り、押すとページの `filedownload` が呼ばれる
- 実際の e-class で、添付資料のある教材を開き、添付資料のリンクを押すと、同じウインドウの新しいタブで資料が開き、別ウインドウは開かない

確認方法: （`Accepted` のまま。実際の e-class で添付資料のリンクを押す確かめが残る）ここまでの分は、次のとおり。

- テスト（`tests/eclass-files.test.js`）：`FILE-004` の名前を持つテスト（条件1、2）
- 実際の e-class（2026-12-20）：Deffica と BetterE-class を両方無効にして、今年度春学期の科目の教材2つを開き直し、`filedownload` を呼ぶリンクを数えた。1つは目次にだけ1件あり（目次の添付は FILE-008 の対象）、もう1つはどのフレームにもなかった。最初の回に開いたほかの教材2つは、Deffica を有効にした状態でしか数えていない。Deffica はこのリンクの `onclick` を外すため、内容のフレームに添付があったかは分からない
- 実際の e-class（2026-12-20、コミット 4d1288d）：今学期の科目の動画の教材4つでは、どのフレームにも、ファイルへのリンク（`file_down.php` か文書ファイル）がなかった。`href` で数えた
- 実際の e-class（2026-12-20、BetterE-class を有効、Deffica を無効）：今学期のほかの2科目の教材を2つずつ開いたが、内容のフレームに `file_down.php` のリンクはなかった（2つは目次にだけあった。ほかの2つは内容のフレームに `file_down.php` ではない文書ファイルへのリンクがあった）。`href` で数えた
- 実際の e-class（2026-12-22、コミット 6fda2a0、Deffica を有効）：使ったことのある教材10件を開き、表示中の節を `file_down` のリンクと Deffica のボタンの有無で調べたが、内容の画面に添付がなかった

### FILE-005 添付ファイルと PDF のリンクに保存のボタンを足す

- 状態: Implemented
- 優先度: 必須

添付ファイルや「別ウインドウ」の PDF へのリンクの近くに、「ダウンロード」「保存先を選ぶ」「プレビュー」のボタンの組を足します。BetterE-class の `attachment-opener.js:140-437` の動きです。動くページとタイミングは FILE-004 と同じで、`enableDirectDownload` がオンのときだけ足します。

対象にするリンクと、ボタンの組を置く場所:

| 種類 | 探すもの | 置く場所と、重なりの確かめ | 保存に使う URL | 保存名 |
|---|---|---|---|---|
| 添付ファイル | `onclick` 属性に `filedownload` を含み、`href` 属性を持つ `<a>` | リンクにいちばん近い `<td>` の末尾。`<td>` がないか、すでにボタンの組があれば足さない | `href` 属性の値 | クエリの `file_name` の値（URL のデコードをする。デコードに失敗したらそのまま）。なければ `file` |
| 「別ウインドウ」の PDF | `href` 属性に `.pdf` を含み、`target="_blank"` の `<a>`。この行の処理に入った時点（1行目の処理のあと）で、`onclick` 属性に `filedownload` を含むリンクは除く（下の注） | リンクの直後。直後の要素がボタンの組なら足さない | リンクの絶対の URL（`link.href`） | URL のクエリを除いたパスの最後の部分（デコードする） |
| `loadit.php` の PDF | `href` 属性に `loadit.php` を含む `<a>` で、クエリの `file` の末尾が `.pdf`（大文字と小文字を区別しない。`.PDF` も当たる）か、`file` のどこかに小文字の `.pdf` を含み、`action` が `redirect` でないもの。ボタンの組の中のリンクは除く | リンクの親要素の末尾。親要素にすでにボタンの組があれば足さない | `href` 属性の値 | クエリの `file` の値の最後の部分（デコードする） |
| フレームの PDF | `src` 属性に `loadit.php` を含む `<frame>` で、クエリの `file` に `.pdf` を含むもの | フレームの親要素に重ねて、右上に浮かせる（「プレビュー」なし）。親要素がフレームセットのとき、またはすでにボタンの組があるときは足さない | `src` 属性の値 | クエリの `file` の値の最後の部分（デコードする） |

- 「別ウインドウ」の PDF の除く判定は、探した時点の `onclick` 属性で決まる。表の1行目の処理（添付ファイル）は2行目より先に走り、`enableAttachmentTab` がオンのときは、FILE-004 のとおりリンクの `onclick` 属性を外す。その場合、2行目の除く判定は効かず、`href` 属性に `.pdf` を含み `target="_blank"` を持つ添付ファイルのリンクには、1行目の組のあとに2行目の組も足される。ただし2行目の「直後の要素がボタンの組なら足さない」の確かめには従うので、1行目の組がそのリンクの直後に置かれたとき（リンクが `<td>` の直接の子で、最後の要素のとき）は、2つ目は足されない。`enableAttachmentTab` がオフのときは `onclick` 属性が残るので、2行目の組は足されない。BetterE-class と同じ動きであり、組が重なることを避ける処理は足さない（「確かめていないこと」を参照）
- 「別ウインドウ」の PDF のうち、小テストの問題のフレームにあるものは、ここに足さず、FILE-006 のとおり左の列に送る。教材の `loadit.php` のフレーム（フレームの中の `loadit.php` で、小テストでないもの）にあるものは、何もしない。教材の資料のボタンは、FILE-007 と FILE-008 が章のフレームに出す
- 小テストの問題のフレームとは、名前が `question` か URL に `loadit.php` を含むフレームの中のページで、いちばん上のページに名前が `button` のフレームがあるものをいう（`attachment-opener.js:192-203`）

ボタンの組:

- 役割 `role="group"` と、ファイル名の `aria-label` を持つ。ボタンはアイコンだけで、名前は `aria-label` に持つ
- 「ダウンロード」：`title` は「<ファイル名> をダウンロードします」。押したときの動きは下の「ダウンロード」
- 「保存先を選ぶ」：`title` は「保存先と名前を選んで保存します」。`{ type: "eclass:downloadWithDialog", url, filename }` を Service Worker に送る
- 「プレビュー」：`title` は「新しいタブでプレビューします」。`{ type: "eclass:previewFile", url, filename }` を送る
- ボタンの名前は BetterE-class のまま、教材の操作パネル（FILE-007）とは違う名前にする（Q-ECORE-3 の決定、選択肢 A）
- 送る `url` は、保存に使う URL を `<オリジン>/webclass/` を基準に絶対の URL にしたもの。`filename` は上の表の保存名

「ダウンロード」を押したとき（`attachment-opener.js:413-433`）:

1. 保存に使う URL を、上と同じく絶対の URL にする
2. URL に `loadit.php` か `file_down.php` を含めば（中間ページ）、`{ type: "eclass:downloadDirect", url, filename }` を Service Worker に送る。保存の係の動きは FILE-010
3. 中間ページでなければ、ECORE-008 のとおり URL を確かめる。DUET の URL なら、取りに行かず、「DUET の URL のため、保存もプレビューもしませんでした。」を理由として失敗にする。絶対の URL として解釈できなければ、取りに行かず、「URL を読み取れなかったため、保存もプレビューもしませんでした。」を理由として失敗にする
4. コンテンツスクリプトが、資格情報付き（`credentials: "include"`）で URL を取りに行く。`redirect` は指定せず、リダイレクトには BetterE-class と同じく従う。応答が成功でなければ、「HTTP <状態番号>」を理由として失敗にする。`fetch` が例外を投げたら、その例外の文（取得の失敗の文）を理由として失敗にする
5. 応答の中身からオブジェクト URL を作り、見えないリンク（`download` 属性は保存名、保存名がなければ `download`）を足して押し、すぐに外す。オブジェクト URL は約 100 ms 後に解放する。保存名は ECORE-006 では整えない

押したあとの表示:

- 押すと、ボタンは処理中の状態（`aria-busy="true"`、回るアイコン）になり、終わるまで押しても何も起きない
- 成功したら、元の状態に戻る
- 失敗したら、ボタンは失敗の状態（警告のアイコン）になり、`title` が「できませんでした: <理由>」になる。理由は、Service Worker との通信の失敗の文、応答の `error`、取得の失敗の文のどれか。警告のアイコンは約 3 秒で元に戻る

受け入れ条件:
- テストで、教材の内容のフレームを見立てたページに、上の表の1〜3行目の3種類のリンク（添付ファイルは `<td>` の中の `<a href="file_down.php?file_name=sample.pdf" onclick="filedownload(…)">` など、ファイル名は見立て）を置いて動かすと、表の場所にボタンの組が1つずつ足され、同じ処理をもう1回走らせても増えない
- 同じテストで、フレームセットの中の `<frame src="loadit.php?file=sample.pdf">` には、ボタンの組を足さない
- 同じテストで、`<a href="loadit.php?file=course01/SAMPLE.PDF">` のリンクにも、表の3行目の組が足される。`file=sample.txt` のリンクには足されない
- 同じテストで、`enableAttachmentTab` がオンのとき、`<td><a href="file_down.php?file_name=sample.pdf" target="_blank" onclick="filedownload(…)"></a><span>備考</span></td>` には、`<td>` の末尾とリンクの直後の2か所に組が足される。`<span>` がなく、リンクが `<td>` の最後の要素なら、組は1つである。`enableAttachmentTab` をオフにすると、どちらも組は1つ（`<td>` の末尾）だけである
- 同じテストで、`enableDirectDownload` をオフにして動かすと、ボタンの組は1つも足されない
- 同じテストで、添付ファイルのリンクの組の「ダウンロード」を押すと、`chrome.runtime.sendMessage` に `{ type: "eclass:downloadDirect", url: "https://eclass.doshisha.ac.jp/webclass/file_down.php?file_name=sample.pdf", filename: "sample.pdf" }` が渡り、`fetch` は呼ばれない
- 同じテストで、`href="https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf" target="_blank"` のリンクの組の「ダウンロード」を押すと、`fetch` がその URL と `credentials: "include"` で1回呼ばれ、`download` 属性が `sample.pdf` のリンクが押される。`fetch` が状態 404 を返すようにすると、ボタンの `title` が「できませんでした: HTTP 404」になる
- 同じテストで、`href="https://duet.doshisha.ac.jp/gakusei/sample.pdf" target="_blank"` のリンクの組の「ダウンロード」を押すと、`fetch` も `chrome.runtime.sendMessage` も呼ばれず、ボタンの `title` が「できませんでした: DUET の URL のため、保存もプレビューもしませんでした。」になる
- 同じテストで、「保存先を選ぶ」を押して、応答を `{ error: "Invalid filename" }` にすると、ボタンが失敗の状態になり、`title` が「できませんでした: Invalid filename」になる
- 実際の e-class で、添付資料のある教材の内容を開き、添付資料の下の「ダウンロード」を押すと、そのファイルがダウンロードの一覧に増える。「プレビュー」を押すと、隣に新しいタブが開く

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-attachments.test.js`）：`FILE-005` の名前を持つテスト
- 未確認：実際の e-class では確かめていない。使ったことのある教材10件を開き、表示中の節を調べたが、内容の画面に添付がなかった

### FILE-006 小テストの PDF の保存ボタンを左の列にまとめる

- 状態: Implemented
- 優先度: 必須

小テストやアンケートの問題のフレームにある「別ウインドウ」の PDF は、狭いフレームの中ではなく、左の列（名前が `button` のフレーム）にボタンの組を出します。BetterE-class の `attachment-opener.js:41-138`、`:190-221` の動きです。動くページは FILE-004 と同じです。

送る側（小テストの問題のフレーム。FILE-005 の定義）:

- `enableDirectDownload` がオンのとき、FILE-005 の「別ウインドウ」の PDF のリンクごとに、ECORE-005 の `quizPdfUrl` のメッセージを送る。中身は `url`（リンクの絶対の URL）と `filename`（URL を `/` で区切った最後の部分をデコードしたもの）
- 送り先は、いちばん上のページの子のフレームのうち名前が `button` のもの。名前で引けなければ、子のフレームを順に見て名前で探す。触れて例外が出たら、送らない
- 送り先のオリジンは BetterE-class のとおり `"*"` にする（Q-ECORE-11）
- リンクは隠し（`display: none`）、リンクの直前と直後の文字（「別ウインドウ」の文字など）を空にする
- `enableDirectDownload` がオフのときは、何も送らず、リンクも隠さない

受ける側（名前が `button` のフレームか、URL に `dqstn_button.php` を含むページ）:

- 設定を読み終えたあとに、`postMessage` の受け口を登録する。ECORE-005 のとおり、送り元のオリジンと印と `type` を確かめ、合わなければ何もしない
- `quizPdfUrl` を受けたら、ページの `table[align="CENTER"]` の `tbody` に行を1つ足し、2列分の幅のセルにボタンの組を置く。行は最初の行（「Q.1」の行）の直後に入れ、最初の行しかなければ末尾に足す
- 表か `tbody` がないとき、またはすでにこのボタンの組があるときは、何もしない。PDF が複数あっても、組は1つだけ足す
- ボタンは文字付きで、名前は「ダウンロード」「保存先を選ぶ」「プレビュー」。`title` と押したときの動きは FILE-005 と同じ

受け入れ条件:
- テストで、小テストのフレームを見立てたページ（`qstn_frame.php` の役のページの中に `question`、`answer`、`button` のフレームを置いたもの）の `question` のフレームに `<a href="https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf" target="_blank">` を置いて動かすと、`button` のフレームの表の2行目に、文字付きの3つのボタンの組が1つ足され、`question` のフレームのリンクは見えなくなる
- 同じテストで、`button` のフレームに、オリジンが `https://example.com` の印付き `quizPdfUrl` を送っても、ボタンの組は足されない
- 同じテストで、`enableDirectDownload` をオフにして動かすと、`button` のフレームにボタンの組はなく、`question` のフレームのリンクは見えたままである
- 実際の e-class での確かめは、小テストを開く操作が解答の記録を始めることがあるため、メンテナーがその回の確かめのために使ってよいと認めた小テスト（採点されない練習用の小テストなど）だけで行う。その小テストで、問題に PDF がある画面の左の列の「ダウンロード」を押すと、PDF が保存される。認められた小テストがないときは、上の見立てのページでのテストだけにし、実際の e-class では確かめていないと記録する

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-attachments.test.js`、`tests/eclass-files.test.js`）：`FILE-006` の名前を持つテスト
- 未確認：実際の e-class では確かめていない。ゼミの演習の関連科目2つを調べ、成績と受験回数に影響しないと分かる小テストや課題は見つからなかった（開いていない未使用のレポートと、アンケートは対象にしていない）

### FILE-007 教材の操作パネル

- 状態: Implemented
- 優先度: 必須

教科書の形の教材で、目次の上に、選んでいる節の資料を「保存」「保存先」「表示」で扱うパネルを出します。BetterE-class の `textbook-panel.js`、`textbook-chapter-buttons.js:56-585`、`textbook-loadit-extractor.js` の動きです。

動くページ: `/webclass/txtbk_show_chapter.php*`（章のフレーム。全フレーム、`document_end`）。資料の PDF の URL は、`/webclass/loadit.php?action=providePDF*`（全フレーム、`document_end`）のスクリプトが探して送ります。

パネル:

- 目次の表（`#TOCLayout`）の直前に、`<section>` のパネルを1つだけ置く。パネルは、どれかの段に表示するものができたとき（この要件の上の段、[textbook-video.md](textbook-video.md) の結合保存のボタン、進み具合、知らせのどれか）に、初めて置く（`textbook-panel.js:27-60`）。`enableDirectDownload` が決めるのは上の段だけで、オフでも、結合保存のボタン（VIDEO-004）があればパネルは置かれる。`aria-label` は「Deffica: 教材の操作」（BetterE-class の「BetterE-class: 教材の操作」の製品名を替えたもの）。目次の表がなければ、パネルを置かない
- パネルの上の段に、選んでいる節の題と、3つのボタン（文字付き）を並べる。節の題は、目次の行の最初の3つのセルの文字を空白1つでつないだもの
- 選んでいる節に資料がなければ、上の段を隠す。表示するもの（上の段、結合保存のボタン、進み具合、知らせ）が何もなければ、パネルごと隠す。結合保存のボタンと進み具合は [textbook-video.md](textbook-video.md) の VIDEO-002 と VIDEO-004 が使う
- 知らせは、パネルの下の段に出す。失敗の知らせは `role="alert"` で、次の知らせに置き換わるか、動画の保存が始まって消される（[textbook-video.md](textbook-video.md) の VIDEO-002）まで残る。それ以外の知らせは `role="status"` で、約 5 秒で消える

節の情報（`textbook-chapter-buttons.js:149-288`）:

- ページの `script#json-data` の JSON の `text_urls`（節の番号から内容の URL への対応）を読む。JSON がないか読めなければ、パネルに何も出さない
- 節ごとに、内容の URL のクエリの `file` を読む。空でなければ、その節には資料がある。資料の URL は、オリジンに、クエリの `contents_url`（なければ JSON の `contents_url`、それもなければ空）と `file` をつないだもの。拡張子は `file` の末尾から取る
- 目次の行（`#TOCLayout tr[data-page]`）に `file_down.php` へのリンクがあれば、その絶対の URL を、その節の添付ファイルの URL にする。絶対の URL は、`http` で始まればそのまま、`/` で始まればオリジンを前に付け、それ以外は `<オリジン>/webclass/` を前に付けて作る。リンクのクエリの `file_name` があれば、拡張子をその末尾から取り直す
- 選んでいる節は、目次の行のうちクラス `bkkhaki` を持つものの `data-page`。なければ JSON の `page`
- 目次の行のクラスが変わったら（節を移ったら）、受け取った PDF の URL を捨て、約 100 ms 後にパネルと FILE-008 のボタンを作り直す

PDF の URL の受け渡し（`textbook-loadit-extractor.js`、ECORE-005）:

- `loadit.php?action=providePDF` のページは、いちばん上のページの子に名前が `webclass_chapter` のフレームがあるときだけ動く。触れて例外が出たら何もしない
- ページの最初の `target="_blank"` のリンクがあれば、その絶対の URL と、URL を `/` で区切った最後の部分をデコードしたファイル名を、`pdfUrl` のメッセージで章のフレームへ送る
- そのリンクがなく、自分の URL のクエリに `file` があれば、自分の URL と、`file` の最後の部分をデコードしたファイル名を送る
- どちらも送れなければ、約 500 ms 後にもう1回、さらにその約 1000 ms 後にもう1回だけ試す
- 送り先のオリジンは `"*"`（Q-ECORE-11）。章のフレームは、ECORE-005 の確かめのあとに受け取った URL とファイル名を覚える

「保存」と「保存先」を押したとき:

1. 選んでいる節が分からないか、節の情報がなければ、「ページ情報が取得できませんでした。」を失敗の知らせに出す
2. 候補を、添付ファイルの URL、受け取った PDF の URL、資料の URL の順に並べ、空のものを除く。動画の配信の一覧（パスか、クエリのどれかの値が `.m3u8` で終わるもの）でない最初の候補を選ぶ
3. 選べる候補がなく、候補に動画の配信の一覧があれば、[textbook-video.md](textbook-video.md) の VIDEO-002 に節の保存を渡す（「保存先」なら保存先を選ぶ形で）。VIDEO-002 がその節を動画の節として扱えなければ、「この動画はストリーミング配信のため、動画ファイルとしてダウンロードできません。」を失敗の知らせに出す
4. 候補が何もなければ、「ファイルURLが取得できませんでした。」を失敗の知らせに出す
5. 選んだ候補で、`{ type: "eclass:downloadDirect"（「保存先」は "eclass:downloadWithDialog"）, url, filename, rejectStreamManifest: true }` を Service Worker に送る
6. 応答が `{ streamOnly: true }` なら、手順 3 の「この動画は…」の知らせを出す。`error` があれば、「ダウンロードエラー: <error>」（「保存先」は「保存エラー: <error>」）を失敗の知らせに出す

保存名は、受け取った PDF の URL を選んだときは受け取ったファイル名、それ以外は選んだ URL のクエリの `file_name`（デコードする）、なければパスの最後の部分（`.` を含むときだけ）、なければ `document.<拡張子>`（拡張子がなければ `document.pdf`）にする。

「表示」:

- 選んでいる節の拡張子が `pdf` でなければ、ボタンを押せない状態（`aria-disabled="true"`）にし、`title` を「プレビューはPDFファイルのみ対応しています」にする。押しても何も起きない（押したときの処理を呼ばず、失敗の知らせも出さない。理由は `title` だけで伝える）
- 押したら、添付ファイルの URL、受け取った PDF の URL、資料の URL の順で最初にあるものを、`{ type: "eclass:previewFile", url, filename }` で送る。動画の配信の一覧かどうかは確かめない。保存名は、受け取ったファイル名、添付ファイルの URL の `file_name`、`document.<拡張子>` の順で最初にあるもの
- 応答に `error` があれば、「プレビューエラー: <error>」を失敗の知らせに出す。URL がなければ「ファイルURLが取得できませんでした。」を出す

ボタンの名前と `title`:

| ボタン | 名前 | `title` |
|---|---|---|
| 保存 | 保存 | この節の資料をダウンロードします |
| 保存先 | 保存先 | 保存先と名前を選んで保存します |
| 表示 | 表示 | 新しいタブでプレビューします |

- 名前は FILE-005 と違う（Q-ECORE-3 の決定、選択肢 A）
- `enableDirectDownload` がオフのときは、上の段のボタンを出さない。結合保存のボタン（VIDEO-004）は、この設定によらない（Q-VIDEO-1）

受け入れ条件:
- テストで、章のフレームを見立てたページ（`#TOCLayout` の表に `data-page` が 1 と 2 の行、`script#json-data` に2つの節の `text_urls` を持ち、1の行がクラス `bkkhaki`、1の節の `file` が `〇〇演習.pdf`）で動かすと、表の直前にパネルが1つだけあり、`aria-label` が「Deffica: 教材の操作」で、「保存」「保存先」「表示」が並ぶ
- 同じテストで、2の節の `file` を空にし、2の行にクラス `bkkhaki` を移すと、約 100 ms 後に上の段が隠れる
- 同じテストで、「保存」を押すと、`chrome.runtime.sendMessage` に `type` が `eclass:downloadDirect`、`url` が `https://eclass.doshisha.ac.jp<contents_url>〇〇演習.pdf`、`filename` が `〇〇演習.pdf`、`rejectStreamManifest` が `true` のメッセージが渡る
- 同じテストで、1の行に `file_down.php?file_name=sample.docx` のリンクを置くと、「保存」で送る `url` はその絶対の URL で、`filename` は `sample.docx` であり、「表示」は押せない状態で `title` が「プレビューはPDFファイルのみ対応しています」である。その「表示」を押しても、`chrome.runtime.sendMessage` の呼び出しの回数は増えず、パネルに知らせは出ない
- 同じテストで、応答を `{ error: "DUET の URL のため、保存もプレビューもしませんでした。" }` にすると、パネルに「ダウンロードエラー: DUET の URL のため、保存もプレビューもしませんでした。」が `role="alert"` で出る
- 同じテストで、`enableDirectDownload` をオフにすると、上の段は出ない。`enableVideoMergeDownload` もオフなら、パネルは置かれない
- テストで、`loadit.php?action=providePDF` のページを見立て、いちばん上のページに `webclass_chapter` のフレームがある木で、ページに `<a href="https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf" target="_blank">` を置くと、章のフレームに印付きの `pdfUrl`（`url` はその URL、`filename` は `sample.pdf`）が1回届く。`webclass_chapter` のフレームがない木では、何も送らない
- 実際の e-class で、PDF の節がある教材を開くと、目次の上にパネルが出る。「保存」を押すとその節の PDF が保存され、「表示」を押すと隣の新しいタブに PDF が表示される（ダウンロードにならない。FILE-012）

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-textbook-panel.test.js`、`tests/eclass-textbook-download.test.js`、`tests/manifest.test.js`）：`FILE-007` の名前を持つテスト
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：PDF の教材の目次の上にパネルが出て、「保存」で大きさが0でない PDF が1つ増えた。「表示」は `_preview=1` の付いた URL のタブに PDF を表示し、ダウンロードは増えなかった。「保存先」は Windows の保存の画面を出し、選んだ場所に保存した
- 動画の教材でもパネルが出て、「保存」と「保存先」が MP4 を保存した（VIDEO-002）
- 未確認：「表示」のタブが教材のタブの隣に開くこと（位置の指定は FILE-010 のテストで確かめた）

### FILE-008 目次の行の添付ファイルのボタンと、目次のリンクの開き方

- 状態: Implemented
- 優先度: 必須

教材の目次の行にある添付ファイルに、保存、保存先を選ぶ、プレビューのアイコンのボタンを足し、目次の添付ファイルのリンクを新しいタブで開くようにします。BetterE-class の `textbook-chapter-buttons.js:587-719` の動きです。動くページは FILE-007 と同じ章のフレームで、FILE-007 のパネルを作るたびに続けて動きます。

- `enableDirectDownload` がオンのときだけ動く。オフのときは、ボタンを足さず、リンクにも手を加えない。目次の添付ファイルのリンクは e-class の別ウインドウのままになる（Q-FILE-2）
- 章のフレームのページの、`href` 属性に `file_down.php` を含むすべての `<a>` に、`target="_blank"` を付け、`onclick` 属性と `onclick` の処理を外す。リンクを押すと、別ウインドウではなく新しいタブで開く。`enableAttachmentTab` には従わない（Q-FILE-2）
- そのうち目次の行（`tr[data-page]`）の中にあるリンクについて、行にまだボタンの組がなければ、リンクのあるセルの末尾にボタンの組を足す。行にすでに組があれば足さない
- 送る URL は、FILE-007 の添付ファイルの URL と同じ規則で作った絶対の URL。ファイル名は、クエリの `file_name`（デコードする）。なければ `document.pdf`
- ボタンの組は `role="group"` と、ファイル名の `aria-label` を持つ。ボタンはアイコンだけで、名前（`aria-label`）は「<ファイル名>をダウンロード」「<ファイル名>を保存先を選んで保存」「<ファイル名>をプレビュー」
- 押すと、それぞれ `{ type: "eclass:downloadDirect" | "eclass:downloadWithDialog" | "eclass:previewFile", url, filename }` を Service Worker に送る。`rejectStreamManifest` は付けない
- 「プレビュー」は、ファイルの拡張子によらず押せる（Q-FILE-3）
- 押したあとの表示は FILE-005 と同じにする（Q-FILE-4 の決定、選択肢 B。BetterE-class は失敗をコンソールにだけ出していた）。押すと、ボタンは処理中の状態（`aria-busy="true"`、回るアイコン）になり、終わるまで押しても何も起きない。成功したら、元の状態に戻る。失敗したら、ボタンは失敗の状態（警告のアイコン）になり、`title` が「できませんでした: <理由>」になる。理由は、Service Worker との通信の失敗の文か、応答の `error` である。警告のアイコンは約 3 秒で元に戻る。ECORE-008 で断ったときも、この形で理由が見える

受け入れ条件:
- テストで、FILE-007 と同じ見立てのページの1の行に `<a href="file_down.php?file_name=sample.pdf" onclick="…">` を置いて動かすと、そのリンクに `target="_blank"` が付いて `onclick` 属性がなく、そのセルの末尾にアイコンのボタンが3つの組が1つ足される。節を移って作り直しても、組は増えない
- 同じテストで、「sample.pdfをダウンロード」を押すと、`{ type: "eclass:downloadDirect", url: "https://eclass.doshisha.ac.jp/webclass/file_down.php?file_name=sample.pdf", filename: "sample.pdf" }` が送られる
- 同じテストで、`enableDirectDownload` をオフにすると、ボタンの組はなく、リンクの `onclick` 属性は残る
- 同じテストで、「sample.pdfをダウンロード」を押すと、ボタンに `aria-busy="true"` が付く。応答を `{ error: "DUET の URL のため、保存もプレビューもしませんでした。" }` にすると、ボタンが失敗の状態になり、`title` が「できませんでした: DUET の URL のため、保存もプレビューもしませんでした。」になる。応答を `{ success: true, downloadId: 1 }` にすると、ボタンは元の状態に戻る
- 実際の e-class で、目次の行に添付ファイルがある教材を開き、行のダウンロードのアイコンを押すと、そのファイルが保存される。添付ファイルの名前を押すと、新しいタブで開く

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-textbook-panel.test.js`）：`FILE-008` の名前を持つテスト
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：目次の行に添付がある教材で、行の末尾に3つのボタンが出た。ダウンロードのボタンで大きさが0でない PowerPoint のファイルが1つ増えた。添付の名前のリンクは `target="_blank"` で `onclick` がなく、押す（スクリプトから）と新しいタブで開いた
- 未確認：行の「保存先」と「プレビュー」のボタン

### FILE-009 課題・小テストの添付ファイルの保存ボタン

- 状態: Implemented
- 優先度: 必須

課題や小テストの解答の画面にある添付ファイルの横に、保存と「保存先を選んで保存」のボタンを足します。BetterE-class の `quiz-attachment-buttons.js` の動きです。

動くページ: 小テストのページ（FILE-004 と同じ4つ。全フレーム、`document_end`）。ただし、名前が `answer` のフレームの中のページで、親のページに名前が `button` のフレームがあるときだけ動きます。親に触れて例外が出たら動きません。

- `enableDirectDownload` に従わず、いつも足す（Q-ECORE-2 の決定、選択肢 A）
- `href` 属性に `file_down.php` を含み、`target="download"` の `<a>` を探す。見つかったリンクごとに、リンクの直後にボタンの組を足す。直後の要素がすでにボタンの組なら足さない
- ページを読み終えたときにリンクが1つもなければ、ページの変化を見張り、リンクにボタンを足せた時点でやめる。見張りは約 10 秒でやめる
- ボタンの共通の部品（[../architecture.md](../architecture.md) の部品の表の「共通の部品」）が読み込まれていなければ、何もしない
- 送る URL は、`href` が `http` で始まればそのまま、`/` で始まればオリジンを前に付け、それ以外は `<オリジン>/webclass/` を前に付けたもの。ファイル名は、クエリの `file_name`（デコードする）。なければ `download`
- ボタンはアイコンだけで、1つ目は名前「保存」、`title`「<ファイル名> をダウンロードします」で `eclass:downloadDirect` を送る。2つ目は名前「保存先を選んで保存」、`title`「保存先と名前を選んで保存します」で `eclass:downloadWithDialog` を送る。名前は BetterE-class のまま残す（Q-ECORE-3 と同じ考え方）
- 押すと処理中の状態になる。成功したら元に戻る。失敗したら失敗の状態になり、`title` が「保存できませんでした: <理由>」になる。理由は、Service Worker との通信の失敗の文か、応答の `error`

受け入れ条件:
- テストで、小テストのフレームを見立てたページの `answer` のフレームに `<a href="file_down.php?file_name=sample.pdf" target="download">` を置いて動かすと、リンクの直後にボタンが2つの組が1つ足される。同じ処理をもう1回走らせても増えない
- 同じテストで、親に `button` のフレームがない `answer` のフレームや、名前が `question` のフレームでは、ボタンは足されない
- 同じテストで、`enableDirectDownload` をオフにしても、ボタンは足される
- 同じテストで、「保存」を押して応答を `{ error: "DUET の URL のため、保存もプレビューもしませんでした。" }` にすると、ボタンの `title` が「保存できませんでした: DUET の URL のため、保存もプレビューもしませんでした。」になる
- 同じテストで、読み終えた約 1 秒後にリンクを足すと、ボタンの組が足される。約 11 秒後に足したリンクには、足されない
- 実際の e-class での確かめは、FILE-006 と同じく、メンテナーがその回の確かめのために使ってよいと認めた課題か小テストだけで行い、添付ファイルの「保存」を押すとファイルが保存されることを確かめる。解答の送信や提出のボタンは押さない。認められたものがないときは、見立てのページでのテストだけにし、実際の e-class では確かめていないと記録する

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-quiz-attachments.test.js`）：`FILE-009` の名前を持つテスト
- 未確認：実際の e-class では確かめていない。ゼミの演習の関連科目2つを調べ、成績と受験回数に影響しないと分かる小テストや課題は見つからなかった（開いていない未使用のレポートと、アンケートは対象にしていない）

### FILE-010 保存の係の保存とプレビュー

- 状態: Implemented
- 優先度: 必須

Service Worker の保存の係（[../architecture.md](../architecture.md) の部品の表）が、`eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile` を受けたときの動きを決めます。メッセージの形と応答の形は ECORE-004 が、URL を断る規則は ECORE-008 が決めます。BetterE-class の `background.js:168-302` の動きに、ECORE-008 の確かめを足したものです。中間ページの `fetch` は BetterE-class と同じく `redirect` を指定せず、`chrome.downloads.download` と `chrome.tabs.create` も、リダイレクトには従います。残る危険は、BetterE-class と同じく受け入れます（Q-ECORE-14 の末尾）。

保存（`eclass:downloadDirect` と `eclass:downloadWithDialog`）:

1. メッセージの `url` を ECORE-008 のとおり確かめる。DUET の URL なら、何も呼ばずに `{ error: "DUET の URL のため、保存もプレビューもしませんでした。" }` を返す。絶対の URL として解釈できなければ、何も呼ばずに `{ error: "URL を読み取れなかったため、保存もプレビューもしませんでした。" }` を返す。どちらでもなく、スキームが `http:` でも `https:` でもなければ、何も呼ばずに `{ error: "http と https 以外の URL のため、保存もプレビューもしませんでした。" }` を返す
2. `url` に `loadit.php` か `file_down.php` を含めば（中間ページ）、資格情報付き（`credentials: "include"`）で取りに行き、FILE-011 のとおり本物のファイルの URL を探す
   - `redirect` は指定せず、リダイレクトには BetterE-class と同じく従う。応答が成功でなければ `{ error: "Failed to resolve file URL (HTTP <状態番号>)" }` を返す。取得そのものが失敗したら、その例外の文を `error` にして返す
   - 見つからなければ `{ error: "ファイルのダウンロードリンクが見つかりませんでした。" }` を返す
   - 見つけた URL を、手順 1 と同じく確かめ、断るときは手順 1 の対応する `error` を返す（FILE-011 の「DUET の URL を選んだとき」）
   - 以下の手順では、見つけた URL を使う
3. メッセージの `rejectStreamManifest` が `true` で、URL が動画の配信の一覧（パスか、クエリのどれかの値が `.m3u8` で終わるもの）なら、保存せずに `{ streamOnly: true }` を返す
4. `chrome.downloads.download` を、`url`、`saveAs`（`eclass:downloadWithDialog` なら `true`、それ以外は `false`）、ECORE-006 で整えた `filename`（整えた結果がなければ渡さない）で呼ぶ。保存を始めたら `{ success: true, downloadId }`、断られたら `{ error: <Chrome の文> }` を返す

プレビュー（`eclass:previewFile`）:

1. 保存の手順 1、2 と同じ。中間ページで見つからなかったときの文は「ファイルのプレビューリンクが見つかりませんでした。」にする。動画の配信の一覧かどうかは確かめない
2. 開く URL を作る。ホスト名が `eclass.doshisha.ac.jp` なら、クエリの `_preview` を `1` にする（すでにあれば置き換える）。ほかのホストなら、URL を変えない（Q-ECORE-12）
3. `chrome.tabs.create` を、開く URL と `active: true` で呼ぶ。送り元のタブの位置が分かれば、`index` をその次にする。開いたら `{ success: true, tabId }`、失敗したら `{ error: <Chrome の文> }` を返す
4. `_preview=1` の付いた e-class の応答は、FILE-012 のルールで `Content-Disposition` が外れ、ダウンロードではなくタブの中に表示される

- 3つとも非同期で応答する（ECORE-004）
- `debugMode` がオンのときは、本物のファイルの URL が見つからなかったことを、中間ページの URL、HTML の長さ、候補の数、理由とともに、Service Worker のコンソールに出す。HTML の中身は出さない（Q-ECORE-9）
- 中間ページの HTML、見つけた URL、断った URL は保存しない（G-1）

受け入れ条件:
- 保存の係のテストで、`{ type: "eclass:downloadDirect", url: "https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf", filename: "sample.pdf" }` を渡すと、`fetch` は呼ばれず、`chrome.downloads.download` が `{ url: <同じ URL>, saveAs: false, filename: "sample.pdf" }` で1回呼ばれ、`{ success: true, downloadId }` が返る。`eclass:downloadWithDialog` では `saveAs: true` になる
- 同じテストで、`url` が `https://eclass.doshisha.ac.jp/webclass/loadit.php?file=sample.pdf` で、中間ページの HTML（見立て）に `<a href="/webclass/data/course01/sample.pdf" target="_blank">` があると、`fetch` が中間ページへ `credentials: "include"` で1回呼ばれ、`chrome.downloads.download` の `url` が `https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf` になる
- 同じテストで、中間ページが状態 500 を返すと `{ error: "Failed to resolve file URL (HTTP 500)" }`、HTML に候補がないと `{ error: "ファイルのダウンロードリンクが見つかりませんでした。" }` が返る
- 同じテストで、`rejectStreamManifest: true` と `url: "https://eclass.doshisha.ac.jp/webclass/data/course01/index.m3u8"` を渡すと、`chrome.downloads.download` は呼ばれず `{ streamOnly: true }` が返る。`rejectStreamManifest` がなければ、そのまま保存する
- 同じテストで、`{ type: "eclass:previewFile", url: "https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf?x=1" }` を、位置 3 のタブから渡すと、`chrome.tabs.create` が `{ url: "https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf?x=1&_preview=1", active: true, index: 4 }` で呼ばれる
- 同じテストで、ECORE-008 の受け入れ条件（DUET の URL の `url`、DUET のリンクだけを持つ中間ページ、大文字やポート番号付きの DUET の URL、絶対でない URL、`http:` と `https:` 以外の URL）がすべて満たされる
- 実際の e-class で、教材の操作パネル（FILE-007）の「保存先」を押すと、保存先を選ぶ画面が出て、選んだ場所に保存される

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-background.test.js`）：`FILE-010` の名前を持つテスト
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：教材の操作パネルの「保存」（保存）、「保存先」（保存の画面を出して保存）、「表示」（タブを開く）

### FILE-011 中間ページから本物のファイルの URL を探す

- 状態: Implemented
- 優先度: 必須

保存の係が中間ページの HTML から本物のファイルの URL を選ぶ規則を決めます。BetterE-class の `background.js:6-151` のとおりです。

候補の集め方:

- HTML を DOM として組み立てず、文字列から開始タグを読む。`<a>` の `href` と `target`、`<iframe>`、`<frame>`、`<embed>`、`<video>`、`<audio>`、`<source>` の `src`、`<object>` の `data` を読む。属性の値は、引用符あり（`"` と `'`）もなしも読み、文字参照（`&lt;`、`&gt;`、`&quot;`、`&#x…;`、`&#…;`、`&amp;`）を戻し、前後の空白を取り除く
- 空の値、`#` で始まる値、`javascript:`、`mailto:`、`data:` で始まる値（大文字と小文字を区別しない）は除く
- 値を中間ページの URL を基準に絶対の URL にする。解釈できない値は除く
- `<a>` の候補には、`target` が `_blank`（大文字と小文字を区別しない）かどうかを添える

選び方（上から順に試し、最初に当たったものを選ぶ。同じ段では HTML の中の順で最初のもの）:

| 順 | 選ぶ候補 |
|---|---|
| 1 | `<a>` の候補で、URL に `download.php` を含むもの（大文字と小文字を区別しない） |
| 2 | `<a>` の候補で、`target` が `_blank` で、拡張子が許す一覧にあるもの |
| 3 | `<a>` の候補で、拡張子が許す一覧にあるもの |
| 4 | 埋め込みの候補で、中間ページと同じオリジンにあり、URL に `download.php` を含むか、拡張子が許す一覧にあって授業のデータの URL であるもの |
| 5 | `<a>` の候補で、授業のデータの URL であるもの |

- 拡張子は、URL の `?` と `#` より前の部分の末尾の `.` のあとの英数字（小文字にする）。許す一覧は、FILE-003 の31個と同じ
- 授業のデータの URL は、中間ページと同じオリジンにあり、パスに `/webclass/data/`（大文字と小文字を区別しない）を含み、拡張子があって、それが `php`、`html`、`htm`、`js`、`css`、`m3u8` のどれでもないもの
- どの段にも当たらなければ、見つからなかったとする

DUET の URL を選んだとき:

- 選んだ URL が DUET の URL なら、保存とプレビューをやめ、ECORE-008 の文を返す。同じ中間ページのあとの段や、同じ段のあとの候補に e-class の URL があっても、それを選び直さない（Q-FILE-1 の決定、選択肢 A）
- 選んだ URL のスキームが `http:` でも `https:` でもないときも、同じく選び直さず、ECORE-008 の文を返す（Q-ECORE-15 の決定）
- 理由は次の3つである
  - 選び方は BetterE-class と同じに保つ。ECORE-008 は「中間ページから見つけた本物のファイルの URL」を確かめる規則で、選び方は変えない。選び方を変えなければ、e-class の URL だけの中間ページでは BetterE-class とまったく同じファイルを選ぶ
  - DUET の候補を飛ばすと、ページの作り手が示したファイル（いちばん確かな段の候補）ではなく、あとの段の別のファイル（ページの中のほかの資料など）を、利用者に知らせずに保存するおそれがある
  - 断れば、利用者には ECORE-008 の文が見え、リンクを自分で開くかどうかを選べる。選んだ DUET の URL へは、保存の係から何も送らない。e-class の URL が DUET へリダイレクトする場合は、この確かめでは防げず、BetterE-class と同じく受け入れる（Q-ECORE-14 の末尾）

受け入れ条件:
- テストで、中間ページの URL を `https://eclass.doshisha.ac.jp/webclass/loadit.php?file=a` とし、次の HTML（見立て）から選ぶと、それぞれ右の URL になる
  - `<a href="data/x.txt"></a><a href="/webclass/download.php?id=1"></a>` → `https://eclass.doshisha.ac.jp/webclass/download.php?id=1`（順 1 が順 3 より先）
  - `<a href="a.pdf"></a><a href="b.pdf" target="_BLANK"></a>` → `…/webclass/b.pdf`（順 2）
  - `<a href='c.docx?x=1&amp;y=2'>` → `https://eclass.doshisha.ac.jp/webclass/c.docx?x=1&y=2`（順 3、文字参照を戻す）
  - `<iframe src="/webclass/data/course01/sample.pdf"></iframe>` → `https://eclass.doshisha.ac.jp/webclass/data/course01/sample.pdf`（順 4）
  - `<iframe src="https://example.com/data/sample.pdf"></iframe>` → 見つからない（順 4 は同じオリジンだけ）
  - `<a href="/webclass/data/course01/sample.key"></a>` → `…/webclass/data/course01/sample.key`（順 5）
  - `<a href="#"></a><a href="javascript:void(0)"></a><a href="/webclass/data/x.php"></a>` → 見つからない
- 保存の係のテストで、中間ページの HTML（見立て）が `<a href="https://duet.doshisha.ac.jp/gakusei/sample.pdf" target="_blank"></a><a href="/webclass/data/course01/sample.pdf"></a>` のとき、`fetch` は中間ページへの1回だけで、`chrome.downloads.download` と `chrome.tabs.create` は呼ばれず、`{ error: "DUET の URL のため、保存もプレビューもしませんでした。" }` が返る
- 保存の係のテストで、中間ページの HTML（見立て）が `<a href="view-source:https://duet.doshisha.ac.jp/x.pdf" target="_blank"></a><a href="a.pdf"></a>` のとき、`fetch` は中間ページへの1回だけで、`a.pdf` は選び直さず、`{ error: "http と https 以外の URL のため、保存もプレビューもしませんでした。" }` が返る

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-background.test.js`）：`FILE-011` の名前を持つテスト。`http:` と `https:` 以外の URL を選んだときの条件は、`ECORE-008` の名前を持つテスト
- 実際の e-class では確かめていない（中間ページの形ごとの確かめ）

### FILE-012 プレビューの応答から `Content-Disposition` を外す

- 状態: Implemented
- 優先度: 必須

プレビュー（FILE-010）で開いた e-class のファイルを、ダウンロードではなくタブの中に表示させます。ルールセット `eclass_headers` のルールの ID 2 で、BetterE-class の `rules.json:19-35` と同じ中身にします。

| 項目 | 値 |
|---|---|
| `id` | `2` |
| `priority` | `1` |
| `action` | `{ "type": "modifyHeaders", "responseHeaders": [{ "header": "Content-Disposition", "operation": "remove" }] }` |
| `condition.urlFilter` | `\|\|eclass.doshisha.ac.jp/*_preview=1*` |
| `condition.resourceTypes` | `main_frame`、`sub_frame` |

- `_preview=1` は保存の係が付ける印で、e-class にとって意味のないクエリである。e-class のサーバーの動きは変えない
- 設定では切り替えない。ルールセットの有効・無効は BASE-006 が決める（COEX-003）
- `eclass_headers` のルールは、FILE-002 の ID 1 と、この ID 2 の2つだけにする（BASE-004）

受け入れ条件:
- テストで `eclass_headers` のルールのファイルを読むと、ルールは ID 1 と 2 の2つだけで、ID 2 の `priority`、`action`、`condition` が上の表と一致する
- 実際の e-class で、教材の操作パネルの「表示」を押すと、隣のタブの URL に `_preview=1` が付き、PDF がタブの中に表示され、ダウンロードの一覧に何も増えない

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-background.test.js`）：`FILE-012` の名前を持つテスト
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：教材の「表示」で開いたタブは、PDF を保存せずに表示した。DUET の保護をオフにした状態でも同じだった
- 未確認：タブが隣に開くこと（FILE-010 のテストで確かめた）

### FILE-013 ファイルの機能が送るリクエスト

- 状態: Implemented
- 優先度: 必須

この文書の機能が e-class へ送るリクエストの経路を1か所にまとめ、どれも送る前に ECORE-008 で URL を確かめることを決めます。確かめるのは送る前の URL で、送ったあとのリダイレクトは BetterE-class と同じく従い、残る危険は受け入れます（Q-ECORE-14 の末尾）。どの経路も、利用者がボタンを押したときだけ動きます（e-class の P-1）。決まった間隔での取得や、ページを開いただけでの取得はしません。

| 経路 | 動く場所 | 始まる操作 | ECORE-008 の確かめ | 決める要件 |
|---|---|---|---|---|
| 中間ページの取得（`fetch`、資格情報付き） | Service Worker の保存の係 | 保存とプレビューのボタン（FILE-005〜FILE-009） | 取りに行く前に、メッセージの `url` を確かめる | FILE-010 |
| ファイルの保存（`chrome.downloads.download`） | Service Worker の保存の係 | 保存のボタン | 呼ぶ前に、メッセージの `url`、または中間ページから選んだ URL を確かめる | FILE-010、FILE-011 |
| プレビューのタブ（`chrome.tabs.create`） | Service Worker の保存の係 | プレビューのボタン | 呼ぶ前に、同上 | FILE-010、FILE-011 |
| ファイルの直接の取得（`fetch`、資格情報付き）と、リンクの `download` 属性での保存 | コンテンツスクリプト | FILE-005 と FILE-006 の「ダウンロード」で、中間ページでない URL | 取りに行く前に、その URL を確かめる | FILE-005 |

- 断ったときの文は、どの経路でも「DUET の URL のため、保存もプレビューもしませんでした。」（ECORE-008）。絶対の URL として解釈できない URL を断ったときは「URL を読み取れなかったため、保存もプレビューもしませんでした。」（ECORE-008）。保存の係が `http:` と `https:` 以外の URL を断ったときは「http と https 以外の URL のため、保存もプレビューもしませんでした。」（ECORE-008、Q-ECORE-15）。画面にどう出すかは、ボタンを持つ要件が決める（FILE-005〜FILE-009 は、どれも画面に出す）
- 中間ページの取得とファイルの直接の取得の `fetch` には `redirect` を指定せず、リダイレクトには BetterE-class と同じく従う。`chrome.downloads.download` と `chrome.tabs.create` も同じである。残る危険は受け入れる（Q-ECORE-14 の末尾）
- 上の表にない経路で、この文書の機能がリクエストを始めることはない。FILE-003、FILE-004、FILE-008 のリンクの開き方を変える処理は、利用者がリンクを押したときの移動で、Deffica からは送らない（ECORE-008 の対象外）。FILE-002 と FILE-012 のルールは、応答のヘッダーを変えるだけである
- 教材の動画の取得は [textbook-video.md](textbook-video.md) の VIDEO-008 が決める

受け入れ条件:
- `extension/` の、この文書の機能のコンテンツスクリプトを検索すると、`fetch` を呼ぶのは FILE-005 の「ダウンロード」の1か所だけで、その前に ECORE-008 の確かめの処理を呼んでいる
- 保存の係のテストで、ECORE-008 の受け入れ条件と FILE-011 の DUET の候補の条件がすべて満たされる
- FILE-005 のテストで、DUET の URL の直接の取得が起きないことの条件が満たされる
- 実際の e-class でトップページから教材を開き、何も押さずに 1 分待つ間、DevTools のネットワークに、Deffica のスクリプトが始めた e-class へのリクエストが1つもない（締切課題リスト `DUE` の取得は除く）

確認方法: 次のテストと手動の確認。

- テスト（`tests/eclass-attachments.test.js`）：`FILE-013` の名前を持つテスト
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：コースのページから PDF の節がある教材を開いて60秒待つ間、タブの通信に追加の `loadit` の取得はなかった
- 未確認：受け入れ条件のとおりにトップページから開くこと、Service Worker の通信、締切の取得の回数

## 確かめていないこと

`tabs` 権限なしで `chrome.tabs.create` に `index` を指定して呼べることは、2026-12-13 に確かめました（[../../../architecture.md](../../../architecture.md) の BASE-005 の確認方法）。保存の係がプレビューのタブを開くことは、FILE-010 を実装するときに確かめます。

| 内容 | 関係する要件 |
|---|---|
| フレームの PDF のボタン（FILE-005 の表の4行目）は、`<frame>` の親がフレームセットのときは足さない。`<frame>` は HTML の決まりではフレームセットの中にしか置けないので、BetterE-class でもこのボタンが出る場面はないとみられる。実際の e-class で出る画面があるかは確かめていない | FILE-005 |
| 添付ファイルのリンクで、`href` 属性に `.pdf` を含み `target="_blank"` も持つものが実在するか。あれば、`enableAttachmentTab` がオンのとき、FILE-005 の組が1つのリンクに2つ付く（BetterE-class の動きのとおりに移し、確かめるまで重ならない処理は足さない） | FILE-005 |
| 課題・小テストの `answer` のフレームの添付ファイルのリンクが、`onclick` に `filedownload` を持つか。持つなら、FILE-005 と FILE-009 の両方のボタンが同じリンクに付く | FILE-005、FILE-009 |
| `loadit.php?action=providePDF` のページの最初の `target="_blank"` のリンクが、いつも資料の PDF を指すか | FILE-007 |

## 未決事項

どれも、メンテナーが段階 1 の受け入れのときに決めます。2026-12-11 に、どれも勧める答えのとおりに決まり、要件はその答えで書いています。Q-FILE-4 は、勧める答えが BetterE-class の動きを変えるので、決まるまでは要件（FILE-008）を BetterE-class のとおりに書いていました。決まったので、FILE-008 を答えのとおりに書き直しました。Q-FILE-2〜Q-FILE-5 は、BetterE-class の文書とコードの食い違い、または文書に書かれていないコードの動きで、どれもコードの動きを残すことを勧めます（[../../../product.md](../../../product.md) の「含める機能」のとおり、機能を減らさずに移すため）。

### Q-FILE-1 中間ページで選んだ候補が DUET の URL のとき

BetterE-class の保存の係は、中間ページの候補を5つの段の順に試し、最初に当たったものを選びます（`background.js:125-151`）。ホストは確かめません（Q-ECORE-12）。Deffica は、選んだ URL を ECORE-008 で確かめます。選んだ候補が DUET の URL で、同じページのあとの候補に e-class の URL があるときの扱いを決める必要があります。

- 選択肢 A：保存とプレビューをやめ、ECORE-008 の文を返す。選び方は BetterE-class のまま変えない
- 選択肢 B：DUET の URL の候補を飛ばして選び続け、次に当たった e-class の URL を保存する。ページの作り手が示したものと違うファイルを、利用者に知らせずに保存するおそれがある。選び方が BetterE-class と変わる

勧める答え：選択肢 A。理由は FILE-011 の「DUET の URL を選んだとき」に書いた。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-FILE-2 目次の添付ファイルのリンクの開き方と、従う設定

BetterE-class の文書は、「ポップアップ防止」を「添付資料リンクをクリックしても、ポップアップウィンドウは開かず、新しいタブで開きます」と書き（`docs/BetterE-class.md:83-84`）、設定画面は、これを「添付ファイルを新しいタブで開く」（`enableAttachmentTab`）の説明にしています（`popup.html:131-132`）。コードでは、教材の目次（章のフレーム）の添付ファイルのリンクを新しいタブで開く処理は、`textbook-chapter-buttons.js:588-603` にあり、`enableDirectDownload` がオンのときだけ動きます。`attachment-opener.js` は章のフレーム（`txtbk_show_chapter.php`）では読み込まれません（`manifest.json:138-154`、`:173-188`）。そのため、目次のリンクは `enableAttachmentTab` を切っても新しいタブで開き、`enableDirectDownload` を切ると別ウインドウに戻ります。

- 選択肢 A：コードのとおり、目次のリンクの開き方は `enableDirectDownload` に従わせる
- 選択肢 B：目次のリンクの開き方を `enableAttachmentTab` に従わせ、ボタンだけを `enableDirectDownload` に従わせる。設定と動きの対応は分かりやすくなるが、BetterE-class と動きが変わる

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-FILE-3 目次の行の「プレビュー」は PDF 以外でも押せる

BetterE-class の文書は、操作パネルの「表示」を「新しいタブでプレビュー表示（PDFのみ）」と書き、目次の行の添付ファイルには「同じ3つの操作」が出ると書いています（`docs/BetterE-class.md:39`、`:41`）。コードでは、操作パネルの「表示」は PDF でなければ押せませんが（`textbook-chapter-buttons.js:518-525`、`:580-582`）、目次の行の「プレビュー」は拡張子を確かめず、どのファイルでも `previewFile` を送ります（`textbook-chapter-buttons.js:701-719`）。PDF でないファイルは、ブラウザが表示できなければ、プレビューのタブからダウンロードになります。

- 選択肢 A：コードのとおり、目次の行の「プレビュー」はいつも押せるようにする
- 選択肢 B：PDF でないときは、操作パネルと同じく押せない状態にする。BetterE-class と動きが変わる

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。

### Q-FILE-4 目次の行のボタンは失敗を画面に出さない

目次の行のボタン（`textbook-chapter-buttons.js:661-719`）は、Service Worker の応答に `error` があっても、コンソールに出すだけで、ボタンの見た目も知らせも変えません。添付ファイルの保存ボタン（`attachment-opener.js:387-392`）と課題・小テストの保存ボタン（`quiz-attachment-buttons.js:92-104`）は、ボタンを失敗の状態にして、理由を `title` に出します。BetterE-class の文書は、この違いを書いていません。目次の行のボタンは、いつも `file_down.php` の中間ページの URL を送るので、Deffica では、中間ページから選んだ URL が DUET の URL のときに保存の係が断っても（FILE-011、ECORE-008）、利用者には何も起きなかったように見えます。

- 選択肢 A：コードのとおり、コンソールにだけ出す
- 選択肢 B：FILE-005 と同じく、処理中と失敗の状態を表示し、`title` を「できませんでした: <理由>」にする。ECORE-008 の文が利用者に見えるようになる。BetterE-class にない表示が増える

勧める答え：選択肢 B。DUET の URL を断ったことが、どの保存のボタンでも利用者に見えるようにするため。変えるのは表示だけで、送るメッセージは変わらない。受け入れられたら、FILE-008 を書き直し、この文書の「利用者から見た動き」と FILE-011、FILE-013 の、目次の行のボタンを除く但し書きを外す。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 B。FILE-008 を書き直し、この文書の「利用者から見た動き」と FILE-011、FILE-013 の、目次の行のボタンを除く但し書きを外した。

### Q-FILE-5 「新しいタブで開く」の範囲と、科目の中のリンクの `target`

BetterE-class の文書は、「新しいタブで開く」を「ファイルを自動的に新しいタブで表示します」とだけ書いています（`docs/BetterE-class.md:30-31`）。コードでは、動くのは提出済みレポートのページ（`/webclass/course.php/*/my-reports*`）だけです（`manifest.json:56-62`）。また、同じページの科目の中のリンク（`/webclass/course.php/` で始まり、ファイルらしくないもの）から `target="_blank"` を外す処理は、`enableNewTab` がオフでも動きます（`content.js:42-48`、`:61-71`）。文書はこの処理を書いていません。

- 選択肢 A：コードのとおり、レポートのページだけで動かし、`target` を外す処理は設定によらず動かす
- 選択肢 B：`target` を外す処理も `enableNewTab` に従わせる。オフにしたときに、e-class 本来の開き方に完全に戻るが、BetterE-class と動きが変わる

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。
