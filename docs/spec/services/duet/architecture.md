# 全体の仕組み

- 状態: Accepted
- 要件 ID の接頭辞: `CORE`、`NOTICE`
- 最終更新: 2026-12-18

各機能の仕様が共通して使う言葉、拡張機能の中の部品、保存する情報、画面に出すお知らせを定めます。機能ごとの仕様（`features/`）は、この文書の言葉を使って書きます。DUET 側の挙動は [platform.md](platform.md) を前提にします。

## 用語

| 用語 | 意味 |
|---|---|
| 画面 ID | DUET の画面を見分ける ID。画面のフォームの `action` の末尾のファイル名（例：`FB17001G`）。アドレスバーの URL は使わない |
| メニュー画面 | サイドメニューかヘッダーの「ホーム」から直接開ける画面。一覧は [platform.md](platform.md) の「画面 ID とメニュー」の表のとおり |
| 詳細画面 | メニュー画面以外の画面。一覧の行を押して開く画面など |
| 戻り先のメニュー画面 | 詳細画面を開く前に、そのタブで最後に表示していたメニュー画面。メニュー画面ではその画面自身 |
| フォームの型 | ある画面のフォームの `action` と hidden 項目（名前と値）の組。DUET に送信するときの形を決める |
| 最新の画面 | DUET のサーバーが「現在の画面」だと考えている画面。拡張機能が最後に正常な応答を受け取った画面で、そのフォームの型も含む |
| 最新のタブ | 最新の画面を表示しているタブ。ないこともある |
| 古いタブ | 最新のタブ以外で、DUET の画面を表示しているタブ |
| 共通の操作 | どの画面にもあるフォーム（`unloadform`、`member`、`menuform`）の送信。サイドメニュー、ヘッダーの「ホーム」（`unloadform:goHome`）、言語やスマホ版の切り替えがこれに当たる。ログアウトは Ajax なので別に扱う（CORE-006） |
| 画面固有の操作 | `form1` の操作。一覧の行の選択、登録や送信のボタン、ダウンロードなど |
| 着地ページ | `https://duet.doshisha.ac.jp/deffica-landing`。DUET には存在しないパスで、サーバーは 404 を返すだけでセッションに影響しない（E-011、E-041）。拡張機能が GET を止めたときに、タブをいったんここに移す |
| 入り直し | 壊れたセッションの代わりに、入場ページ（`FB01090G.html`）から新しいセッションを始めること（E-010） |
| エラー画面 | DUET が返す「ページ間の移動でエラーが発生しました」または「認証エラー」の画面 |

## 部品

拡張機能は次の部品で動きます。部品の分け方はファイルの分け方を縛りませんが、責任の境目はこの表に従います。

| 部品 | 動く場所 | 責任 |
|---|---|---|
| 送信係 | Service Worker | DUET へのリクエストを1つずつ順に送る。最新の画面を記録する。拡張機能から DUET へのリクエストは、すべてここを通す |
| 画面の見張り | コンテンツスクリプト（DUET の画面） | 画面が読み込まれたら、画面 ID とフォームの型を送信係に知らせる。DUET の送信を横取りして送信係に回す |
| 早期フック | ページのスクリプト（`world: "MAIN"`、`document_start`） | DUET のスクリプトより先に動き、送信と「戻る」の監視を差し替える |
| 遮断ルール | `declarativeNetRequest` の静的ルール | `/gakusei/html/` への画面としての GET を着地ページに付け替える |
| 着地ページの係 | コンテンツスクリプト（着地ページ） | 付け替えられたタブを、DUET の画面に開き直す |
| お知らせ帯 | コンテンツスクリプト | 画面の上部に、拡張機能からのお知らせを表示する |
| 設定画面 | ポップアップ（ツールバーのアイコン） | Deffica の設定画面（UI-001）の「DUET」の見出しの下に、DUET の機能ごとのスイッチを表示し、`chrome.storage.local` の `deffica:duet:settings` に保存する。DUET には何も送らない（[features/settings.md](features/settings.md)） |

## 共通の要件

### CORE-001 画面を記録する

- 状態: Implemented
- 優先度: 必須

DUET の画面（`/gakusei/html/` 以下でエラー画面でないもの）が読み込まれるたびに、その画面 ID とすべてのフォームの型を記録し、最新の画面とする。そのタブを最新のタブとする。

遮断ルールがあるため、`/gakusei/html/` の画面が GET で表示されることはない。画面が表示されたなら、それは DUET への POST の応答であり、最新の画面だとみなせる。

