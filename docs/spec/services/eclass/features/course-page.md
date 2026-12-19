# コースページ

- 状態: Accepted
- 要件 ID の接頭辞: `PAGE`
- 最終更新: 2026-12-19

## この機能が解決すること

e-class のコースページ（科目ごとのページ）は、回ごとの教材が縦に長く並びます。e-class の目次はボタンで開く小さな窓の中にあり、ページを読み進めながら今どの回にいるかを見ることができません。左の列のタイムラインは、目次を置く場所を占めます。また、コースページからトップページへ戻るボタンがありません。

Deffica は、コースページの左の列に、教材の種類、未読、新着、利用できない教材が分かる目次を出し、読んでいる回に合わせて強調と開閉を切り替えます。タイムラインを見出しで閉じられるようにし、ページ下の「Top」の隣にトップページへ戻るボタンを足します。

この文書の要件は、BetterE-class v1.8.4 のコードの動きを書いたものです。BetterE-class の文書（`docs/BetterE-class.md`）とコードが食い違うところはコードに合わせ、食い違いを「未決事項」に残しました。

## 利用者から見た動き

- コースページの左の列（タイムラインの下）に「目次」が出る。回の名前を押すとその回の教材の一覧が開き、教材を押すとその教材まで画面が動く（PAGE-002）。e-class 本来の目次のボタンは隠れる
- ページを読み進めると、読んでいる回が目次で太字になり、読んでいる回と前後の回が自動で開く。自分で開閉した回は、そのままにする（PAGE-003）
- 「タイムライン」の見出しを押すと、タイムラインが閉じる。閉じた状態は、ほかのコースページでも残る（PAGE-004）
- ページ下の「Top」の隣に「E-class Top」が出て、押すとトップページへ移る（PAGE-005）

## この文書の要件に共通する決まり

- 動くページはコースページ（`/webclass/course.php/*`）のいちばん上のページで、どの要件も `document_end` に読み込む（BetterE-class の `manifest.json:43-54`）
- 設定の項目と既定値は [../architecture.md](../architecture.md) の ECORE-001、設定画面での並べ方は ECORE-002、設定を変えたときの e-class のタブへの伝え方は ECORE-003 が決める。`enableTocSidebar` は、切り替えるとコースページのタブ（`*://eclass.doshisha.ac.jp/webclass/course.php*`）を再読み込みして反映する
- タイムラインの開閉（PAGE-004）と「E-class Top」（PAGE-005）には設定がなく、いつも動く（[../architecture.md](../architecture.md) の Q-ECORE-1 の決定）。どちらも `enableTocSidebar` に従わない
- 画面の状態は、`chrome.storage.local` の `deffica:eclass:ui:courseTimelineCollapsed` だけに置く（[../../../architecture.md](../../../architecture.md) の BASE-002、PAGE-004）。BetterE-class の `betterEclass_ui_courseTimelineCollapsed` は読まない
- この文書の機能は、e-class へ裏のリクエストを送らない。目次は、ページにすでにある要素だけから作る。「E-class Top」の移動は、利用者が押したときの、e-class のトップページへの移動である（PAGE-005）
- ページに足す要素の名前（クラス、ID、`data-` 属性）と CSS 変数は、`dfe-` と `--dfe-` で始める（[../../../architecture.md](../../../architecture.md) の BASE-003）。BetterE-class の名前を替えたもの（例：目次の ID `dfe-toc-sidebar`、本来の目次を隠す `style` の ID `dfe-hide-original-toc`、タイムラインの中身の ID `dfe-timeline-body`）を使ってよく、具体的な名前は実装で決めてよい。BetterE-class の目次の `toc-`、`unread-dot`、`new-badge`、`active`、`expanded`、`locked`、`is-floating`、`is-collapsed` のような接頭辞のないクラスも、`dfe-` を付けた名前にする。e-class のクラス（目次の題の `page-header`、「E-class Top」の `btn btn-default`）は、[course-top.md](course-top.md) の Q-TOP-1 の決定（選択肢 A）のとおり、一緒に付けてよい
- 目次の見た目（文字の大きさ、行の間隔、アイコン、点、札、強調）は、BetterE-class の `course-sidebars.css` と `bec-controls.css` にならい、色と余白は `--dfe-` の変数で指定する。e-class の要素に当てる指定は、Deffica の部品を含むことを条件にする（COEX-003 の CSS の条件。例：目次を含む左の列だけを画面に留める指定）
- 部品を足す処理は、同じ場所に部品を2つ以上足さない
- 前提にした要素が見つからないときは、その要件の処理は何もせず、e-class 本来の表示と動きに任せる（G-2）。利用者にエラーを出さない
- BetterE-class が有効な間は、この文書の要件はどれも動かない（COEX-003）

