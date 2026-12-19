# トップページ

- 状態: Accepted
- 要件 ID の接頭辞: `TOP`
- 最終更新: 2026-12-19

## この機能が解決すること

e-class のトップページ（科目一覧）は、管理者からのお知らせ、時間割表、その他の科目、学期のフィルターが縦に長く並びます。よく使う科目を開くには、毎回この中から探す必要があります。時間割表には、授業のない土曜日や6・7限の行も並びます。

Deffica は、よく使う科目をピン留めして右の列にまとめ、科目一覧のセクションを見出しで折りたためるようにし、時間割表の土曜日と6・7限を隠せるようにします。

この文書の要件は、BetterE-class v1.8.4 のコードの動きを書いたものです。BetterE-class の文書（`docs/BetterE-class.md`）とコードが食い違うところはコードに合わせ、食い違いを「未決事項」に残しました。締切の札と締切課題リストは、同じトップページに出ますが、[deadlines.md](deadlines.md) の `DUE` が決めます。

## 利用者から見た動き

- 設定でオンにすると、時間割表の土曜日の列、6限と7限の行が隠れる。設定画面で切り替えると、ページを読み込み直さずにすぐ変わる（TOP-002）
- 科目のリンクにマウスを合わせると、名前の横にピンのボタンが出る。押すと、右の列の「ピン留め科目」に加わる。もう一度押すか、「ピン留め科目」の行の「×」を押すと外れる（TOP-003、TOP-004）。ピン留めは、ブラウザを閉じても残る（TOP-005）
- 管理者からのお知らせ、参加している科目、その他の科目、表示する学期の見出しを押すと、その下が閉じたり開いたりする。閉じた状態は、次にトップページを開いたときも残る（TOP-006）

## この文書の要件に共通する決まり

- 動くページはトップページ（`/webclass/`、`/webclass/?*`、`/webclass/index.php*`）のいちばん上のページで、どの要件も `document_idle` に読み込む（BetterE-class の `manifest.json:100-136`）
- 設定の項目と既定値は [../architecture.md](../architecture.md) の ECORE-001、設定画面での並べ方は ECORE-002、設定を変えたときの e-class のタブへの伝え方は ECORE-003 が決める。`hideSaturday` と `hide67thPeriod` は、設定画面が e-class のタブへ `eclass:scheduleSettingsChanged`（ECORE-004）を送って、すぐ反映する
- ピン留め（TOP-003〜TOP-005）と折りたたみ（TOP-006）には設定がなく、いつも動く（[../architecture.md](../architecture.md) の Q-ECORE-1 の決定）
- 画面の状態は、`chrome.storage.local` の次の2つのキーに置く（[../../../architecture.md](../../../architecture.md) の BASE-002、[../architecture.md](../architecture.md) の Q-ECORE-4 の決定）。どちらも、ページを読み込んだときに読み、利用者の操作で変わったときに書く。読み込んだだけでは書かない（TOP-005 の URL の書き直しを除く）
  - `deffica:eclass:ui:pinnedCourses`：ピン留め科目（TOP-005）
  - `deffica:eclass:ui:collapsedSections`：折りたたんだセクション（TOP-006）
- 元の拡張機能の保存データは読まない（BASE-002）。BetterE-class の `betterEclass_ui_pinnedCourses`、`betterEclass_ui_collapsedSections` のキーも、古い版がページの `localStorage` に置いた `betterEclassPinnedCourses`、`betterEclassCollapsedSections` も読まず、書き換えも消去もしない
- この文書の機能は、e-class へリクエストを送らない。ピン留め科目のリンクと科目のリンクは、利用者が押したときの移動である（ECORE-008 の対象外）
- ページに足す要素の名前（クラス、ID、`data-` 属性）と CSS 変数は、`dfe-` と `--dfe-` で始める（[../../../architecture.md](../../../architecture.md) の BASE-003）。BetterE-class の名前を替えたもの（例：ピン留め科目の一覧の ID `dfe-pinned-courses`、ピンのボタンのクラス `dfe-pin-button`、ピン留め済みの印 `dfe-is-pinned`、閉じたセクションの印 `dfe-is-collapsed`）を使ってよく、具体的な名前は実装で決めてよい。BetterE-class の `collapsed`、`is-collapsed`、`is-pinned`、`has-action` のような接頭辞のない状態のクラスも、`dfe-` を付けた名前にする。e-class の要素（科目のリンクの親、セクションの見出し、学期のフィルターの `div`）に付けるクラスも `dfe-` で始める。e-class のクラスは、Q-TOP-1 の決定（選択肢 A）のとおり、Deffica の部品に付けてよい
- ピン留め科目の一覧の見た目（枠、題の帯、行、「×」）は、BetterE-class の `side-widgets.css` と `pinned-courses.css` にならい、締切課題リスト（[deadlines.md](deadlines.md) の DUE-003）と同じ部品を使う。色と余白は `--dfe-` の変数で指定する
- 部品を足す処理は、同じ場所に部品を2つ以上足さない
- 前提にした要素が見つからないときは、その要件の処理は何もせず、e-class 本来の表示と動きに任せる（G-2）。利用者にエラーを出さない
- BetterE-class が有効な間は、この文書の要件はどれも動かず、画面の状態のキーも書かない（COEX-003）