受け入れ条件:
- タブ A でサイドメニュー「お知らせ」を押すと、最新の画面が `FB01701G` になり、最新のタブがタブ A になる
- 記録した情報は、`chrome.storage.session` 以外に保存しない

### CORE-002 タブごとの画面を記録する

- 状態: Implemented
- 優先度: 必須

タブごとに、表示している画面 ID、戻り先のメニュー画面、そのタブで表示した画面の履歴（「戻る」で使う。[back-navigation.md](features/back-navigation.md)）を記録する。

記録は、そのタブの DUET のオリジンの `sessionStorage` に置く。`sessionStorage` は、再読み込み、Chrome によるタブの破棄と再読み込み、タブの複製のどれでも、そのタブ（複製では複製先のタブ）に引き継がれる（E-024）。そのため、着地ページの係は Service Worker に問い合わせずに、そのタブが直前に表示していた画面を知ることができる。あわせて、記録を書いたタブの ID も書いておき、複製されたタブ（ID が違う）を見分けられるようにする。

`sessionStorage` に書くのは、画面 ID、タブの ID、履歴（画面 ID の並び）だけにする。フォームの型やトークンは書かない。

受け入れ条件:
- タブ A でホーム、登録科目一覧、科目の詳細画面と進むと、タブ A の画面は詳細画面、戻り先のメニュー画面は `FB17001G` になる
- タブ A を再読み込みしても、複製しても、着地ページで記録を読める

### CORE-003 DUET への送信を1つずつ順に送る

- 状態: Implemented
- 優先度: 必須

DUET への POST（画面の送信と、拡張機能の `fetch`）は、送信係が1つずつ順に送る。前の送信の応答が返り、最新の画面を更新し終えてから、次の送信を始める。待っている送信は、受け付けた順に送る。

画面の送信は、送信先のタブで次の画面の読み込みが始まった時点では終わりとせず、CORE-001 の記録が済んだ時点で終わりとする。30秒たっても記録が届かない場合は、その送信は失敗したものとして扱い、次の送信に進む。このとき最新の画面は変えない。

受け入れ条件:
- 2つのタブでサイドメニューを続けて素早く押しても、どちらのタブもエラー画面にならない

### CORE-004 DUET の送信を横取りする

- 状態: Implemented
- 優先度: 必須

DUET の画面で送信が起きたら（DUET の `_doAction3` などから `form.submit()` が呼ばれたとき）、すぐには送らずに送信係に回す。送信係は、送信元のタブと操作の種類から次のどれかを選ぶ。

| 送信元 | 操作 | 扱い |
|---|---|---|
| 最新のタブ | すべて | そのまま送る |
| 古いタブ | 共通の操作 | フォームの `action` と画面 ID を含む hidden 項目名を最新の画面のものに書き換えて送る（E-004）。詳細は [multi-tab.md](features/multi-tab.md) |
| 古いタブ | 画面固有の操作 | 送らない。詳細は [multi-tab.md](features/multi-tab.md) |

注記：元の拡張機能と同時に有効になり、COEX-002（[../../architecture.md](../../architecture.md)）で DUET の機能を止めている間は、送信をこの表より先に COEX-002 で判断する。止めるのをやめたあとも開いている、止める前に読み込まれた画面（番号が止めた時点の番号以下の画面）からの送信は、この表より先に COEX-004 で判断し、共通の操作でも書き換えて送らずに取り消す。

受け入れ条件:
- 最新のタブでの操作は、拡張機能がない場合と同じ結果になる
- `checkOnceTime` による二重送信の防止や、`hakiCheck` の確認ダイアログは、拡張機能がない場合と同じように働く

### CORE-005 ダウンロードの送信

- 状態: Implemented
- 優先度: 必須

アクション名に `Download` を含む `form1` の送信（`doDownload`、`doTyuiZikoDownload` など。E-018）は、ダウンロードとして扱う。ダウンロードは画面が移らないため、CORE-003 の「記録が済んだ時点」が来ない。送信係は、送信してから3秒たった時点で、この送信を終わったものとする。最新の画面は変えない。

ダウンロードの前後で、サーバーの現在の画面は変わらない（E-022）。

受け入れ条件:
- 最新のタブで登録科目一覧のダウンロードを押すとファイルが保存され、その後サイドメニューを押してもエラー画面にならない
- 古いタブでダウンロードを押すと、TAB-002 のとおり止まる

### CORE-006 ログアウトを見分ける

- 状態: Implemented
- 優先度: 必須