## 要件

### PAGE-001 設定画面の「目次を表示」のスイッチ

- 状態: Implemented
- 優先度: 必須

ECORE-002 の「コース」（`course`）のカテゴリに並べるスイッチの名前、説明、補足を決めます。文言は BetterE-class の `popup.html:197-199` のとおりで、製品名は含みません。

| スイッチ（ECORE-001 の項目） | 名前 | 説明 | 補足 |
|---|---|---|---|
| `enableTocSidebar` | 目次を表示 | コースページの左の列（タイムラインの下）に目次を表示します | 切り替えると、開いているコースページを再読み込みします |

- 既定値はオンで（ECORE-001）、切り替えるとコースページのタブを再読み込みする（ECORE-003、UI-003）
- このスイッチは PAGE-002 と PAGE-003 だけを切り替える

受け入れ条件:
- テストで、設定画面の HTML の `course` のカテゴリにある `enableTocSidebar` のスイッチの名前、説明、補足が、上の表と1文字も違わない
- 設定画面で「コース」を開くと、`enableTocSidebar` のスイッチが1つだけ並び、最初はオンである

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/eclass-popup-settings.test.js`）：「PAGE-001: the table-of-contents switch text」（条件1）。条件2は 「ECORE-002: the e-class categories, in order, with their switches in order」 と 「ECORE-001, ECORE-002: an empty storage shows every e-class switch at its default」
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：「コース」にはスイッチが1つだけ並び、名前、説明、補足は仕様のとおりで、最初はオンだった
- このスイッチで e-class のページの動きが変わることは、そのスクリプトの要件を実装するときに確かめる

### PAGE-002 コースの目次を左の列に出す

- 状態: Implemented
- 優先度: 推奨

e-class 本来の目次（窓の中の `ul.cm-sideNav_folders`）から、コースページの左の列に目次を作り、本来の目次のボタンと窓を隠します。BetterE-class の `course-toc-sidebar.js:25-306`、`:430-511`、`utils/material-icons.js` の動きです。

始まり方と設定の変化（`course-toc-sidebar.js:25-53`）:

- ページを読み込んだら `enableTocSidebar` を読む。オンなら、ページの読み込みが終わってから目次を作る。オフなら何もしない
- ページを開いている間に `enableTocSidebar` が変わったこと（ECORE-001 の変更の知らせ）を受けたら、オンに変わったときはページを自分で再読み込みし、オフに変わったときは目次と、本来の目次を隠す `style` を取り除く（Q-PAGE-1）

目次の作り方:

- `ul.cm-sideNav_folders` がなければ何もしない
- `ul.cm-sideNav_folders` に `li` が1つもなければ、「教材一覧」の形（下の「教材一覧の形」）にする
- そうでなければ「目次」の形にする。題は「目次」で、題の右に「すべて展開」「すべて閉じる」の `<button type="button">` を置く（PAGE-003）
- `ul.cm-sideNav_folders` の `li` ごとに、中の最初の `<a>` を見る。`<a>` がない `li` は飛ばす
  - `<a>` が `href` 属性を持ち、その値が `switchQuestion('<回の ID>')` の形でなければ、`<a>` の文字だけの行にする。押しても何もしない。`href` 属性を持たない `<a>` の扱いは、この要件では決めない（「確かめていないこと」を参照）
  - 回の ID（先頭の `#` を除く）の要素を、その回の中身とする。中身の中の `.list-group-item`（教材）のうち、下の「教材の読み方」で読めたものを、その回の教材とする
  - 回の中身がないか、教材が1つもなければ、回の名前のリンクだけの行にする。押すと、回の中身があれば、その先頭まで画面を滑らかに動かし（`scrollIntoView` の `block: "start"`）、その行を選んだ印にする。回の中身がなければ、何もしない（印も付けない）
  - 教材があれば、行の先頭に開閉のボタン、続けて回の名前のリンク、末尾に状態の印を置き、行の下に教材の一覧を置く。最初は閉じている
    - 開閉のボタンは `<button type="button">` で、右向きの山形の線画（14px）。`aria-expanded`（最初は `false`）、`aria-controls`（教材の一覧の ID）、`aria-label`（「<回の名前>の教材を表示」）を持つ。押すと開閉を切り替える
    - 回の名前のリンクを押しても、開閉を切り替える
    - 状態の印：回の教材に新着があれば「New」の札。回の教材がすべて利用できなければ、行を利用できない印にし、鍵の線画（`role="img"`、`aria-label` は「すべての教材が利用できません」）を出し、印の `title` を「すべての教材が利用できません」にする。どちらもなければ何も出さない
