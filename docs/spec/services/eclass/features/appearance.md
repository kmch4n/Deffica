# 外観

- 状態: Accepted
- 要件 ID の接頭辞: `LOOK`
- 最終更新: 2026-12-19

## この機能が解決すること

e-class の画面は白い背景で、夜に使うとまぶしく感じます。また、Deffica が動いているかどうか、どの版が動いているかを、e-class の画面から確かめる手段がありません。

Deffica は、e-class のページを暗い配色で表示するダークモードを用意し、ページ下部の「Powered by WebClass」の後ろに Deffica の名前と版を出します。

この文書の要件は、BetterE-class v1.8.4 のコードの動きを書いたものです。BetterE-class の文書（`docs/BetterE-class.md`）とコードが食い違うところはコードに合わせ、食い違いを「未決事項」に残しました。フッターの名前とリンク先は BetterE-class から決め直す必要があり、[../architecture.md](../architecture.md) の Q-ECORE-10 の決定（選択肢 A）で書いています。

## 利用者から見た動き

- 設定画面の「外観」で「ダークモード」をオンにすると、開いている e-class のページが、再読み込みせずに暗い配色に変わる。オフにすると元に戻る（LOOK-001〜LOOK-003）
- 旧いメッセージ画面（メッセージの作成と表示の小さな画面）は暗くならず、「ダークモードはメッセージページに対応していません」が5秒だけ出る（LOOK-004）
- e-class のページ下部の「Powered by WebClass」の後ろに「 | Deffica v<版>」が出る。押すと Deffica のリポジトリが新しいタブで開く（LOOK-005）

## この文書の要件に共通する決まり

- ダークモード（LOOK-002〜LOOK-004）は、e-class のすべてのページ（`*://eclass.doshisha.ac.jp/*`）のいちばん上のページで、`document_start` に読み込む。フレームの中のページには読み込まない（BetterE-class の `manifest.json:80-84`、[../architecture.md](../architecture.md) の Q-ECORE-6 の決定）
- フッター（LOOK-005）は、e-class のすべてのページのいちばん上のページで、`document_end` に読み込む（`manifest.json:85-89`）。フレームの中のページには読み込まない
- 設定の項目と既定値は ECORE-001、設定画面での並べ方は ECORE-002、設定を変えたときの e-class のタブへの伝え方は ECORE-003 が決める。`enableDarkMode` は、設定画面が e-class のタブへ `eclass:darkModeSettingChanged`（ECORE-004）を送って、再読み込みせずに反映する
- フッターには設定がなく、いつも出る（Q-ECORE-10 の決定。BetterE-class でも設定がない）
- この文書の機能は、e-class にも、ほかのどこにもリクエストを送らない。何も保存しない。`debugMode` がオンなら、ダークモードはコンソールに詳しいログを出してよい（[../architecture.md](../architecture.md) の Q-ECORE-9）
- ページに足す要素の名前（クラス、ID、`data-` 属性）と CSS 変数は、`dfe-` と `--dfe-` で始める（[../../../architecture.md](../../../architecture.md) の BASE-003）。BetterE-class の名前を替えたもの（例：ダークモードの `style` の ID `dfe-dark-mode`、`html` に付けるクラス `dfe-dark`、メッセージ画面の案内の ID `dfe-dark-mode-warning`）を使ってよく、具体的な名前は実装で決めてよい
- ダークモードの CSS は、e-class の要素の見た目を変える。COEX-003 の CSS の条件（Deffica の要素だけに当たること）を満たすため、どの指定も、Deffica が `html` に付けるダークモードのクラス（例：`html.dfe-dark`）を条件にする。BetterE-class が有効な間はこのクラスを付けないので、ページの見た目は変わらない
- BetterE-class が有効な間は、この文書の要件はどれも動かない（COEX-003）。ダークモードも、`deffica:base:coex` を読み終えてから動き出す。そのため、BetterE-class の `document_start` の動きと違い、ページが一瞬白く見えることがある（「確かめていないこと」）
- 前提にした要素が見つからないときは、その要件の処理は何もせず、e-class 本来の表示に任せる（G-2）。利用者にエラーを出さない