## 要件

### TOP-001 設定画面の「土曜日を非表示」「6・7限を非表示」のスイッチ

- 状態: Implemented
- 優先度: 必須

ECORE-002 の「トップページ」（`top`）のカテゴリに並べるスイッチのうち、この文書の機能のものの名前と説明を決めます。文言は BetterE-class の `popup.html:170-171`、`:179-180` のとおりで、製品名は含みません。どちらも再読み込みをしないので、補足はありません（UI-003）。同じカテゴリの `enableDeadlineHighlight` の文言は [deadlines.md](deadlines.md) の DUE-001 が決めます。

| スイッチ（ECORE-001 の項目） | 名前 | 説明 |
|---|---|---|
| `hideSaturday` | 土曜日を非表示 | 時間割表の土曜日列を非表示にします |
| `hide67thPeriod` | 6・7限を非表示 | 時間割表の6限と7限の行を非表示にします |

- どちらも既定値はオフで（ECORE-001）、切り替えると、設定画面が `*://eclass.doshisha.ac.jp/webclass/*` のタブへ `eclass:scheduleSettingsChanged` を送る。タブは再読み込みしない（ECORE-003）

受け入れ条件:
- テストで、設定画面の HTML の `top` のカテゴリにある2つのスイッチの名前と説明が、上の表と1文字も違わず、補足がない
- 設定画面で「トップページ」を開くと、2つのスイッチが `enableDeadlineHighlight` のあとに上の表の順で並び、どちらも最初はオフである

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/eclass-popup-settings.test.js`）：「TOP-001: the two timetable switch texts」（条件1）。条件2は 「ECORE-002: the e-class categories, in order, with their switches in order」 と 「ECORE-001, ECORE-002: an empty storage shows every e-class switch at its default」
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：「トップページ」の2つのスイッチは `enableDeadlineHighlight` のあとに順に並び、名前と説明は仕様のとおりで、どちらも最初はオフだった
- このスイッチで e-class のページの動きが変わることは、そのスクリプトの要件を実装するときに確かめる

### TOP-002 時間割表の土曜日と6・7限を隠す

- 状態: Implemented
- 優先度: 推奨

時間割表（`#schedule-table`）の土曜日の列と、6限と7限の行を、設定に従って隠します。BetterE-class の `schedule-customizer.js` の動きです。

- ページを読み込んだら `hideSaturday` と `hide67thPeriod` を読み、ページの読み込みが終わってから約 100 ミリ秒後に当てる
- 土曜日の列：`#schedule-table` の `thead th` のうち、文字に「土曜日」を含む最初の見出しの番号（0 から数える）を求める。`hideSaturday` がオンなら、その見出しと、`tbody` の各行の `td` のうち同じ番号のものを隠す（`style.display` を `none` にする）。オフなら、`style.display` を空にして戻す。「土曜日」の見出しがなければ何もしない
- 6・7限の行：`#schedule-table` の `tbody tr` のうち、`data-class_order` 属性が `6` か `7` の行を、`hide67thPeriod` がオンなら隠し、オフなら `style.display` を空にして戻す
- `#schedule-table` がなければ何もしない
- `type` がちょうど `eclass:scheduleSettingsChanged` のメッセージ（ECORE-004）を受けたら、中身の `settings.hideSaturday` と `settings.hide67thPeriod` を、それぞれ値が真ならオン、それ以外ならオフとして覚え、すぐに上の2つを当て直す。ほかの `type` のメッセージは無視する。接頭辞のない `scheduleSettingsChanged` も無視する
- 設定の変更の知らせ（ECORE-001）は受けない。設定画面からのメッセージだけで、開いているページに反映する