- 回の名前は、`<a>` の文字のまま。ページから読んだ文字は `textContent` で入れる

教材の読み方（`course-toc-sidebar.js:116-132`）:

- 教材の中の `h4` を題の要素とする。`h4` がなければ、その教材は使わない
- 開ける教材：`h4` の中に `<a>` がある
- 新着：`h4` の中に `.cl-contentsList_new` がある
- 未読：開ける教材で、教材の文字に「利用回数」を含まない（一度も開いていない教材には利用回数の行がないため）
- 種類：`.cl-contentsList_categoryLabel` の文字（なければ空）
- 題：`h4` の文字の前後の空白を除いたもの。新着で、題が `New` で始まるなら、`New` と続く空白を除く

教材の行（`course-toc-sidebar.js:145-186`、`utils/material-icons.js`）:

- 先頭に、種類のアイコン（14px）を置く。種類とアイコンの対応は次のとおりで、表にない種類と空の種類はファイルのアイコン（`file`）にする。種類が空でなければ、アイコンに `role="img"` と `aria-label`（種類の文字）を付ける

| 種類 | アイコン（BetterE-class の `utils/icons.js` の名前） |
|---|---|
| 資料 | `fileText` |
| 試験 | `pencil` |
| レポート、レポート(成績非公開) | `clipboard` |
| アンケート | `chart` |
| 掲示板 | `message` |
| 教材 | `paperclip` |
| リンク | `link` |
| 動画 | `video` |

- 続けて題、未読なら青い点（`title` と `aria-label` は「未読」、`role="img"`）、新着なら「New」の札を置く
- 開ける教材の行を押すと、その教材を画面の中央まで滑らかに動かし（`block: "center"`）、教材を 1.6 秒だけ淡い色で強調し、その行を選んだ印にする
- 選んだ印（BetterE-class の `active` のクラスにあたる印。PAGE-003 の読んでいる回の強調とは別）の付け方は、BetterE-class のとおり、行の種類ごとに分ける。「目次」の形では、教材の行を押すと、目次の中のほかの教材の行から印を外してその行に付ける。回の名前のリンクだけの行を押すと、ほかの回の名前のリンクの印を外してその行に付ける。この2種類は互いの印を外さないので、教材の行と回の名前のリンクだけの行に1つずつ、合わせて2つの印が同時に付くことがある。回の名前のリンクだけの行の印には、見た目の指定を付けない（BetterE-class の `course-sidebars.css:229-232` にもなく、見た目は変わらない）。「教材一覧」の形では、押した行だけに付き、ほかの行から外す
- 開けない教材の行は、利用できない印にし、`aria-disabled="true"`、`title` は「現在は利用できません」、末尾に鍵の線画を置く。押しても何もしない

教材一覧の形（`course-toc-sidebar.js:430-456`）:

- ページのすべての `section.panel-default .list-group-item` を、上の「教材の読み方」で読む。読めた教材がなければ何もしない
- 題は「教材一覧」で、「すべて展開」「すべて閉じる」は置かない。教材を、回に分けずに上の「教材の行」として並べる

置く場所と、本来の目次を隠すこと:

- 左の列（`.col-sm-4.col-md-3`）があれば、その最後（タイムラインの下）に置く。なければ、画面の右端に重ねる浮いた枠（幅 256px、上から 60px、画面の高さから 80px 引いた高さまで、中でスクロールする）にして `body` の最後に置く
- 浮いた枠の目次は、画面の幅が 768px 以下のときは隠す（`display: none`）。左の列に置いた目次は、この指定で隠さない
- 画面の幅が 768px 以上のとき、目次を含む左の列を、スクロールしても画面の上（16px）に留め、列の高さを画面の高さから 32px 引いた高さまでにして、列の中でスクロールさせる
- 目次を置いたら、本来の目次を隠す `style` を `head` に1つ足す。隠すのは、`ul.cm-sideNav_folders`、目次の窓を開くボタン（`button[data-target="#labelModal"]`、`.modalBtn[data-target="#labelModal"]`）、目次の窓（`#labelModal`）である
- 目次は `section` の要素で、`aria-label` に題（「目次」か「教材一覧」）を持つ

受け入れ条件:
- テストで、コースページを見立てたページ（左の列 `.col-sm-4.col-md-3`、`ul.cm-sideNav_folders` に `<a href="javascript:switchQuestion('#s1')">第1回 〇〇の概要</a>` と `#s2` の2つの `li`、`section#s1.panel-default` に教材が2つ（1つは `h4` に `<a>` と `.cl-contentsList_new` と種類「資料」があり「利用回数」がない、1つは `h4` に `<a>` がない）、`section#s2.panel-default` に教材が1つ）を `enableTocSidebar` をオンにして読み込むと、左の列の最後に「目次」の目次が1つ置かれ、2つの回の行がある。第1回の行には「New」の札があり、鍵の印はない
- 同じテストで、第1回の開閉のボタンを押すと `aria-expanded` が `true` になり、教材が2行見える。1行目は資料のアイコン（`aria-label` は「資料」）、題、未読の点、「New」の札を持ち、2行目は `aria-disabled="true"` で `title` が「現在は利用できません」である
- 同じテストで、1行目の教材を押すと、その教材の要素の `scrollIntoView` が `{ behavior: "smooth", block: "center" }` で呼ばれ、教材の要素に強調のクラスが付き、1.6 秒後に外れる。2行目を押しても `scrollIntoView` は呼ばれない
- 同じテストで、第3回の中身（`section.panel-default#s3`）に教材が1つもない `li` を足して読み込むと、第3回は回の名前のリンクだけの行になる。第1回の教材の行（1行目）を押してから第3回の行を押すと、1行目の印は残り、第3回の行にも印が付き、第3回の中身の `scrollIntoView` が `{ behavior: "smooth", block: "start" }` で呼ばれる。続けて第2回の教材の行（`h4` に `<a>` がある形にしておく）を押すと、1行目の印は外れ、第3回の行の印は残る。第3回の行に付く印に、見た目を変える CSS の指定はない。`#s3` の要素がないページでは、第3回の行を押しても、`scrollIntoView` は呼ばれず、印も付かない
- 左の列がないコースページ（浮いた枠）を見立て、画面の幅を 768px 以下にすると、浮いた枠の計算済みの `display` が `none` になり、769px 以上では `none` にならない。左の列に置いた目次は、どの幅でも `display` が `none` にならない（スタイルの指定は、実際のブラウザでの確かめでもよい）
- 同じテストで、`head` に本来の目次を隠す `style` が1つあり、`ul.cm-sideNav_folders` と `#labelModal` の計算済みの `display` が `none` である
- 同じテストで、`ul.cm-sideNav_folders` が空のページでは「教材一覧」の目次になり、「すべて展開」がない。`ul.cm-sideNav_folders` がないページ、`enableTocSidebar` がオフのページでは、目次は置かれず、`style` も足されない
- 同じテストで、ページを開いたまま `enableTocSidebar` をオフにする変更の知らせを渡すと、目次と `style` が取り除かれる
- 実際の e-class でコースページを開くと、左の列のタイムラインの下に目次が出て、e-class の目次のボタンが見えない。回の名前を押すと教材の一覧が開き、教材を押すとその教材まで画面が動く

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-course-page.test.js`）：「PAGE-002: one TOC at the end of the left column, with a New badge and no lock on the first section」、「PAGE-002: opening a section shows the material rows with type, unread, New and unavailable」、「PAGE-002: a material click scrolls it to the center and flashes it for 1.6 s; an unavailable row does not scroll」、「PAGE-002: a section-only row scrolls to the start and the active marks follow the rules」、「PAGE-002: one style hides the original TOC」、「PAGE-002: without the left column the panel floats and its CSS hides it at 768px or less」、「PAGE-002: an empty list shows 教材一覧 without すべて展開; no list or the switch off adds nothing」、「PAGE-002: turning the switch off removes the TOC and the style」、「PAGE-002: turning the switch on reloads the page」、「PAGE-002: running twice adds and wires one TOC, one style and one scroll listener」
- テスト（`tests/manifest.test.js`）：「PAGE-002: the course page row loads the parts before the features」
- 実際の e-class：コースページに目次が出て、本来の目次は計算済みの `display` が `none` だった。回の名前を押すと教材の一覧が開き、教材を押すとその教材まで画面が動いて一瞬強調された（教材は開いていない）。回をすべて開く、すべて閉じるのボタンも動いた
- 未確認：目次がタイムラインの下に並ぶことの目視。本来の目次を開くボタンと窓（`#labelModal`）が隠れること。左の列がないコースページの浮いた目次（該当するページがなかった）