## 要件

### LOOK-001 設定画面の「ダークモード」のスイッチ

- 状態: Implemented
- 優先度: 必須

ECORE-002 の「外観」（`appearance`）のカテゴリに並べるスイッチの名前と説明を決めます。文言は BetterE-class の `popup.html:216-217` のとおりで、製品名は含みません。再読み込みをしないので、補足はありません（UI-003）。

| スイッチ（ECORE-001 の項目） | 名前 | 説明 |
|---|---|---|
| `enableDarkMode` | ダークモード（「Beta」の札） | e-classをダークテーマで表示します |

- 名前の後ろに、試験的な機能であることを示す「Beta」の札を付ける（Q-LOOK-1）。札の見た目は設定画面の部品（UI-001）に従う
- 既定値はオフで（ECORE-001）、切り替えると、設定画面が `*://eclass.doshisha.ac.jp/*` のタブへ `eclass:darkModeSettingChanged` を送る。タブは再読み込みしない（ECORE-003）

受け入れ条件:
- テストで、設定画面の HTML の `appearance` のカテゴリにある `enableDarkMode` のスイッチの名前が「ダークモード」と札「Beta」、説明が上の表と1文字も違わず、補足がない
- 設定画面で「外観」を開くと、`enableDarkMode` のスイッチが1つだけ並び、最初はオフである

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/eclass-popup-settings.test.js`）：「LOOK-001: the dark mode switch text」（条件1）。条件2は 「ECORE-002: the e-class categories, in order, with their switches in order」 と 「ECORE-001, ECORE-002: an empty storage shows every e-class switch at its default」
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：「外観」にはスイッチが1つだけ並び、名前、「Beta」の札、説明は仕様のとおりで、最初はオフだった
- このスイッチで e-class のページの動きが変わることは、そのスクリプトの要件を実装するときに確かめる

### LOOK-002 ページを暗い配色にする

- 状態: Implemented
- 優先度: 推奨

`enableDarkMode` がオンのとき、e-class のページを暗い配色で表示します。BetterE-class の `dark-mode.js:12-1013` の動きです。

始まり方（`dark-mode.js:963-972`、`:1087-1093`）:

- ページを読み込んだら（COEX-003 のとおり `deffica:base:coex` を読み終えてから）、`enableDarkMode` を読む。オンなら、すぐに暗くする。読み出しで例外が出たら、オフとして扱い、コンソールにだけ出す
- 旧いメッセージ画面（URL に `msg_editor.php` か `msg_viewer.php` を含む）では暗くせず、LOOK-004 の案内を出す

暗くする（`dark-mode.js:974-1013`）:

- `html` にダークモードのクラスを付ける。Deffica が足した部品（`--dfe-` の変数を使う部品）は、このクラスがあるときに、暗い配色の値の変数に切り替わる（BetterE-class の `bec-tokens.css:50-80` の暗い値を `--dfe-` に替えたもの）
- ダークモードの CSS を持つ `style` を、`head`（まだなければ `html`）に1つだけ足す。すでにあれば足さない
- 下の「ページの中に書かれた色を直す」を、すぐに1回、そのあと 100、500、1000 ミリ秒後に1回ずつ行う
- ページの変化（要素の追加と削除、`style`、`border`、`bordercolor`、`bgcolor` の属性の変化）を見張り、変化があれば、描画1回につき多くとも1回、色を直す。見張りは1つだけにする

配色（`dark-mode.js:12-36`）:

| 役割 | 色 |
|---|---|
| 背景（いちばん下、浮いた部分、その上、強調） | `#0d1117`、`#161b22`、`#21262d`、`#30363d` |
| 文字（ふつう、薄い） | `#c9d1d9`、`#8b949e` |
| リンク（まだ開いていない、開いた） | `#58a6ff`、`#a371f7` |
| 枠線（ふつう、薄い） | `#30363d`、`#21262d` |
| 強調の色（青、赤、緑、黄、橙） | `#58a6ff`、`#ff7b72`、`#7ee787`、`#d29922`、`#ffa657` |