受け入れ条件:
- テストで、時間割表を見立てたページ（`thead` に「」「月曜日」…「土曜日」の7つの `th`、`tbody` に `data-class_order` が 1〜7 の7行、各行に7つの `td`）を、`hideSaturday` をオンにして読み込むと、「土曜日」の `th` と、各行の7つ目の `td` が隠れ、ほかは隠れない
- 同じテストで、`hide67thPeriod` をオンにして読み込むと、`data-class_order` が 6 と 7 の行だけが隠れる
- 同じテストで、両方オフで読み込んだあと、`{ type: "eclass:scheduleSettingsChanged", settings: { hideSaturday: true, hide67thPeriod: false } }` を受けると、土曜日の列だけが隠れる。続けて `{ …, settings: { hideSaturday: false, hide67thPeriod: true } }` を受けると、土曜日の列が戻り、6限と7限の行が隠れる
- 同じテストで、`{ type: "scheduleSettingsChanged", settings: { hideSaturday: true } }`（接頭辞なし）を受けても、何も変わらない
- 実際の e-class でトップページを開いたまま、設定画面で「土曜日を非表示」をオンにすると、タブを再読み込みせずに時間割表の土曜日の列が消え、オフにすると戻る。「6・7限を非表示」も同じである

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-top-page.test.js`）：「TOP-002: hideSaturday hides the Saturday column」、「TOP-002: hide67thPeriod hides periods 6 and 7」、「TOP-002: the prefixed message applies both values without reload」、「TOP-002: an unprefixed scheduleSettingsChanged is ignored」
- テスト（`tests/manifest.test.js`）：「TOP-002: the top page rows load in order」
- 実際の e-class：トップページを開いたまま2つのスイッチをオンにすると、再読み込みせずに土曜日の列（見出しと7つのマス）と6・7限の行が消え、オフにすると戻った

### TOP-003 科目の名前の横にピンのボタンを足す

- 状態: Implemented
- 優先度: 推奨

時間割表と科目の一覧の科目のリンクの横に、ピン留めを切り替えるボタンを足します。BetterE-class の `pinned-courses.js:166-250` と `pinned-courses.css` の動きです。

ボタンを足す:

- TOP-005 の読み出しが終わり、ページの読み込みが終わってから、次の描画のあと約 100 ミリ秒で動く。締切課題リスト（DUE-003）を先に置くためである。TOP-004 の一覧を置いてから、ボタンを足す。一覧を置くときに例外が出ても、ボタンは足す
- 対象は、`#schedule-table` の中と `.courseTree` の中の、`href` に `/course.php/` を含む `<a>`
- リンクの親の要素に、すでに Deffica のピンのボタンがあれば足さない
- リンクの直後に、Deffica の要素（`span`）で包んだ `<button type="button">` を1つ足す。中身はピンの線画（14px）。ボタンに、リンクの URL（`href`）を `data-dfe-` の属性で持たせる。`aria-label` は、リンクの文字の前後の空白と先頭の `»` と空白を除いたものに「 をピン留め」を付けたもの
- リンクの親の要素に、マウスを合わせたときにボタンを出すための Deffica のクラスを付ける

ボタンの状態:

- リンクの科目がピン留めされているか（科目の見分け方は TOP-005）を、ページのすべてのピンのボタンに映す。同じ科目のボタンが複数あれば、すべて同じ状態にする
  - ピン留め済み：ピン留め済みの印のクラス、`aria-pressed="true"`、`title` は「ピン留めを解除」。ピンを塗りつぶし、アクセントの色（`--dfe-color-accent`）にする
  - ピン留めしていない：`aria-pressed="false"`、`title` は「ピン留めする」。色は薄い色（`--dfe-color-faint`）
- マウスを合わせられる機器（`@media (hover: hover)`）では、ピン留めしていないボタンは、科目の行にマウスを合わせるか、行の中にフォーカスがあるときだけ見える。ピン留め済みのボタンは、いつも見える。マウスを合わせられない機器では、いつも見える
- キーボードのフォーカスでは 2px の輪郭線（`--dfe-color-focus`）を出す

押したとき:

- リンクへの移動とページのほかの処理を止める（`preventDefault`、`stopPropagation`）
- 科目がピン留めされていれば、外す（TOP-005）。されていなければ、リンクの文字の前後の空白、先頭の `»` と空白、続く先頭の `△` を除いたものを名前、リンクの `href` を URL として、ピン留めの最後に加える（TOP-005）
- そのあと、すべてのピンのボタンの状態を映し直し、TOP-004 の一覧を作り直す