DUET のログアウトは、フォームの送信ではなく Ajax で `unloadform:closeWindow` を送る（E-021）。早期フックで、DUET の画面からの XHR のうち、送信内容の `unloadform:__link_clicked__` が `unloadform:closeWindow` のものを見分け、送信係に知らせる。送信係は、この時点でログアウトした状態とし（TAB-005）、あわせて最新の画面の記録を消す。元の拡張機能 v0.4.0 も同じ動きである（[`background.js:427-431`](https://github.com/kmch4n/BetterDuet/blob/v0.4.0/extension/background.js#L427-L431) の `loggedOut = true; latest = null`）。この記録の消し方は仕様を元のコードに合わせて書いたもので、動きは変わらない。ログアウトしたあとに着地ページで画面を開こうとしても、GUARD-002 と GUARD-003 のとおり入り直さず、入場のときだけ GUARD-003 で入り直す。

この XHR 自体は止めず、書き換えもしない。古いタブからのログアウトで DUET がエラーを返しても、利用者の意図はログアウトなので結果は同じになる。

E-018 の範囲では、ログアウト以外に Ajax で DUET に送る操作は見つかっていない。見つかった場合は、CORE-003 の順番に含めるかをこの文書に追記してから扱う。

受け入れ条件:
- どれかのタブで LOGOUT を押して確認ダイアログで「OK」を押すと、ログアウトした状態になる（TAB-005 の受け入れ条件で確かめる）

### CORE-007 ポップアップには手を加えない

- 状態: Implemented
- 優先度: 必須

シラバス、得点分布、授業公開など、DUET がポップアップで開くページ（E-018）には手を加えない。これらは `/gakusei/html/` の画面ではないため、遮断ルールにも当たらない。

例外として、`openUrl` で外部の URL を開くリンク（メッセージの「参照URL」、マニュアルの PDF など）は、[features/external-links.md](features/external-links.md) の LINK-001 のとおり、新しいタブで開く普通のリンクに書き換える（2026-10-19 に変更）。

受け入れ条件:
- 登録科目一覧でシラバスを開くと、拡張機能がない場合と同じくポップアップでシラバスが開く

### CORE-008 権限とデータの扱い

- 状態: Implemented
- 優先度: 必須

この要件は、DUET の部品が必要とする権限と、DUET の部品が保存するデータの扱いを決めます。統合後の `manifest.json` の権限、ホストの権限、対応する Chrome の最低バージョンは、拡張機能全体の分を BASE-005 が決めます（[../../architecture.md](../../architecture.md)）。

権限:

- DUET の部品が使うホストの権限は `*://duet.doshisha.ac.jp/*` だけにする
- DUET の部品が使う Chrome の権限は `storage` と `declarativeNetRequest` だけにする。`declarativeNetRequest` は、ルールセット `duet_guard`（BASE-004、[GUARD-001](features/session-guard.md)、GUARD-004）に使う
- BASE-005 にあるほかの権限（`downloads`、`clipboardWrite`、`management`）は、DUET の部品は使わない。DUET の部品にほかの権限やホストが必要になったら、この要件と BASE-005 を先に変え、メンテナーの承認を得る

データ:

- 最新の画面とフォームの型は `chrome.storage.session` に置く。フォームの型にはセッションのトークンが含まれるため、ディスクに書き出す場所（`chrome.storage.local` など）やページから読める場所（`sessionStorage` など）には置かない
- タブごとの画面と履歴は、CORE-002 のとおり DUET のオリジンの `sessionStorage` に置く
- 画面の内容（氏名、成績、科目名など）は記録しない
- 設定画面のスイッチ（SET-002）は `chrome.storage.local` の `deffica:duet:settings` に置く。スイッチの真偽値だけで、DUET の画面の内容もトークンも含まない
- キーの名前は BASE-002 に従う（`deffica:duet:` で始める）
- DUET の部品は、DUET 以外へは何も送らない（G-1）

受け入れ条件:
- テストで `manifest.json` を読むと、`host_permissions` に `*://duet.doshisha.ac.jp/*` があり、`permissions` に `storage` と `declarativeNetRequest` があり、`declarative_net_request.rule_resources` に ID が `duet_guard` のルールセットがある。一覧全体が過不足ないかは、BASE-005 の受け入れ条件で確かめる
- `extension/` の DUET の部品のコード（DUET のコンテンツスクリプト、早期フック、着地ページの係、Service Worker の DUET の処理）を検索すると、`chrome.downloads` と `chrome.management` の呼び出しも、クリップボードに書き込む処理（`navigator.clipboard`、`document.execCommand("copy")`）もない
- DUET の画面をサイドメニューで3つ移ったあとに `chrome.storage.local` を調べると、`deffica:duet:` で始まるキーは `deffica:duet:settings` だけで、その値は真偽値の項目だけを持つ
- ブラウザを閉じて開き直すと、`chrome.storage.session` に最新の画面とフォームの型が残っていない

### CORE-009 対応する Chrome の最低バージョン

- 状態: Implemented
- 優先度: 推奨

`manifest.json` に `"minimum_chrome_version": "111"` を書き、それより古い Chrome には入れられないようにする。

理由：早期フック（CORE-004）は `content_scripts` の `world: "MAIN"` で DUET のスクリプトより先に動く必要があり、この指定は Chrome 111 から使える。MAIN world で動かないと DUET の `form.submit()` を横取りできず、古いタブからの送信がそのまま DUET に届いてセッションが壊れる（P-1）。ほかに使っている `MessageSender.documentId`（106 以降）と `chrome.storage.session`（102 以降）は、111 なら使える。

受け入れ条件:
- `manifest.json` に `minimum_chrome_version` が `"111"` で書かれている（`tests/manifest.test.js` で確かめる）
- README の導入手順に、Chrome 111 以降が必要と書かれている

2026-10-19 にメンテナーが承認した（Issue #6）。

## お知らせ帯

拡張機能が利用者に伝えることがあるとき、DUET の画面の上部（`#contents` の先頭）に帯を出します。着地ページでは、ページの中央に同じ内容を出します。

### NOTICE-001 お知らせ帯の表示

- 状態: Implemented
- 優先度: 必須

- 帯には、種類に応じた色、本文、必要ならボタンを1つ置く
- 帯は右端の「×」で閉じられる。閉じなくても、次に画面が移れば消える
- 同じ帯を重ねて出さない
- 種類が「注意」の帯は `role="alert"`、それ以外は `role="status"` にする
- ボタンはキーボードで操作できる

| 種類 | 使う場面 |
|---|---|
| 情報 | 拡張機能が画面を開き直したことを伝える |
| 注意 | 操作を止めたことを伝え、次にできることを示す |

文言は、それぞれの機能の仕様で `NOTICE` の表として定めます。

受け入れ条件:
- 帯が出ている状態で画面の操作を続けられる（帯が画面の操作を隠さない）
- Tab キーで帯のボタンと「×」に移動でき、Enter で押せる

### NOTICE-002 見た目を DUET にそろえる

- 状態: Implemented
- 優先度: 必須

拡張機能が画面に出すもの（お知らせ帯、着地ページ）は、DUET の画面の一部に見えるようにする。BetterE-class が e-class にそろえたのと同じ考え方で、DUET の実際のスタイルを測った値をデザイントークン（`extension/duet/content/tokens.css` の `--dfd-*`）にし、部品はトークンだけを参照する。

| 部品 | DUET でまねる要素 | 主な値（2026-10-17 に実測。E-029） |
|---|---|---|
| 帯の外枠と見出し | `div.block` と `h3`（受信ボックスなど） | 背景 `rgb(50,100,150)`、見出しは白・18px・太字、内側の余白 10px 10px 10px 15px |
| 帯の本文 | `p.message`（各画面の説明文の枠） | 背景 `rgb(243,243,243)`、角丸 5px、余白 10px、白い 1px の枠線 |
| 操作ボタン | `input[type=button]`（検索ボタンなど） | 灰色 `rgb(221,221,221)` に `/front/images/global/button_bg.png`（左端の「›」）、枠線 `rgb(204,204,204)`、角丸なし |
| 「注意」のバッジ | 入力欄の「必須」バッジ | オレンジ地に白文字。DUET の色のままでは文字のコントラストが足りないため、`oklch(52% 0.15 45)` に暗くして 4.5:1 を確保 |
| 文字 | 本文 | Meiryo 系、13px、行の高さ 20px |
| 着地ページ | 上の帯と同じブロック1つ | 見出し「DUET」、本文「DUET を開いています…」、下に小さく「Deffica」 |

- 帯の見出しは「Deffica からのお知らせ」とし、DUET 自身の表示と区別できるようにする
- 色は OKLCH のトークンとして持ち、CSS に直接の色の値を書かない
- DUET のクラス名（`.block` など）は使わず、`dfd-` で始まる独自のクラスで同じ見た目を作る。DUET の CSS が変わっても崩れず、DUET のスクリプトにも触れられないようにするため
- DUET の見た目が変わったら、測り直してトークンを更新し、この表と [platform.md](platform.md) を直す

受け入れ条件:
- お知らせ帯が、DUET の「受信ボックス」などのブロックと並べて違和感がない（同じ青、同じ見出しの大きさ、同じ余白）
- 「この画面を開き直す」ボタンが、DUET の「検索」ボタンと同じ見た目である
- 注意の帯には「注意」のバッジが付き、情報の帯には付かない

## 未決事項

Deffica が BetterDuet と同時に有効になっても互いに取り違えないよう、BetterDuet から引き継いだ名前を変える必要があります（Q-BASE-8）。ここでは、変える名前と、変えないと何が起きるかを挙げます。新しい名前は、Q-BASE-2（保存のキー）、Q-BASE-3（UI の接頭辞）、Q-BASE-4（ルールセットの ID）の規則が決まってから決めます。

DUET の要件は BetterDuet から取り込んだ時点の `Accepted` を引き継いでいますが、次の要件と表に書かれた BetterDuet の名前は、Q-CORE-1〜Q-CORE-6 と Q-NOTICE-1 で新しい名前が決まりました。次の要件と表は、決まった名前に書き直しました（用語の表の「着地ページ」、NOTICE-002、[GUARD-001](features/session-guard.md)、GUARD-004、[SET-003](features/settings.md)）。以下の各項目の「今の名前」は書き直す前の名前で、経緯として残しています。Q-CORE-7 は名前ではなく、CORE-008 の権限の扱いです。

### Q-CORE-1 着地ページのパスと要素の ID

今の名前は、着地ページのパス `/betterduet-landing`（`manifest.json` の `matches`、遮断ルールの付け替え先、着地ページの係が使う）と、要素の ID `betterduet-landing`（着地ページ）、`betterduet-notice`（お知らせ帯）です。

変えないと、同じパスを BetterDuet と Deffica の両方の遮断ルールが付け替え先にし、両方の着地ページの係が同じページで動きます。同じ ID の要素が二重にでき、片方が相手の要素を取り除いたり、書き換えたりします。

決める人と時期：メンテナーが、段階 1 で DUET の仕様を Deffica に合わせて直すときに決めます。

決定（2026-12-10、メンテナー）：着地ページのパス `/betterduet-landing` は `/deffica-landing` に、着地ページの要素の ID `betterduet-landing` は `deffica-landing` に、お知らせ帯の要素の ID `betterduet-notice` は `dfd-notice` に変える。

### Q-CORE-2 保存のキー

今のキーは `betterduet:` で始まり、`tab`、`notice`、`ssoTried`、`revived`、`pendingBack`（タブごとの記録）、`state`（最新の画面）、`settings`（設定のスイッチ）、`popupCategory`（設定画面で最後に開いたカテゴリ）があります。

DUET のオリジンの `sessionStorage` は、BetterDuet と Deffica の両方のコンテンツスクリプトから見えるため、同じキーだと互いの記録を読み書きします。たとえば相手が書いた `tab` を最新のタブの記録として読み、古いタブと誤判定します。`chrome.storage` は拡張機能ごとに別なので衝突しませんが、キーの付け方を1つにそろえるため、すべて同じ規則で変えます。

決める人と時期：メンテナーが、Q-BASE-2 を決めたあとに決めます。

決定（2026-12-10、メンテナー）：`betterduet:<key>` は `deffica:duet:<key>` に変える（`tab`、`notice`、`ssoTried`、`revived`、`pendingBack`、`state`、`settings`。たとえば sessionStorage の `betterduet:tab` は `deffica:duet:tab`、設定のキー `betterduet:settings` は `deffica:duet:settings`）。`popupCategory` は、DUET のキーではなく土台のキーなので、設定画面の `localStorage` の `deffica:base:popupCategory` にする（UI-005、BASE-002）。

### Q-CORE-3 ページの中で使うイベント名と `postMessage` の印

今の名前は、イベント `betterduet:init`、`betterduet:hook-ready` と、`postMessage` の本文に付ける印 `__betterduet` です。早期フック（MAIN world）とページの係（ISOLATED world）が、これでやり取りします。

変えないと、ページの `document` と `window` は両方の拡張機能が共有するため、両方の早期フックが、どちらの拡張機能のページの係が送った `betterduet:init` も受け取ります。早期フックは最初に受け取った合言葉（nonce）だけを採用し、ページの係は `betterduet:hook-ready` を受け取るたびに自分の `betterduet:init` を送り直すので、両方の早期フックが、先に動いた片方のページの係の合言葉を採用します。その結果、その拡張機能のページの係が送る指示（送信の実行や取り消し、早期フックの停止など）は両方の早期フックが実行し、送信が二重に横取りされたり、二重に送られたりします。もう片方の拡張機能のページの係が送る指示は、どちらの早期フックも無視します。

決める人と時期：メンテナーが、Q-BASE-3 を決めたあとに決めます。

決定（2026-12-10、メンテナー）：イベント `betterduet:init` は `deffica:duet:init` に、`betterduet:hook-ready` は `deffica:duet:hook-ready` に、`postMessage` の印 `__betterduet` は `__deffica_duet` に変える。

### Q-CORE-4 CSS の接頭辞と属性

今の名前は、クラスと CSS 変数の接頭辞 `bd-`（`--bd-*` のトークンを含む）と、書き換えたリンクの印 `data-bd-link` です。

変えないと、両方の拡張機能が同じクラス名のスタイルを同じページに読み込み、片方の変更がもう片方の帯や着地ページの見た目を変えます。`data-bd-link` は、片方が書き換えたリンクをもう片方が「書き換え済み」と見なして飛ばしたり、二重に書き換えたりします。

決める人と時期：メンテナーが、Q-BASE-3 を決めたあとに決めます。

決定（2026-12-10、メンテナー）：クラスと CSS 変数の接頭辞 `bd-`（`--bd-*`）は `dfd-`（`--dfd-*`）に、書き換えたリンクの印 `data-bd-link` は `data-dfd-link` に変える。

### Q-CORE-5 SSO の入り直しの URL に付ける印と、その例外ルール

今の名前は、入場ページの URL に付ける問い合わせ文字列 `?betterduet=sso` と、これを遮断せずに DUET へ通す例外ルールです（GUARD-004）。

この印は、例外ルールが一致を判定する鍵でもあります（`rules.json` の ID 2。URL が `…FB01090G.html?betterduet=sso` で終わる GET を許可する）。名前を変える理由は、印に製品の名前が入っていることと、Q-CORE-1〜Q-CORE-4 と名前の付け方をそろえることです。

名前を変えたあとの注意：今は BetterDuet と Deffica が同じ印と、同じ内容の例外ルールを持つため、互いの入り直しの URL を、自分の例外ルールが通します。印を別の名前（たとえば `?deffica=sso`）にすると、相手の例外ルールは自分の入り直しの URL に一致しなくなります。すると、相手の遮断ルール（ID 1 と ID 3。`/gakusei/html/` 以下へのすべての GET が対象）が、自分の入り直しの URL を相手の着地ページに付け替え、SSO の往復が途中で止まります。BetterDuet と Deffica のどちらから見ても同じです。この衝突は、改名で防げるものではなく、二重動作の扱いの問題です。2つの拡張機能の同じ種類の遮断ルールのどちらが使われるか（Q-COEX-2）と、二重動作を検知したときに片方を止めるかどうか（Q-COEX-3）は、[../../architecture.md](../../architecture.md) で決めます。

決める人と時期：メンテナーが、Q-BASE-4 を決めたあとに決めます。

決定（2026-12-10、メンテナー）：入り直しの URL に付ける印 `?betterduet=sso` は `?deffica=sso` に変える。

### Q-CORE-6 `declarativeNetRequest` のルールセットの ID

今のルールセットの ID は `guard` です。

ルールセットの ID は拡張機能ごとに別の空間なので、BetterDuet と衝突はしません。ただし、サービスごとにルールセットを分けて ID にサービス名を入れる方向（Q-BASE-4）に合わせ、`updateEnabledRulesets` で DUET の分だけを切り替えるときに（SET-007、Q-COEX-3）、どのサービスのルールセットか一目で分かるようにするため、変えます。

決める人と時期：メンテナーが、Q-BASE-4 を決めたあとに決めます。

決定（2026-12-10、メンテナー）：ルールセットの ID `guard` は `duet_guard` に変える。

### Q-CORE-7 CORE-008 の権限とホスト権限

CORE-008 の最初の2つの箇条書き（ホスト権限を `*://duet.doshisha.ac.jp/*` だけにする、Chrome の権限を `storage` と `declarativeNetRequest` だけにする）と、受け入れ条件の「`manifest.json` の権限が上のとおりになっている」は、BetterDuet 単体の `manifest.json` を書いたものです。

Deffica の `manifest.json` は e-class と DUET で1つなので、e-class のホスト権限（`*://eclass.doshisha.ac.jp/*`）と、BetterE-class が使う `tabs`、`downloads`、`clipboardWrite` も載る見込みです。このままでは、統合後の `manifest.json` が CORE-008 に反します。統合後の `manifest.json` の権限とホスト権限は、全体の `BASE` の要件で決めます（[../../architecture.md](../../architecture.md)。`tabs` が要るかどうかは Q-BASE-9）。

そのため段階 1 で、CORE-008 の権限とホスト権限の箇条書きと受け入れ条件を、「DUET の部品が必要とするもの」（DUET のホスト権限と、`storage`、`declarativeNetRequest`）として書き直します。段階 3 で `manifest.json` を書き始める前に終えます。

決める人と時期：メンテナーが、段階 1 で DUET の仕様を Deffica に合わせて直すときに、`manifest.json` を決める `BASE` の要件とあわせて決めます。

決定（2026-12-11、メンテナー。2026-12-10 の CORE-008 の書き直しの案を承認）：CORE-008 は、DUET の部品が必要とするもの（DUET のホストの権限、`storage`、`declarativeNetRequest`、ルールセット `duet_guard`）と、データの扱いだけを決める形に書き直した。統合後の `manifest.json` の権限、ホストの権限、`minimum_chrome_version` は BASE-005 が決める。意味が変わったので、CORE-008 は `Draft` にした。

補足（2026-12-11）：この決定で書き直した CORE-008 は、2026-12-11 に `Accepted` にした。

### Q-NOTICE-1 画面に出す BetterDuet の名前

NOTICE-002 の表と箇条書きは、利用者に見える文字として、お知らせ帯の見出し「BetterDuet からのお知らせ」と、着地ページの下の小さな「BetterDuet」を定めています。

変えないと、Deffica の画面に別の拡張機能の名前が出て、BetterDuet の帯と Deffica の帯が見分けられません。表示名は、製品名（Deffica）と、サービスごとの呼び方をどうするかに関わるため、名前の付け方（Q-CORE-1〜Q-CORE-6）とは別に決めます。決まったら NOTICE-002 の本文を直します。

決める人と時期：メンテナーが、段階 1 で DUET の仕様を Deffica に合わせて直すときに決めます。

決定（2026-12-10、メンテナー）：「BetterDuet からのお知らせ」は「Deffica からのお知らせ」に変える。着地ページの文言も、製品名の BetterDuet を Deffica に置き換える。

## BetterDuet での確認の記録

この節は、BetterDuet 単体で行った確認の記録です。Deffica で確かめたものではありません。

2026-10-17 に、Chrome 155 に `extension/` を読み込み、実際の DUET で確認しました。`node --test tests/*.test.js` もすべて通っています。

| 要件 | 確認方法 |
|---|---|
| CORE-001 | 実機：画面を移るたびに最新の画面とタブが更新され、古いタブの判定が正しく働いた（TAB-001／002 の確認で兼ねる）。テスト：`tests/core.test.js` |
| CORE-002 | 実機：タブの `sessionStorage` に画面と履歴が記録され、再読み込み、タブの複製、タブの破棄のあとも読めた |
| CORE-003 | 実機：2つのタブで続けて操作してもエラー画面にならなかった。直列化はコード監査で確認 |
| CORE-004 | 実機：最新のタブはそのまま、古いタブのメニューは書き換え、古いタブの `form1` は停止。止めたあとも DUET のリンクと二重送信防止のフラグが元に戻った。テスト：`tests/early-hook.test.js` |
| CORE-005 | 実機：古いタブのダウンロードが止まることを確認（2026-10-17）。2026-10-19 に、最新のタブで登録科目一覧の「登録科目確認表ダウンロード」を押すと PDF が保存され、その約1秒後（送信係が終わったとみなす3秒より前）にサイドメニューの「お知らせ」を押しても、エラー画面にならずに「お知らせ」が開いた（E-030） |
| CORE-006 | 実機：LOGOUT でログアウトしたあと、別のタブでメニューを押すと NOTICE-TAB-2 で止まった（ログアウトの XHR を、記録が済むまで最大 0.5 秒待たせる方式）。テスト：`tests/early-hook.test.js` |
| CORE-007 | コード監査：ポップアップの関数には手を加えていない。2026-10-19 からは、`openUrl` のリンクだけを LINK-001 で書き換えている |
| CORE-008 | テスト：`tests/manifest.test.js`（権限とホスト権限が仕様どおり） |
| CORE-009 | テスト：`tests/manifest.test.js`（`minimum_chrome_version` が `"111"`）。実機：2026-10-19 に Chrome 155 で読み込み直し、エラーなく有効になった。README の導入手順に Chrome 111 以降が必要と書いた |
| NOTICE-001 | 実機：帯は `#contents` の先頭に1つだけ出て、`role` が種類どおり。ボタンは `<button>` で、フォーカスして Enter で押せた |
| NOTICE-002 | 実機：情報の帯（NOTICE-BACK-1）と注意の帯（NOTICE-TAB-1）を DUET のホームと授業評価アンケートの画面で表示し、隣の DUET のブロックと並べて見た目がそろっていることをスクリーンショットで確かめた |

## 確認の記録

2026-12-13 に、メンテナーの承認を得て、エージェントが Univ のプロフィールの Chrome 158（158.0.8127.109）に段階 4 の拡張機能（コミット 2468645）を読み込み、`deffica:base:coex` の `betterDuet` が `"absent"` の状態で、実際の DUET で確かめました。`node --test tests/*.test.js` もすべて通っています。「未確認」と書いた条件は、実機では確かめていません。

| 要件 | 確認方法 |
|---|---|
| CORE-001 | 実機：サイドメニューで「成績」に移ると、記録の画面 ID が `FB20001G` になった（設定画面のタブの DevTools で読んだ）。`storage.local` に画面の記録はなかった。「お知らせ」での値と、最新のタブの ID は読んでいないので未確認。テスト：`tests/core.test.js`、`tests/background.test.js` |
| CORE-002 | 実機：詳細画面まで進んだタブの記録は、画面が詳細画面（`FB17002G`、`FB10001G`）、戻り先のメニュー画面が `FB17001G` だった。再読み込みと複製のあとも、着地ページで記録が読まれて画面が開き直された |
| CORE-003 | 実機：2つのタブでサイドメニューをほぼ同時に押すと、両方の画面が開き、エラー画面にならなかった。テスト：`tests/background.test.js` |
| CORE-004 | 実機：最新のタブのサイドメニューと、一覧から詳細画面を開く操作は、そのまま通った。`checkOnceTime` による二重送信の防止と `hakiCheck` の確認ダイアログは未確認（データを変えずに出せる画面を通らなかった）。テスト：`tests/early-hook.test.js`、`tests/background.test.js` |
| CORE-005 | 実機：最新のタブで登録科目一覧の「登録科目確認表ダウンロード」を本物のマウス操作で押すと、PDF が1つ保存された。約5秒後に「戻る」を押し、続けてサイドメニューの「登録科目一覧」を押しても、エラー画面にならなかった。ポータルからもう1つ DUET を開いて元のタブを古いタブにし、同じボタンを押すと、ファイルは保存されず、そのタブから DUET への要求もなく、NOTICE-TAB-1 の帯が出た。帯の「この画面を開き直す」で登録科目一覧が開き直された。なお、先にブラウザー操作ツールのクリックで1回押したときは、ファイルが保存されなかった（原因は分かっていない。本物のマウス操作では、最新のタブでも古いタブでも1回目で反応した）。テスト：`tests/early-hook.test.js`、`tests/background.test.js` |
| CORE-006 | 実機（2026-12-14、コミット 2468645）：DUET を2つのタブで開き、片方でヘッダーの LOGOUT を押して確認ダイアログの「OK」を押すと、そのタブは閉じ、記録はログアウトした状態になって最新の画面の記録は消えた。テスト：`tests/early-hook.test.js`、`tests/core.test.js`、`tests/background.test.js` |
| CORE-007 | 実機：登録科目一覧のシラバスのリンクを押すと、シラバス（`syllabus.doshisha.ac.jp`）がポップアップのウィンドウで開き、元の画面はそのままだった |
| CORE-008 | テスト：`tests/manifest.test.js`（権限、ホスト権限、ルールセット、使わない API）。実機：画面を何度か移ったあと、`storage.local` の `deffica:duet:` のキーは `deffica:duet:settings` だけで、値は真偽値の3項目だった。2026-12-18（コミット 2468645）：DUET を開いて `storage.session` に `deffica:duet:state`（最新の画面の記録あり）がある状態で、DUET のタブを閉じて `chrome://restart` で Chrome を再起動した。再起動のあと、DUET のページを開く前に読むと、`storage.session` のキーは1つもなく（最新の画面もフォームの型も残っていない）、`storage.local` の設定はそのままだった |
| CORE-009 | テスト：`tests/manifest.test.js`（`minimum_chrome_version` が `"111"`）。実機：Chrome 158 で読み込み直し、エラーの表示はなかった。README の導入手順に Chrome 111 以降が必要と書いた |
| NOTICE-001 | 実機：帯は1つだけ出て、注意の帯は `role="alert"`、情報の帯は `role="status"` だった。Tab キーで「×」と「この画面を開き直す」に移り、Enter で押せた。「×」で閉じられ、画面を移ると消えた。帯は通常の配置（`position: static`）で、画面に重ならない。テスト：`tests/duet-content.test.js`、`tests/core.test.js` |
| NOTICE-002 | 実機：注意の帯（NOTICE-TAB-1）を拡大したスクリーンショットで見て、DUET のブロックと見た目がそろっていることを確かめた。「この画面を開き直す」の背景と枠は「検索」ボタンと同じ色だった。注意の帯に「注意」のバッジがあった。情報の帯にバッジが付かないことはコードで確認した（実機では未確認） |