- この色は、ダークモードの CSS の中だけで使う。Deffica の部品の色は `--dfe-` の変数で指定する（ECORE-007 の帯の決まりと同じ）

ダークモードの CSS が当てるもの（`dark-mode.js:38-768`）:

- ページの背景と文字、リンク、上部のナビゲーションと開くメニュー、フッター、お知らせの枠、科目の一覧、入力欄、ボタン、注意の帯、窓（モーダル）、表、パネル、一覧、ページ送り、タブ、時間割表、コースページの教材、タイムライン、e-class の見出しの帯（`.bgc_main`）、メッセージの一覧と作成の表、チェックボックスを、上の配色にする。締切の警告（`.course-contents-info`）は、赤の文字と枠、薄い赤の背景にする
- 次のものには当てない：Deffica が足した部品（Deffica の部品の目印のクラスの中。部品は自分の変数で暗くなる）、[deadlines.md](deadlines.md) の DUE-002 の締切の札のクラスが付いた `.course-contents-info`（札は自分の変数で暗くなる）
- 当てる要素と色の細かい対応は、BetterE-class の `dark-mode.js:38-768` の CSS を、クラス名と ID を Deffica の名前に替えて移す。要素ごとの色は要件では決めず、実装のテストと実際のページで確かめる

ページの中に書かれた色を直す（`dark-mode.js:770-953`）:

- ページの要素の `style` 属性のうち、白の背景（`#fff`、`#ffffff`、`white`、`background` と `background-color`）、明るい灰色の背景（`#eaf4fc`、`#f8f8f8`、`#f9f9f9`、`#f7f7f7`、`#f0f0f0`）、白の枠線、黒の文字（`#000`、`#000000`、`black`）、黄色のスクロールの強調（`#fff3cd`）を、配色の対応する色に書き換える。ほかの色は書き換えない
- 上部のナビゲーションの帯の要素（`.navbar-header`、`.navbar-brand`、`.navbar-toggle` の中と、`.navbar-nav > li > a` の中）は書き換えない。開くメニューの中と、ナビゲーションの中の画像は書き換える
- `bordercolor` の属性が白（`#fff`、`#ffffff`、`white`）なら、属性と `style` の枠線の色を配色の枠線の色にする。`bgcolor` の属性が白か明るい灰色（`#fff`、`#ffffff`、`white`、`#eee`、`#eeeeee`）なら、属性と `style` の背景を `#161b22` にする。ほかの色の属性は残す
- 決まった要素（`.infopkg`、`.info-list li`、`.schedule-table td`、`.courseTree li`、`.courseLevelOne li`、`.courseLevelTwo li`、`.panel`、`.panel-body`、`.list-group-item`、`.well`、`table`、`tbody`、`tr`、`td`）で、計算した背景の色が白のものは、`style` の背景を透明にする。ただし、`.bgc_main` のクラスか `bgcolor` 属性を持つ要素は残す
- 書き換えた要素と属性ごとに、書き換える前の値と、書き換えた値を覚える。ページが書き換えた値をさらに変えたときは、その値を新しい元の値として覚え直す