受け入れ条件:
- テストで、トップページを見立てたページ（`#schedule-table` の中に `<a href="https://eclass.doshisha.ac.jp/webclass/course.php/101/login?acs_=x">» △〇〇演習-ab</a>`、`.courseTree` の中に同じ科目の `<a href="…/course.php/101/login?acs_=x">〇〇演習-ab</a>`）を読み込むと、2つのリンクの直後にピンのボタンが1つずつ足され、どちらも `aria-pressed="false"`、`title` が「ピン留めする」である。処理をもう一度走らせても、ボタンは増えない
- 同じテストで、時間割表のボタンを押すと、リンクへは移らず、2つのボタンがどちらも `aria-pressed="true"`、`title` が「ピン留めを解除」になり、`deffica:eclass:ui:pinnedCourses` に `[{ "name": "〇〇演習-ab", "url": "https://eclass.doshisha.ac.jp/webclass/course.php/101/login?acs_=x" }]` が書かれる
- 同じテストで、もう一度押すと、2つのボタンが `aria-pressed="false"` に戻り、`deffica:eclass:ui:pinnedCourses` が `[]` になる
- 実際の e-class でトップページの科目のリンクにマウスを合わせると、名前の横にピンのボタンが出て、押すと右の列の「ピン留め科目」に加わる。マウスを外しても、ピン留めした科目のボタンは見えたままである

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-top-page.test.js`）：「TOP-003: each course link gets one unpressed pin button, also when run twice」、「TOP-003: pinning does not follow the link, marks both buttons and stores the name and URL」、「TOP-003: pressing again unpresses both and stores an empty list」
- 実際の e-class：科目のリンクにマウスを合わせるとピンのボタンが出て、押すと「ピン留め科目」に加わった。マウスを外してもピン留めした科目のボタンは見えたままで、ほかの科目のボタンは見えなかった。もう一度押すと外れた

### TOP-004 ピン留め科目の一覧

- 状態: Implemented
- 優先度: 推奨

トップページの右の列に「ピン留め科目」の一覧を置き、ピン留めした科目へのリンクと、ピン留めを外すボタンを並べます。BetterE-class の `pinned-courses.js:82-164` の動きです。

置く場所と時期:

- TOP-003 と同じ時期に置く。ピン留めの追加、取り消し、「×」のたびに、取り除いて作り直す。一覧は1ページに1つだけにする
- ピン留めが1つもなければ、置かない
- 置く場所は、締切課題リスト（DUE-003 の一覧）がページにあれば、その直後。なければ、右の列（`.col-sm-3` の最初の要素）の中で、DUE-003 と同じ場所（e-class の枠 `.side-block-outer` を含む直接の子の手前、なければ先頭）。右の列もなければ置かない

中身:

- 外枠は、締切課題リストと同じ形（題の帯と中身）にする。題は、ピンの線画（14px、アクセントの色）、「ピン留め科目」、件数「N件」（ピン留めの数）の順に並べる
- ピン留めの順に、1つの科目を1行にする。行の先頭は科目のリンクで、文字は保存した名前から先頭の `△` を除き、最初の `-` より前を取って前後の空白を除いたもの（[deadlines.md](deadlines.md) の Q-DUE-2 と同じ切り方）。空になれば、保存した名前のまま。`title` は保存した名前。`href` は、保存した URL が `http:` か `https:` の絶対の URL のときだけ付け、そうでなければ付けない。`target` は `_top`
- 行の末尾に `<button type="button">` の「×」（閉じる印の線画、14px）を置く。`title` は「ピン留めを解除」、`aria-label` は「<保存した名前> のピン留めを解除」。マウスを合わせられる機器では、行にマウスを合わせるか、行の中にフォーカスがあるときだけ見える
- 保存した名前と URL は、`textContent` と属性で入れる。HTML として解釈しない

「×」を押したとき:

- リンクへの移動を止め、その行の科目をピン留めから取り除いて保存する（TOP-005）
- ピンのボタンの状態を映し直し、一覧を作り直す
- 作り直した一覧に「×」が残っていれば、取り除いた行と同じ位置の「×」（なければ最後の「×」）にフォーカスを移す。キーボードで続けて外せるようにするためである

受け入れ条件:
- テストで、`deffica:eclass:ui:pinnedCourses` に `[{ "name": "△〇〇演習-ab(2026-春学期)", "url": "https://eclass.doshisha.ac.jp/webclass/course.php/101/login?acs_=x" }, { "name": "〇〇概論", "url": "javascript:alert(1)" }]` を置いてトップページを見立てたページを読み込むと、右の列に「ピン留め科目」「2件」の一覧が1つ出る。1行目のリンクの文字は「〇〇演習」、`title` は「△〇〇演習-ab(2026-春学期)」、`href` は保存した URL、2行目のリンクの文字は「〇〇概論」で、`href` がない
- 同じテストで、締切課題リストがページにあるときは、一覧はその直後に置かれる
- 同じテストで、1行目の「×」を押すと、一覧が「1件」になり、`deffica:eclass:ui:pinnedCourses` から1つ目が消え、フォーカスが残った行の「×」にある。もう一度押すと、一覧がページから消える
- 同じテストで、`deffica:eclass:ui:pinnedCourses` がないか空の配列のときは、一覧は置かれない
- 実際の e-class で科目を2つピン留めすると、右の列の締切課題リストの下（締切課題リストがなければ右の列のいちばん上）に「ピン留め科目」が出て、科目のリンクを押すとその科目のページが開く

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-top-page.test.js`）：「TOP-004: the pinned list shows short names and a count」、「TOP-004: a stored javascript: URL gets no href」、「TOP-004: × removes the pin and keeps focus in the list」、「TOP-004: without pins no list appears」、「TOP-004: the pinned list sits right after the deadline list」
- 実際の e-class：2科目をピン留めすると、右の列のいちばん上に「ピン留め科目」が出て、2つのリンクは科目の URL の形だった。「×」で1つ外せた。リンクを押すと科目のページが開いた
- 未確認：締切課題リストがあるときの並び順（締切が近い課題がなかった）