### PAGE-003 目次の強調と自動の開閉を、読んでいる回に合わせる

- 状態: Implemented
- 優先度: 推奨

「目次」の形（PAGE-002）で、ページのスクロールに合わせて、読んでいる回を強調し、読んでいる回と前後の回を開きます。BetterE-class の `course-toc-sidebar.js:17-23`、`:291-302`、`:308-428` の動きです。「教材一覧」の形では動きません。

回と目次の行の対応:

- ページの `section.panel-default[id]` を回とする。回の `.panel-title` の文字（前後の空白を除く）が、目次の行の回の名前とちょうど同じなら、その回とその行を結び付ける
- 結び付いた回をページの順に並べたものを、以下「並び」とする。並びが空なら、この要件は何もしない

読んでいる回:

- ページの下端まで（2px の差まで）スクロールしているときは、並びの最後の回
- そうでなければ、上端が画面の高さの 1/3 の線より上（以下）にある回のうち、並びで最後のもの。どの回も線より下なら、並びの最初の回

読んでいる回が変わったとき:

- その回の行を強調する（回の名前を太字にする印）。ほかの行の強調を外す
- 開いておく範囲は、読んでいる回を真ん中にした連続する3回（並びが3回未満なら全部）。並びの端では、範囲が並びの中に収まるようにずらす（例：最初の回を読んでいれば、最初の3回）
- 利用者が自分で開閉していない行は、範囲の中なら開き、範囲の外なら閉じる。利用者が自分で開閉した行（開閉のボタン、回の名前のリンク、「すべて展開」「すべて閉じる」で開閉した行）は、そのページを開いている間、動かさない
- 強調した行が左の列の見えている範囲の外にあれば、左の列だけをスクロールして、行の見出しが 8px の余白を持って見えるようにする。ページ全体はスクロールしない。左の列がスクロールできないときは何もしない

いつ確かめるか:

- 目次を置いた直後に1回確かめる
- ページのスクロールのたびに、描画1回につき多くとも1回確かめる。スクロールの受け口は `passive` にする
- 目次の行や教材の行を押したら、1 秒の間は確かめず、1 秒後に1回確かめる。押した行への滑らかなスクロールの途中で、強調が動かないようにするためである