受け入れ条件:
- テストで、e-class のページを見立てたページ（`body` に `<div style="background-color: #ffffff; color: #000">`、`<table bgcolor="#ffffff">`、`<td class="bgc_main" bgcolor="#336699">`、Deffica の部品の `div`）を `enableDarkMode` をオンにして読み込むと、`html` にダークモードのクラスが付き、ダークモードの `style` が1つだけあり、1つ目の `div` の `style` の背景が `#161b22`、文字が `#c9d1d9` になる。`bgc_main` の `td` の `bgcolor` は `#336699` のまま
- 同じテストで、読み込んだあとに `<p style="background: white">` を足すと、次の描画のあとに背景が `#161b22` になる
- 同じテストで、`enableDarkMode` がオフなら、クラスも `style` も足されず、どの属性も変わらない
- 同じテストで、`deffica:base:coex` の `betterEclass` が `"enabled"` なら、`enableDarkMode` がオンでも、クラスも `style` も足されない
- `extension/` のダークモードの CSS を検索すると、どの指定もダークモードのクラスを条件に含む
- 実際の e-class で「ダークモード」をオンにしてトップページ、コースページ、受信箱を開くと、背景が暗く文字が明るい配色で表示され、締切課題リスト、ピン留め科目、目次の文字が読める

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-appearance.test.js`）：「LOOK-002: dark mode darkens inline white and keeps bgc_main」、「LOOK-002: an element added later is darkened after the next frame」、「LOOK-002: with the switch off nothing changes」、「LOOK-002: every dark mode rule is conditioned on html.dfe-dark」、「LOOK-002: rules for e-class's own active and active-blank classes keep those names」
- テスト（`tests/manifest.test.js`）：「LOOK-002: the dark mode, chip and footer rows cover every e-class page」
- テスト（`tests/eclass-coex.test.js`）：「COEX-003: with BetterE-class enabled no 5a script touches the page, storage or listeners」
- 実際の e-class：「ダークモード」をオンにしたトップページ、コースページ、受信箱の一覧で、暗い配色になった（計算済みの色を読んだ）。コースページと受信箱の一覧に白い背景は残らず、ピン留め科目の見出しと目次の文字は明るい色だった。`html` 要素には、ダークモードの規則が狙う名前のクラスと ID はなかった
- 未確認：締切課題リストの文字（確認の日は、締切が近い課題がなかった）。教材や小テスト、メッセージの本文の画面

### LOOK-003 ダークモードを開いているページで切り替える

- 状態: Implemented
- 優先度: 推奨

設定画面でダークモードを切り替えたとき、開いている e-class のページを再読み込みせずに暗くし、または元に戻します。BetterE-class の `dark-mode.js:1047-1080` の動きです。

- `type` がちょうど `eclass:darkModeSettingChanged` のメッセージ（ECORE-004）を受けたら、メッセージの中身は使わず、`enableDarkMode` を読み直す。オンなら LOOK-002 のとおり暗くし（旧いメッセージ画面では LOOK-004 の案内を出す）、オフなら元に戻す。ほかの `type` と、接頭辞のない `darkModeSettingChanged` は無視する
- 元に戻すときは、次の順に行う
  1. ページの変化の見張りをやめ、まだ行っていない色の直しを取り消す。取り消したあとに来た直しの予定も、何もしない
  2. `html` のダークモードのクラスと、ダークモードの `style` を取り除く
  3. LOOK-002 で書き換えた属性を、書き換える前の値に戻す。前の値がなかった属性は取り除く。ただし、ページがあとで変えた属性（今の値が、Deffica が書いた値と違う）は、そのままにする
- 何度切り替えても、`style` と見張りは1つだけにする

受け入れ条件:
- テストで、LOOK-002 の見立てのページを暗くしたあと、`{ type: "eclass:darkModeSettingChanged", settings: { enableDarkMode: false } }` を受け、`enableDarkMode` がオフに読めると、クラスと `style` が取り除かれ、1つ目の `div` の `style` が `background-color: #ffffff; color: #000` に戻る
- 同じテストで、暗くしたあとにページのスクリプトが1つ目の `div` の `style` を `background-color: red` に変えてから元に戻すと、その `div` は `background-color: red` のままである
- 同じテストで、オン、オフ、オンの順にメッセージを受けると、`style` は1つだけで、`MutationObserver` の `observe` は見張りの数だけ（1つ）有効である
- 同じテストで、`{ type: "darkModeSettingChanged" }`（接頭辞なし）を受けても、何も変わらない
- 実際の e-class でトップページを開いたまま、設定画面で「ダークモード」をオンにすると、タブを再読み込みせずにページが暗くなり、オフにすると元の配色に戻る

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-appearance.test.js`）：「LOOK-003: the off message restores the page without reload」、「LOOK-003: a value the page changed after dark mode wrote it is kept」、「LOOK-003: on, off, on leaves one style and one observer」、「LOOK-003: an unprefixed darkModeSettingChanged is ignored and no reply is sent」
- テスト（`tests/eclass-dark-mode.test.js`）：「LOOK-003: keeps black backgrounds and borders dark」、「LOOK-003: rewrites black text color declarations」、「LOOK-003: rewrites white backgrounds including the trailing-semicolon form」、「LOOK-003: leaves similar but different values untouched」、「LOOK-003: restores rewritten attributes and removes added style attributes」、「LOOK-003: keeps the first original across repeated writes」、「LOOK-003: does not overwrite values the page changed after dark mode wrote them」、「LOOK-003: treats a page change between writes as the new original」
- 実際の e-class：トップページとコースページを開いたまま切り替えると、再読み込みせずに暗くなり、オフにすると元の色に戻った。e-class のタブを2つ開いた状態では、両方が切り替わった

### LOOK-004 旧いメッセージ画面での案内

- 状態: Implemented
- 優先度: 推奨

旧いメッセージ画面（`msg_editor.php`、`msg_viewer.php`）は、ダークモードで表示が崩れるため暗くせず、そのことを短く知らせます。BetterE-class の `dark-mode.js:976-981`、`:1015-1045` の動きです（Q-ECORE-6）。

- `enableDarkMode` がオンで、URL に `msg_editor.php` か `msg_viewer.php` を含むページでは、LOOK-002 の処理をせず、案内を1つ出す。すでに出ていれば出さない
- 案内は `body` の最後に足す `div` で、`role="status"`、文は「ダークモードはメッセージページに対応していません」。画面の上（10px）の中央に重ねて置く。背景 `#161b22`、文字 `#c9d1d9`、枠線 1px 黄（`#d29922`）、内側の余白 8px 16px、角丸 4px、文字の大きさ 13px、書体はページから引き継ぐ
- 5 秒たったら 0.5 秒かけて透明にし、そのあと取り除く
- 案内は、ECORE-007 のお知らせ帯とは別の部品である。お知らせ帯は、BetterE-class が有効な間だけ出るもので、この案内とは同時に出ない
- 確かめでは、メッセージを送らず、未読のメッセージを開かない。実際のメッセージ画面は、すでに読んだメッセージの表示（`msg_viewer.php`）か、作成の画面を開くだけにする。作成の画面では何も入力せず、送信のボタンを押さない。開けないときは、見立てのページだけで確かめる