### TOP-005 ピン留め科目を保存する

- 状態: Implemented
- 優先度: 推奨

ピン留めした科目を、ブラウザを閉じても残るように保存します。BetterE-class の `pinned-courses.js:3-64`、`:177-199` と `utils/ui-state.js` の動きのうち、古い版から移す処理を除いたものです（BASE-002）。

保存の形:

- キーは `chrome.storage.local` の `deffica:eclass:ui:pinnedCourses`。値は、ピン留めした順の配列で、要素は `{ "name": <名前>, "url": <URL> }`。名前と URL は、ピン留めしたとき（TOP-003）のリンクの文字と `href`
- 科目は、URL の `/course.php/<数字>` の数字（以下、科目の番号）で見分ける。ログインごとに URL に付く印（`?acs_=…` など）が変わっても、同じ科目として扱うためである。科目の番号がない URL は、URL の `?` より前の部分で見分ける

読み出し:

- ページを読み込んだら、キーを読む。値が配列でなければ、ピン留めは空とする。読み出しで例外が出たら、空とし、コンソールにだけ出す
- 同じ科目の要素が2つ以上あれば、最初のものだけを残す。この時点では書き戻さない
- キーがないときも、空の配列を書かない

書き込み:

- ピン留めを加えたとき、外したとき（ピンのボタン、「×」）に、その時点の配列全体を書く。加えるとき、同じ科目がすでにあれば加えない。外すときは、同じ科目の要素をすべて取り除く
- TOP-004 の一覧を置く前に、ページの e-class の科目のリンク（`#schedule-table` と `.courseTree` の中の、`href` に `/course.php/` を含む `<a>`。Deffica の一覧のリンクは含めない）から、科目の番号ごとに最初の `href` を集める。ピン留めの要素のうち、同じ科目のリンクがあり、URL が違うものは、URL をその `href` に書き換え、1つでも書き換えたら配列全体を書く。ログインごとに変わる印の付いた URL を、今のログインの URL にそろえ、一覧のリンクを使えるままにするためである（Q-TOP-2）
- 書き込みで例外が出たら、コンソールにだけ出す。画面の状態はそのまま使い続ける
- 名前は、ピン留めしたあとに書き換えない
- ほかのタブでのピン留めの変化は、開いているページには映さない。次にトップページを読み込んだときに映る