開閉:

- 開くときは、教材の一覧の高さを、中身の高さまで 240 ミリ秒で広げ、広げ終わったら（終わりの知らせが来ないときは 0.4 秒で）高さの上限を外す。閉じるときは、今の高さから 0 まで縮める（[course-top.md](course-top.md) の TOP-006 と同じ開閉の部品）
- 開閉のボタンの `aria-expanded` を、開閉に合わせて変える
- 「すべて展開」を押すと、すべての行を開き、すべての行を利用者が自分で開閉した行にする。「すべて閉じる」も同じく、すべて閉じる

受け入れ条件:
- テストで、回が5つ（`section.panel-default#s1`〜`#s5`、`.panel-title` は目次の回の名前と同じ）あるコースページを見立て、画面の高さを 900px、各回の高さを 1000px にして読み込むと、第1回の行が強調され、第1回〜第3回の行が開き、第4回と第5回は閉じている
- 同じテストで、第3回の上端が画面の上から 200px（1/3 の線の 300px より上）になるまでスクロールすると、第3回が強調され、第2回〜第4回が開き、第1回と第5回が閉じる
- 同じテストで、第5回の開閉のボタンを押して開いてからスクロールして第1回に戻ると、第5回は開いたままで、第4回は閉じる
- 同じテストで、ページの下端までスクロールすると、第5回が強調される
- 同じテストで、「すべて閉じる」を押してからスクロールしても、どの行も開かない
- 実際の e-class で、回が4つ以上あるコースページを開いて下へスクロールすると、目次の強調が読んでいる回に移り、開いている回が入れ替わる

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-course-page.test.js`）：「PAGE-003: the section at the reading line is marked and its neighbours open」、「PAGE-003: a section the user toggled stays as the user left it」、「PAGE-003: the page bottom marks the last section」、「PAGE-003: after すべて閉じる no section opens by scrolling」
- 実際の e-class：回が11あるコースページをスクロールすると、強調が読んでいる回に移り（途中と最下部）、開いている回が3つで入れ替わった

### PAGE-004 タイムラインを見出しで開閉する

- 状態: Implemented
- 優先度: 推奨

コースページの左の列の「タイムライン」の見出しを開閉のボタンにし、閉じた状態を覚えます。BetterE-class の `course-timeline-toggle.js` の動きです。設定はなく、いつも動きます（Q-ECORE-1）。

- ページの読み込みが終わったら、左の列（`.col-sm-4.col-md-3`）の直接の子の `h3.page-header` のうち、文字の前後の空白を除いたものがちょうど「タイムライン」の見出しを探す。見出しの直後の兄弟の要素を、タイムラインの中身とする。どちらかがなければ何もしない。見出しにすでに Deffica の開閉のボタンがあれば何もしない
- 中身に ID がなければ、Deffica の ID を付ける
- 見出しの中身を、`<button type="button">` 1つに置き換える。ボタンは、右向きの山形の線画（14px）と、見出しの文字（前後の空白を除いたもの）を持ち、`aria-controls` は中身の ID である。見た目は [course-top.md](course-top.md) の TOP-006 の見出しのボタンと同じ部品にする
- `chrome.storage.local` の `deffica:eclass:ui:courseTimelineCollapsed` を読み、真なら閉じた状態、それ以外（キーがない、読み出しの例外）なら開いた状態にする。閉じた状態では、中身に `hidden` 属性を付け、見出しに閉じた印のクラスを付け、ボタンの `aria-expanded` を `false` にする。開いた状態はその逆にする
- ボタンを押すと、開閉を切り替え、閉じたら `true`、開いたら `false` を `deffica:eclass:ui:courseTimelineCollapsed` に書く。書き込みの例外は、コンソールにだけ出す。アニメーションはしない
- 覚える状態は、どのコースページにも共通の1つである。あるコースページで閉じると、ほかのコースページでも閉じた状態で始まる
- 読み込んだだけでは書かない。`betterEclass_ui_courseTimelineCollapsed` は読まない（BASE-002）

受け入れ条件:
- テストで、コースページを見立てたページ（左の列の直接の子に `<h3 class="page-header">タイムライン</h3>` と、その直後の `div`）を読み込むと、見出しの中が開閉のボタン1つになり、ボタンの文字は「タイムライン」、`aria-expanded` は `true`、`div` に `hidden` がない。処理をもう一度走らせても、ボタンは増えない
- 同じテストで、ボタンを押すと、`div` に `hidden` が付き、`aria-expanded` が `false` になり、`deffica:eclass:ui:courseTimelineCollapsed` に `true` が書かれる
- 同じテストで、`deffica:eclass:ui:courseTimelineCollapsed` に `true` を置いて読み込むと、最初から閉じている。何も押さなければ、`chrome.storage.local.set` は呼ばれない
- 同じテストで、`chrome.storage.local` に `betterEclass_ui_courseTimelineCollapsed: true` だけを置いて読み込むと、開いた状態で始まる
- 同じテストで、見出しの文字が「タイムライン（新着）」のページでは、ボタンは置かれない
- 実際の e-class で、コースページの「タイムライン」の見出しを押すと閉じ、別のコースページを開いても閉じたまま始まる。見出しに Tab キーで移り、Enter キーを押すと開く

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-course-page.test.js`）：「PAGE-004: the heading becomes one open toggle, also when run twice」、「PAGE-004: a click hides the timeline and stores true」、「PAGE-004: a stored true starts collapsed and writes nothing」、「PAGE-004: the old betterEclass_ui_ key is ignored」、「PAGE-004: a heading other than タイムライン gets no toggle」
- 実際の e-class：「タイムライン」の見出しにフォーカスを置いて Enter キーを押すと閉じ、Tab キーでフォーカスが次へ移った。別のコースページを開いても閉じたまま始まり、押すと開いた（キーはブラウザの自動操作で送り、見出しへのフォーカスはスクリプトで置いた）
- 未確認：Tab キーで見出しに移ることと、閉じた見出しを Enter キーで開くこと