受け入れ条件:
- テストで、URL が `…/webclass/msg_viewer.php?…` の見立てのページを `enableDarkMode` をオンにして読み込むと、ダークモードのクラスも `style` も足されず、`role="status"` の案内が1つ出て、文が「ダークモードはメッセージページに対応していません」である。5.5 秒後に案内はページから消える
- 同じテストで、オンのメッセージ（LOOK-003）をもう一度受けても、案内が出ている間は2つ目を出さない
- 同じテストで、`enableDarkMode` がオフなら、案内は出ない
- 実際の e-class で「ダークモード」をオンにして、すでに読んだメッセージを開くと、メッセージの画面は暗くならず、上に案内が出て5秒ほどで消える

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-appearance.test.js`）：「LOOK-004: the message page gets the banner instead of dark mode」、「LOOK-004: the banner leaves after 5.5 s and a second on message adds none」、「LOOK-004: with the switch off no banner appears」
- 未確認：旧いメッセージ画面の実機の条件。トップページ、コースページ、受信箱の一覧のどこにも、`msg_viewer.php` と `msg_editor.php` を開くリンクがなかった（仕様のとおり、見立てのページのテストで確かめた）

### LOOK-005 フッターに Deffica の名前と版を出す

- 状態: Implemented
- 優先度: 推奨

e-class のページ下部の「Powered by WebClass」の後ろに、Deffica の名前と版のリンクを出します。BetterE-class の `footer-branding.js` の動きを、[../architecture.md](../architecture.md) の Q-ECORE-10 の決定（選択肢 A）で Deffica に置き換えたものです。

- ページの `.ft-footer_message` の最初の要素を探す。なければ何もしない（Q-LOOK-2）
- その要素に、すでに Deffica のリンクがあれば何もしない（BetterE-class は確かめないが、Deffica は二重に足さない）
- その要素の最後に、文字「 | 」と、次のリンク（`<a>`）を足す
  - 文字：「Deffica v<版>」。版は `chrome.runtime.getManifest().version`
  - `href`：`https://github.com/kmch4n/Deffica`
  - `target="_blank"`、`rel="noopener"`
  - `title`：「Deffica - e-class と DUET を便利にする拡張機能」
  - 文字の色は、フッターから引き継ぐ（`color: inherit`）
  - Deffica のリンクと分かるクラス（例：`dfe-footer-link`）を付ける