受け入れ条件:
- テストで、`deffica:eclass:ui:pinnedCourses` に `[{ "name": "〇〇演習", "url": "https://eclass.doshisha.ac.jp/webclass/course.php/101/login?acs_=old" }, { "name": "〇〇演習", "url": "https://eclass.doshisha.ac.jp/webclass/course.php/101/login?acs_=old2" }]` を置き、ページの時間割表に `…/course.php/101/login?acs_=new` のリンクがある状態で読み込むと、一覧は1行だけで、`deffica:eclass:ui:pinnedCourses` は `[{ "name": "〇〇演習", "url": "https://eclass.doshisha.ac.jp/webclass/course.php/101/login?acs_=new" }]` に書き換わる
- 同じテストで、ページに 101 の科目のリンクがなければ、`deffica:eclass:ui:pinnedCourses` は書かれない
- 同じテストで、`deffica:eclass:ui:pinnedCourses` がない状態で読み込み、何も押さなければ、`chrome.storage.local.set` は1回も呼ばれない
- 同じテストで、ページの `localStorage` に `betterEclassPinnedCourses` を、`chrome.storage.local` に `betterEclass_ui_pinnedCourses` を置いて読み込むと、ピン留めは空で、一覧は出ず、置いた2つの値は書き換えも消去もされない
- 同じテストで、`deffica:eclass:ui:pinnedCourses` の値が `{ "name": "〇〇演習" }`（配列でない）なら、ピン留めは空で、例外は外に出ない
- 実際の e-class で科目をピン留めし、ブラウザを閉じてから e-class にログインし直してトップページを開くと、ピン留めした科目が一覧に残り、そのリンクを押すと科目のページが開く

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-pinned-courses.test.js`）：「TOP-005: pins follow the course ID when the login token changes」、「TOP-005: a course pinned twice under different tokens is kept once」、「TOP-005: pins are left alone when the page has no matching course link」
- テスト（`tests/eclass-top-page.test.js`）：「TOP-005: a missing key writes nothing」、「TOP-005: legacy values are neither read nor changed」、「TOP-005: a stored non-array reads as empty」
- テスト（`tests/eclass-ui-state.test.js`）：「TOP-005: getState returns the default and writes nothing when the key is missing」、「TOP-005: setState writes under deffica:eclass:ui:」
- 実際の e-class：科目をピン留めしたまま、メンテナーが Chrome を終了して開き直し、ログインし直すよう依頼した。開き直したあとのトップページにピン留めが残り、リンクは時間割表の今のリンクと同じで、押すと科目のページがエラーなく開いた
- 未確認：開き直したあとにログインし直したこと（依頼したが、返事は開き直したことだけだった）

### TOP-006 科目一覧のセクションを折りたたむ

- 状態: Implemented
- 優先度: 推奨

トップページの4つのセクションの見出しを、下の中身を閉じたり開いたりするボタンにし、閉じた状態を覚えます。BetterE-class の `collapsible-sections.js`、`collapsible.css`、`utils/expand-transition.js` の動きのうち、古い版から移す処理を除いたものです（BASE-002）。

セクション（`collapsible-sections.js:91-217`）:

| セクションの名前（保存の名前） | 見出し | 中身 |
|---|---|---|
| `adminNotices`（管理者からのお知らせ） | `#UserTopInfo` の中の `h4.page-header` | `#UserTopInfo` の中の `#NewestInformations` と、その直後の兄弟が `p` ならその `p`。2つを Deffica の `div` で包み、その `div` を中身にする |
| `courseSchedule`（参加している科目） | ページの最初の `h3.page-header`。文字に「参加している科目」を含むときだけ | 見出しのあとの兄弟の要素を、次の `h2` か `h3` の手前（なければ最後）まで集め、Deffica の `div` で包む（学期のフィルターのフォームと時間割表を含む。[../architecture.md](../architecture.md) の Q-ECORE-5 の決定） |
| `otherCourses`（その他の科目） | 文字に「その他の科目」を含む `h4`（ページのどこでも、当たるものすべて） | 見出しのあとの兄弟のうち、`input`、`br`、`div` を3つまで集める。ID が `courses_list_left` の `div` を集めたら、そこでやめる。集めたものを Deffica の `div` で包む |
| `semesterFilter`（表示する学期） | 文字に「表示する学期」を含む `h4`（当たるものすべて） | 見出しの直後の兄弟が `div` なら、その `div`（包まない） |

- 見出しか中身が見つからないセクションは、何もしない
- すでに Deffica が開閉のボタンにした見出しは、もう一度ボタンにしない。お知らせの中身がすでに Deffica の `div` で包まれていれば、包み直さない

動く時期:

- ページの読み込みが終わったら、保存した状態を読み（下の「保存」）、そのあと約 500 ミリ秒後に、上の表の順でセクションを作る

見出しを開閉のボタンにする（`collapsible-sections.js:28-89`）:

- 見出しの中身（子の要素と文字）をすべて `span` に移し、その `span` と、先頭の右向きの山形の線画（14px）を持つ `<button type="button">` を見出しの中に置く。見出しの文字と見た目の大きさは変えない。見た目は、コースページのタイムラインの見出し（[course-page.md](course-page.md) の PAGE-004）と同じ部品にする
- 中身の要素に ID がなければ、Deffica の ID（例：`dfe-section-courseSchedule`）を付ける。ボタンの `aria-controls` は中身の ID、`aria-expanded` は開いていれば `true`、閉じていれば `false`。閉じているときは、見出しに閉じた印のクラスを付ける（山形を右向き、開いているときは下向きにする）
- 保存した状態でそのセクションが閉じている（値が `true`）なら、最初から閉じた状態にする。閉じた中身は、高さ 0、透明、余白と内側の余白なし

押したとき:

- 閉じていれば開く。中身の高さ（`scrollHeight`）まで、0.3 秒で高さを広げ、広げ終わったら（終わりの知らせが来ないときは 0.4 秒で）高さの上限を外す。あとで中身が増えても切れないようにするためである。中身がほかの理由で見えず高さが 0 なら、アニメーションせずに上限を外す
- 開いていれば閉じる。今の高さから 0 まで、0.3 秒で縮める
- 開閉のたびに、そのセクションの名前に、閉じていれば `true`、開いていれば `false` を入れて、状態全体を保存する
- `aria-expanded` と見出しの印を、開閉に合わせて変える