### PAGE-005 「E-class Top」のボタンを足す

- 状態: Implemented
- 優先度: 推奨

コースページの下の「Top」のボタン（ページの先頭へ戻るボタン）の隣に、e-class のトップページへ移る「E-class Top」のボタンを足し、2つを中央に寄せます。BetterE-class の `eclass-top-button.js` の動きです。設定はなく、いつも動きます（Q-ECORE-1）。

- `onclick` 属性がちょうど `scrollGoTop()` の `button` を探す（[../architecture.md](../architecture.md) の Q-ECORE-7 の決定）。なければ何もしない。ボタンの親の要素がなければ何もしない
- 親の要素に、すでに Deffica の「E-class Top」のボタンがあれば何もしない
- 親の要素に、次のインラインのスタイルを付ける：`text-align: center`、`display: flex`、`justify-content: center`、`gap: 10px`、`margin-bottom: 1em`、`width: 100%`、`padding-left: 0`、`padding-right: 0`、`transform: translateX(-60px)`（e-class の列の配置のずれを打ち消すため）
- 「Top」のボタンの直後に `<button type="button">` を1つ足す。文字は「E-class Top」
- 押すと、同じタブで `https://eclass.doshisha.ac.jp/webclass/` へ移る。移る先は e-class のトップページに決まっていて、利用者が押したときの移動なので、DUET へリクエストが向くことはない（ECORE-008 の対象外）
- `debugMode` がオンなら、コンソールに詳しいログを出してよい（[../architecture.md](../architecture.md) の Q-ECORE-9）