- リンクを押したときの移動は、利用者が押したときの、新しいタブでの GitHub のページへの移動である。Deffica はリクエストを送らない

受け入れ条件:
- テストで、`<div class="ft-footer_message">Powered by WebClass</div>` を持つページを、`manifest.json` の `version` を `1.2.3` にして読み込むと、要素の文字が「Powered by WebClass | Deffica v1.2.3」になり、リンクの `href` が `https://github.com/kmch4n/Deffica`、`target` が `_blank`、`rel` が `noopener`、`title` が「Deffica - e-class と DUET を便利にする拡張機能」である。処理をもう一度走らせても、リンクは1つだけである
- 同じテストで、`.ft-footer_message` のないページでは、何も足されない
- 同じテストで、`deffica:base:coex` の `betterEclass` が `"enabled"` なら、何も足されない
- 実際の e-class でトップページの下までスクロールすると、「Powered by WebClass | Deffica v<版>」が出て、版が `chrome://extensions` に出る Deffica の版と同じである。リンクを押すと、新しいタブで Deffica のリポジトリが開く

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-appearance.test.js`）：「LOOK-005: the footer gains the Deffica link with the manifest version」、「LOOK-005: running twice leaves one link」、「LOOK-005: without the footer nothing happens」
- テスト（`tests/eclass-coex.test.js`）：「COEX-003: with BetterE-class enabled no 5a script touches the page, storage or listeners」
- 実際の e-class：フッターに「Deffica v0.1.0」が1つ出た。版は `manifest.json` の版と同じで、リンク先は Deffica のリポジトリだった
- 未確認：リンクを押して新しいタブで開くこと（`target="_blank"` はコードで確かめた）

## 確かめていないこと

| 内容 | 関係する要件 |
|---|---|
| `deffica:base:coex` を読み終えるまで待つことで、ダークモードのページが読み込みの途中で一瞬白く見えるか。見えるなら、どのくらいの長さか | LOOK-002 |
| 教材、小テスト、メッセージの本文と作成の画面など、まだ見ていないページで、ダークモードが崩れるか | LOOK-002 |
| 旧いメッセージ画面で、`enableDarkMode` を読み終えた時点で `body` があるか。なければ案内を足せない | LOOK-004 |
| `.ft-footer_message` が、トップページ以外（コースページ、受信箱など）のどのページにあるか | LOOK-005 |

2026-12-11 に、BetterE-class v1.8.4 のダークモードで崩れる箇所を、実際の e-class で調べました。画面の画像は撮らず、見えている要素のうち、自分の文字と背景の計算後の色のコントラスト比が3未満のものと、面積が 1500px² を超える明るい背景（相対輝度 0.55 超）のものを数えました。画像、マウスを合わせたときの色、フレームの中は見ていません。崩れが見つかったページは明るい表示でも測り直し、コントラスト比が3未満の要素はありませんでした。

| ページ | ダークモードで残った崩れ |
|---|---|
| トップページ、課題の一覧（`my-reports`）、出席（`attendance`）、設定（`user.php/config`） | 見つからなかった |
| コースページ | 教材の検索欄が白いまま |
| 成績（`scores`） | 入力欄2つが明るいまま |
| コースの情報（`info`） | `.execUrlWrapper` の枠が明るいまま |
| 受信箱（`messages.php`、全体と科目） | 上の帯（`.ctx-bar`）が明るいまま。見出し（`h5`）のコントラスト比が 1.5。科目の受信箱は帯の中のリンクも 1.5 |
| お知らせの一覧（`information.php`） | `.ctx-bar` が明るいまま。`h5` が 1.5、`.mark1` の項目と掲載終了日が 2.9 |
| 成績の集計（`score_summary_table/dashboard`） | 文字のある要素 465 のうち 170 が 1.3〜2.9。青と灰色の帯が明るいまま |
| 活動の記録（`webclass/activity/index`） | 上の帯が明るいまま。帯の文字が 1.4 |
| マニュアル（`user.php/manual`） | リンクと注記が 1.3。ファイルの行が明るいまま |

## 未決事項

メンテナーが段階 1 の受け入れのときに決めます。2026-12-11 に、どれも勧める答えのとおりに決まり、要件はその答えで書いています。ダークモードが効く範囲は [../architecture.md](../architecture.md) の Q-ECORE-6、`debugMode` は Q-ECORE-9、フッターの名前とリンク先は Q-ECORE-10 が扱います。

### Q-LOOK-1 ダークモードのスイッチの「Beta」の札

BetterE-class の設定画面は、ダークモードのスイッチの名前の後ろに「Beta」の札を付けています（`popup.html:216`）。BetterE-class の文書は、設定の一覧でも機能の説明でも「ダークモード」とだけ書き、試験的な機能だとは書いていません（`docs/BetterE-class.md:272-283`、`:318-334`）。

- 選択肢 A：コードのとおり、「Beta」の札を付ける
- 選択肢 B：札を付けない。ダークモードが e-class のどのページでも崩れないことを確かめてからにする

勧める答え：選択肢 A。崩れるページが残っているかを段階 3 の確かめで調べ（「確かめていないこと」）、なくなれば札を外すことを検討する。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。崩れるページが残っているかを段階 3 の確かめで調べ、なくなれば札を外すことを検討する。

確かめた結果（2026-12-11）：崩れるページが残っている（上の「確かめていないこと」の下の表）。「Beta」の札は残す。崩れは急がず、余裕のあるときに直す（メンテナー、[#12](https://github.com/kmch4n/Deffica/issues/12)）。

### Q-LOOK-2 フッターを出すページ

BetterE-class の文書は、フッターの表示を「すべてのe-classページの下部」と書いています（`docs/BetterE-class.md:293-298`）。コードは、いちばん上のページだけで動き（`manifest.json:85-89` に `all_frames` がない）、`.ft-footer_message` がないページでは何も出しません（`footer-branding.js:13-17`）。そのため、フッターのないページ（フレームの中の教材や小テストの画面など）では出ません。

- 選択肢 A：コードのとおり、`.ft-footer_message` のあるいちばん上のページだけに出す
- 選択肢 B：`.ft-footer_message` がないページでも、ページの下に Deffica の表示を足す。e-class の画面に、e-class にない部品が増える

勧める答え：選択肢 A。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。