保存（`collapsible-sections.js:3-24`）:

- キーは `chrome.storage.local` の `deffica:eclass:ui:collapsedSections`。値は、セクションの名前から、閉じているか（真偽値）への対応のオブジェクト（例：`{ "adminNotices": true, "otherCourses": false }`）
- 読み出した値がオブジェクトでない（配列、`null` など）ときは、空のオブジェクトとする。例外が出たら、空とし、コンソールにだけ出す。キーがないときも、空のオブジェクトを書かない
- 書き込みで例外が出たら、コンソールにだけ出す

受け入れ条件:
- テストで、トップページを見立てたページ（`#UserTopInfo` に `h4.page-header` と `#NewestInformations` と `p`、「参加している科目」の `h3.page-header` のあとに `form` と `#schedule-table` と次の `h3`、「その他の科目」の `h4` のあとに `input`、`br`、`div#courses_list_left`、「表示する学期」の `h4` のあとに `div`）を読み込むと、4つの見出しに、`aria-expanded="true"` の開閉のボタンが1つずつ置かれる。「参加している科目」の中身には `form` と `#schedule-table` が入り、次の `h3` は入らない。処理をもう一度走らせても、ボタンは増えない
- 同じテストで、「参加している科目」のボタンを押すと、中身の高さが 0 になり、`aria-expanded` が `false` になり、`deffica:eclass:ui:collapsedSections` に `{ "courseSchedule": true }` が書かれる。もう一度押すと開き、`{ "courseSchedule": false }` が書かれる
- 同じテストで、`deffica:eclass:ui:collapsedSections` に `{ "otherCourses": true }` を置いて読み込むと、「その他の科目」だけが最初から閉じている
- 同じテストで、ページの `localStorage` に `betterEclassCollapsedSections` として `{"adminNotices":true}` を置いて読み込むと、どのセクションも開いていて、置いた値は書き換えも消去もされない。何も押さなければ、`chrome.storage.local.set` は呼ばれない
- 同じテストで、見出しに「参加している科目」を含まない `h3.page-header` だけのページでは、`courseSchedule` のボタンは置かれない
- 実際の e-class でトップページの「その他の科目」の見出しを押すと閉じ、トップページを開き直しても閉じたままである。見出しに Tab キーで移り、Enter キーを押すと開く

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- テスト（`tests/eclass-top-page.test.js`）：「TOP-006: four headings get one open toggle each, also when run twice」、「TOP-006: courseSchedule wraps the form and the table but not the next heading」、「TOP-006: closing and reopening store true and false in turn」、「TOP-006: a stored state starts only that section collapsed」、「TOP-006: page localStorage is ignored and left as it is, and nothing is written」、「TOP-006: a page without 参加している科目 gets no button there」
- 実際の e-class：4つの見出しがそれぞれ閉じて開いた。「その他の科目」を閉じてトップページを開き直すと、閉じたまま始まった。見出しにフォーカスを置いて Enter キーを押すと開閉でき、Tab キーでフォーカスが次へ移った（キーはブラウザの自動操作で送り、フォーカスはスクリプトで置いた）
- 未確認：Tab キーで見出しに移ること

## 確かめていないこと

| 内容 | 関係する要件 |
|---|---|
| 時間割表の行の `data-class_order` の値が、その行の時限の見出しと一致するか | TOP-002 |
| 科目のリンクの URL に付く `acs_` が、ログインごとの印か。同じログインの中でも、ページによって違う値が付いた | TOP-005 |
| ピン留めした科目が、学期が変わってトップページに出なくなったとき、保存した URL のリンクで科目のページを開けるか | TOP-004、TOP-005 |
| 4つのセクションの見出しの文字（「参加している科目」「その他の科目」「表示する学期」）と、見出しのあとの要素の並びが今も同じか | TOP-006 |

2026-12-11 に、実際の e-class（BetterE-class v1.8.4 が有効）で次を確かめました。上の表からは、確かめた分を外しています。

- 時間割表の行のセルは、どれも `td` だった（7行、各7セル）。行の `data-class_order` は 1〜7 だった（時限の見出しとは突き合わせていない）
- 科目のリンクは `/webclass/course.php/<ID>/login?acs_=…` の形だった。ID には、数字だけのもの（科目の番号）と、`cl<数字>` の形のもの（1件。科目の番号を持たない）があった
- 最初のトップページでは、科目のリンクの `acs_` の値は互いに同じで、ページの URL の `acs_` の値とは違った
- ログイン中は、`?` より後ろを除いた URL でコースページが開いた（科目の番号のある科目と、`cl` の形の科目の各1件）。番号のある科目では、`…/course.php/<番号>/` でも開いた