受け入れ条件:
- テストで、コースページを見立てたページ（`div` の中に `<button onclick="scrollGoTop()">Top</button>`）を読み込むと、「Top」の直後に「E-class Top」のボタンが1つ足され、`div` の計算済みの `display` が `flex`、`justify-content` が `center` である。処理をもう一度走らせても、ボタンは増えない
- 同じテストで、「E-class Top」を押すと、同じタブの移動先が `https://eclass.doshisha.ac.jp/webclass/` になる
- 同じテストで、`onclick` が `scrollGoTop();`（末尾にセミコロン）のボタンしかないページでは、何も足されない
- 実際の e-class でコースページの下までスクロールすると、「Top」と「E-class Top」が並んで中央に出て、「E-class Top」を押すとトップページが開く

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-course-page.test.js`）：「PAGE-005: E-class Top follows the Top button and opens the top page」、「PAGE-005: running twice leaves one button」、「PAGE-005: without the Top button nothing happens」
- 実際の e-class：「Top」の直後に「E-class Top」が並び、親の要素は `flex` と中央寄せだった。押すとトップページが開いた

## 確かめていないこと

| 内容 | 関係する要件 |
|---|---|
| 今の e-class のコースページで、本来の目次が `ul.cm-sideNav_folders` の `li` の `<a href="javascript:switchQuestion('#…')">` の形か。回の `.panel-title` の文字が、目次の回の名前とちょうど同じか | PAGE-002、PAGE-003 |
| 一度も開いていない教材に「利用回数」の行がないこと。教材の種類の文字（資料、試験など）が上の表のとおりか | PAGE-002 |
| 左の列のない形のコースページがあるか（浮いた枠の目次が出る場面） | PAGE-002 |
| `ul.cm-sideNav_folders` の `li` に、`href` 属性のない `<a>` を持つものがあるか。BetterE-class では、`href` 属性を読んで `switchQuestion(…)` を探す処理が例外を投げ、その `li` で目次の作成が止まる（そこから後ろの行も、目次を置く処理も、本来の目次を隠す処理も動かない）。この動きは要件にしない。移すときに、その `<a>` の `li` だけを飛ばして続けてよいのは、ほかの動き（行の並び、目次を置く場所、本来の目次を隠すこと）を変えないと確かめられるときだけである。それまでは決めず、観察として残す | PAGE-002 |
| `translateX(-60px)` の打ち消しが、今の e-class の配置で中央に見えるか。画面の幅が狭いときに、ボタンが列の外へはみ出さないか | PAGE-005 |
| `http` のコースページで「E-class Top」を押すと、`https` のトップページへ移る。`http` で e-class を使う場面があるか | PAGE-005 |

## 未決事項

メンテナーが段階 1 の受け入れのときに決めます。2026-12-11 に、どれも勧める答えのとおりに決まり、要件はその答えで書いています。設定のないタイムラインの開閉と「E-class Top」は [../architecture.md](../architecture.md) の Q-ECORE-1、「E-class Top」を足す場所は Q-ECORE-7 が扱います。

### Q-PAGE-1 「目次を表示」をオンにしたとき、ページが自分でも再読み込みする

BetterE-class の設定画面は、「目次を表示」を切り替えると、開いているコースページを再読み込みします（`popup.js:43`、ECORE-003）。さらに、コースページの目次のスクリプトも設定の変化を受けて、オンになったときは自分でページを再読み込みし、オフになったときは目次を取り除きます（`course-toc-sidebar.js:38-53`）。そのため、オンにすると、設定画面とページの両方から再読み込みが起き、短い間に2回読み込まれることがあります。BetterE-class の文書は「設定でオン・オフ切り替え可能」とだけ書いています（`docs/BetterE-class.md:168`）。

- 選択肢 A：コードのとおり、ページのスクリプトも変化を受けて、オンなら再読み込みし、オフなら目次を取り除く
- 選択肢 B：ページのスクリプトは変化を受けず、設定画面の再読み込み（ECORE-003）だけで反映する。読み込みが1回で済むが、BetterE-class と動きが変わる。設定画面がタブに届かない場合（`tabs` 権限なしで `chrome.tabs.reload` が動かないなど、[../architecture.md](../architecture.md) の「確かめていないこと」）は、ページを手で読み込み直すまで変わらない

勧める答え：選択肢 A。再読み込みするのはコースページ（e-class のタブ）だけで、DUET のタブには触れない（e-class の P-3）。2回読み込まれても、コースページの表示は同じである。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。