## 未決事項

メンテナーが段階 1 の受け入れのときに決めます。2026-12-11 に、どれも勧める答えのとおりに決まり、要件はその答えで書いています。設定のないピン留めと折りたたみは [../architecture.md](../architecture.md) の Q-ECORE-1、保存先は Q-ECORE-4、「参加している科目」の範囲は Q-ECORE-5 が扱います。

### Q-TOP-1 Deffica の部品に e-class のクラスを付けるか

BetterE-class は、自分で足す部品を e-class の部品と同じ見た目にするため、e-class のクラスを一緒に付けています。締切課題リストとピン留め科目の一覧の外枠の `side-block-outer`、`side-block`、`side-block-title`、`side-block-content`（`deadline-list.js:149-158`、`pinned-courses.js:92-100`）、コースの目次の題の `page-header`（`course-toc-sidebar.js:78`）、受信箱の「すべて既読にする」の `btn btn-default btn-sm`（`message-tools.js:53`）、コースページの「E-class Top」の `btn btn-default`（`eclass-top-button.js:53`）です。これにより、e-class の CSS が枠や題の帯やボタンの見た目を当て、e-class の見た目が変わっても一緒に変わります。

一方、BASE-003 は、Deffica が名付けるクラス名、ID、`data-` 属性、CSS 変数が `dfe-` で始まることを求めます（[../../../architecture.md](../../../architecture.md) の BASE-003）。e-class 自身のクラスを Deffica の部品に一緒に付けてよいかは、BASE-003 がこの項に任せています。BetterE-class の文書は、この点を書いていません。

- 選択肢 A：コードのとおり、e-class のクラスを `dfe-` のクラスと一緒に付ける。e-class の CSS が当たることを利用する。BASE-003 の受け入れ条件は、Deffica が名付けた名前だけに接頭辞を求め、この項で付けてよいと決めた e-class のクラスを許すので、BASE-003 を変える必要はない。BetterE-class の CSS も e-class のクラスに当たる指定を持つが、BetterE-class が有効な間は Deffica の e-class の部品は出ないので（COEX-003）、当たり合うことはない
- 選択肢 B：`dfe-` のクラスだけを付け、枠、題の帯、ボタンの見た目を Deffica の CSS で作り直す。e-class の見た目が変わると、Deffica の部品だけが古い見た目に残る。見た目が BetterE-class と少し変わるおそれがある

勧める答え：選択肢 A。移植では見た目を変えず、e-class の画面になじむ部品のままにする。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。付けてよい e-class のクラスは、BASE-003 の受け入れ条件の一覧のとおりである。

### Q-TOP-2 ピン留め科目の URL に、ログインごとの印を保存する

BetterE-class の文書は、ピン留めの保存を「ブラウザを閉じても保持される」とだけ書いています（`docs/BetterE-class.md:148`）。コードは、科目のリンクの `href` をそのまま保存し（`pinned-courses.js:55`、`:215`）、その URL にはログインごとに変わる印（`…/course.php/<番号>/login?acs_=…`）が入ります（`pinned-courses.js:11-12` のコメント）。トップページを開くたびに、ページのリンクの今の URL に書き換えます（`pinned-courses.js:182-199`）。印がセッションを表すものなら、使い終わったセッションの印がブラウザの中に残ります。外へは送りません（G-1）。

- 選択肢 A：コードのとおり、`href` をそのまま保存し、トップページを開くたびに今の URL に書き換える
- 選択肢 B：URL の `?` より後ろを除いて保存する。印のない URL で科目のページを開けるなら、保存する情報が減る。開けないなら、トップページに出ない科目のリンクが使えなくなる
- 選択肢 C：科目の番号だけを保存し、リンクはそのときのページの科目のリンクから作る。ページに出ない科目は、リンクにできない

勧める答え：選択肢 A。保存はブラウザの中だけで、印は次にトップページを開いたときに今のものに書き換わる。段階 3 で、印のない URL で科目のページを開けるかを確かめ（「確かめていないこと」）、開けるなら B に変えることを検討する。

決定（2026-12-11、メンテナー）：勧める答えのとおり、選択肢 A。段階 3 で、印のない URL で科目のページを開けるかを確かめ、開けるなら選択肢 B に変えることを検討する。

確かめた結果（2026-12-11）：ログイン中は、印のない URL で開けた（上の「確かめていないこと」の下の記録）。ログインし直したあとと、トップページに出なくなった科目では確かめていない。移植では選択肢 A のまま変えない。B は改善の案として [#13](https://github.com/kmch4n/Deffica/issues/13) に残した（2026-12-11、メンテナー）。
