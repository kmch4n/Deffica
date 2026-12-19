# 設定画面と機能のオン・オフ

- 状態: Accepted
- 要件 ID の接頭辞: `SET`
- 最終更新: 2026-12-19

## この機能が解決すること

DUET には、まだ確かめていない動きが残っています。そこで Deffica が誤作動したとき、今の利用者には、拡張機能をまるごと外すか、`chrome://extensions` でオフにするしか手がありません。

Deffica は、ツールバーのアイコンから開く設定画面で、機能ごとにオン・オフを切り替えられるようにします。誤作動した機能だけを切り、残りの機能は使い続けられるようにすることが目的です。新しい機能を足すためのものではありません。

## 利用者から見た動き

- ツールバーの拡張機能のアイコンを押すと、Deffica の設定画面が開く。DUET のスイッチは「DUET」の見出しの下にある（SET-001）
- DUET のスイッチは3つあり、最初はすべてオンになっている
- スイッチを切り替えると、その場で保存される。DUET の画面を再読み込みする必要はなく、拡張機能が DUET に何かを送ることもない
- 遮断ルールは切り替えた直後から、それ以外の設定は DUET の画面を次に移ったときから効く（SET-006）
- 「タブとセッションの保護」をオフにすると、「戻る」のスイッチは押せなくなる（SET-003）

## スイッチの単位

スイッチは、利用者から見た機能のまとまりで3つにします。

| スイッチ | 設定のキー | 対象の要件 |
|---|---|---|
| タブとセッションの保護 | `protection` | CORE-001〜006、TAB-001〜005、GUARD-001〜004 |
| ブラウザの「戻る」 | `back` | BACK-001〜004 |
| 外部リンクを新しいタブで開く | `links` | LINK-001／002 |

「複数タブでの利用」と「セッションの保護と復帰」は、[product.md](../product.md) では別の機能ですが、1つのスイッチにまとめます。どちらも最新の画面の記録と送信の一本化（CORE-001〜004）の上にあり、片方だけを切ると、拡張機能がない場合よりも壊れやすい組み合わせが生まれるためです。たとえば、遮断ルールだけを残して古いタブの送信を素通しにすると、古いタブの送信でセッションが壊れたあとに、着地ページの係が入り直しを始めます。

「戻る」は、前の画面を開くために送信係を使うので、「タブとセッションの保護」がオンのときだけ使えます。外部リンクは DUET に何も送らないので、ほかのスイッチと関係なく切り替えられます。

## 要件

### SET-001 設定画面の「DUET」のまとまり

- 状態: Implemented
- 優先度: 必須

Deffica の設定画面の「DUET」の見出しの下に並べる、カテゴリ、スイッチ、文言を決めます。設定画面の枠組み（画面を1つにすること、サービスごとの見出し、左の列のアイコンと「Deffica」とバージョン、検索、キーボード操作、スイッチの形、保存に失敗したときの知らせ方、「使い方」と「不具合の報告」のリンク、最後に開いたカテゴリの記憶）は、UI-001〜UI-005 が決めます（[../../../architecture.md](../../../architecture.md)）。この要件は、DUET が UI-001 の枠組みに渡す中身だけを決めます。

- 左の列の見出しは「DUET」（UI-001）。その下に、次の2つのカテゴリをこの順に置く

| カテゴリの識別子（`data-category`） | カテゴリの名前 | 右の列の1行の説明 | 並べるスイッチ |
|---|---|---|---|
| `protection` | 保護と操作 | DUET のログアウトを防ぐ仕組みと、ブラウザの「戻る」 | `protection`、`back` |
| `links` | リンク | DUET の外のページへのリンクの開き方 | `links` |

- カテゴリの識別子は、UI-001 の `data-category` と、UI-005 が `deffica:base:popupCategory` に覚える値に、そのまま使う。e-class のカテゴリの識別子と重ねない（UI-001）。BetterE-class v1.8.4 の設定画面の識別子（`video`、`files`、`top`、`course`、`appearance`、`developer`）とは重ならない
- スイッチの識別子は、SET-002 の設定の項目名と同じにする

スイッチの文言は次の表のとおりにします。

| スイッチ | 名前 | 説明 |
|---|---|---|
| `protection` | タブとセッションの保護 | 複数のタブ、再読み込み、休止したタブへの切り替えで DUET がログアウトしないようにします |
| `back` | ブラウザの「戻る」 | 「戻る」で、そのタブで1つ前に見ていた画面を開き直します |
| `links` | 外部リンクを新しいタブで開く | 参照URLやマニュアルの PDF を、別ウィンドウではなく新しいタブで開きます |

- すべてのスイッチに、補足として「DUET の画面を次に移ったときから効きます」と書く（UI-003）
- `protection` には、注意として「オフにすると DUET 本来の動きに戻り、2つ目のタブや再読み込みでログアウトすることがあります」と書く
- `back` を押せないときの添え書きは SET-003 が決める
- 二重動作で DUET の機能を止めている間に「DUET」の下のカテゴリに出す文は、COEX-002 が決める
- 設定画面は DUET の画面に差し込むものではないので、NOTICE-002 の対象にしない

受け入れ条件:
- 設定画面を開くと、左の列の「DUET」の見出しの下に「保護と操作」「リンク」がこの順に並び、この2つはほかの見出しの下にない
- テストで、設定画面の HTML の「DUET」の下のカテゴリの `data-category` が `protection` と `links` で、`protection` のカテゴリには `protection` と `back` のスイッチだけが、`links` のカテゴリには `links` のスイッチだけがある
- テストで、DUET の3つのスイッチの名前、説明、補足、`protection` の注意、2つのカテゴリの名前と1行の説明が、上の表と箇条書きの文言と1文字も違わない
- 設定画面で「リンク」を選んで閉じ、開き直すと「リンク」が選ばれていて、設定画面の `localStorage` の `deffica:base:popupCategory` の値が `links` である

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/popup.test.js`）：「UI-001: one popup page, and every category is under one service heading」（条件1）、「SET-001: the DUET categories hold their switches」（条件2）、「SET-001: DUET texts are exact」（条件3）、「UI-005: the stored category is restored and each choice is stored」（条件4）。`tests/manifest.test.js`「SET-001: the popup has one role=switch checkbox per DUET setting, each inside its label」
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：「DUET」の見出しの下に「保護と操作」「リンク」が順に並び、1行の説明、スイッチの名前、説明、補足、`protection` の注意は仕様のとおりだった。「リンク」を選んで開き直すと「リンク」が選ばれ、`deffica:base:popupCategory` は `links` だった

### SET-002 設定の保存

- 状態: Implemented
- 優先度: 必須

DUET の設定は、`chrome.storage.local` のキー `deffica:duet:settings` に保存します。キーの付け方と、設定をサービスごとに1つのキーにまとめることは、BASE-002 が決めます。この要件は、キーの中身を決めます。

- 値は `{ protection, back, links }` の形の1つのオブジェクトで、値はすべて真偽値
- 既定値はすべて `true`。キーがない、値が真偽値でない、読み出しに失敗した、のどれでも、その項目は既定値として扱う。拡張機能を入れ直したあとも、更新したあとも、利用者が切り替えるまでは今までどおりすべてが動く
- 知らない項目は読み捨てる。設定画面が書くときは、3つの項目だけを持つオブジェクトを書く
- 設定画面は、DUET のスイッチを切り替えたとき、`deffica:duet:settings` だけを書く。ほかのサービスのキーは書かない（BASE-002、UI-001）
- このキーには設定のほかに何も入れない。CORE-008 の「セッションのトークンをディスクに書かない」はそのまま守る
- 既定値と、保存した値の読み取り（不正な値を既定値に直す処理）は、DUET の部品の共通の処理に1つだけ置き、Service Worker、DUET のコンテンツスクリプト、設定画面で同じものを使う
- 保存した値を書き換えるのは、利用者がスイッチを切り替えたときだけにする。`protection` がオフの間の `back`（SET-003）も、二重動作で止めている間の値（BASE-006）も、Deffica は書き換えない
- 元の拡張機能の保存データは読まない（BASE-002）

受け入れ条件:
- 設定の読み取りのテストで、キーがない値、`null`、真偽値でない値（`"false"`、`0`）、知らないキーを含む値、読み出しの失敗をそれぞれ読み取ると、結果は `protection`、`back`、`links` の3項目だけを持ち、どれも真偽値で、欠けた項目と不正な項目は `true` になる
- 設定画面で DUET のスイッチを切り替えて閉じ、開き直すと、切り替えた状態のままになっている。`chrome.storage.local` の `deffica:duet:settings` は3項目だけを持つ

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- 条件1のテスト：`tests/core.test.js`「SET-002: settings are read as three booleans, defaulting to on」「SET-002: readSettings falls back to the defaults when storage fails」
- 設定画面のテスト（`tests/popup.test.js`）：「SET-002: invalid stored DUET values show the defaults」「SET-002: the popup writes only the three DUET items」「SET-002: two quick DUET toggles are both saved」
- 条件2の手動確認（使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた））：`links` をオフにして設定画面を開き直すと、オフのままだった。`deffica:duet:settings` は `protection`、`back`、`links` の3項目だけを持っていた
- DUET のコンテンツスクリプトが共通の読み取りを使うことのテスト（`tests/duet-content.test.js`）：「SET-002: the content scripts read the switches through DefficaDuetCore.readSettings」

### SET-003 「タブとセッションの保護」をオフにする

- 状態: Implemented
- 優先度: 必須

`protection` がオフのとき、拡張機能は DUET の画面に何もしない。拡張機能を外した場合と同じ動きにする（P-5）。

- 遮断ルール（ルールセット `duet_guard`）を無効にする。`chrome.declarativeNetRequest.updateEnabledRulesets` を使う（権限は今の `declarativeNetRequest` のままでよい）
- オフのときに読み込まれた DUET の画面では、画面の見張りは送信係に何も知らせず、早期フックを止める（`hook:disable`）。DUET の送信はそのまま DUET に届く
- 早期フックが止まったら、早期フックが受け取らずにおいた DUET 自身の `popstate` の処理を、改めて登録する。DUET 本来の「戻る」の警告に戻すためで、そうしないと「戻る」がブラウザの履歴の GET になり、セッションが壊れる
- ログアウトの XHR だけは、今までどおり送信係に知らせる（CORE-006）。DUET には何も送らず、あとで保護をオンに戻したときに、ログアウトしたタブを勝手に入り直させないためである
- `back` は、保存した値にかかわらずオフとして扱う。設定画面では `back` のスイッチを押せない状態（`aria-disabled`、見た目も薄くする）にし、「タブとセッションの保護がオフの間は使えません」と添える。保存した `back` の値は書き換えず、`protection` をオンに戻すと元の状態に戻る
- `links` には影響しない
- 着地ページの係は、設定にかかわらず今までどおり動く。着地ページに来るのは、遮断ルールが有効だったときに付け替えられたタブだけで、何もしなければ DUET の画面が出ないまま止まるためである
- 画面の見張りは、設定を読み終えるまで送信の判断を待つ。読み終える前に DUET の送信が起きても、オフならそのまま DUET に送る

注記：元の拡張機能と同時に有効になり、COEX-002（[../../../architecture.md](../../../architecture.md)）で DUET の機能を止めている間は、COEX-002 がこの要件より優先する。着地ページの係と早期フックは COEX-002 のとおりに動く（着地ページの係は画面を開き直さず、ログアウトの XHR も送信係に知らせない）。止めるのをやめたあとの扱いは COEX-004 が決める。

受け入れ条件:
- `protection` をオフにして DUET のサイドメニューで画面を移り、URL と表示中の画面が違う状態で再読み込みすると、着地ページを通らずに DUET のエラー画面になる（拡張機能がない場合と同じ。URL と表示中の画面が同じ状態の再読み込みは、DUET がそのまま受け付けることがある。[platform.md](../platform.md) の E-046、E-048）
- 同じ状態で「戻る」を押すと、DUET の「戻る」の警告が出る
- 同じ状態で、拡張機能が `chrome.storage.session` の最新の画面を書き換えない

### SET-004 「戻る」をオフにする

- 状態: Implemented
- 優先度: 必須

`back` がオフのとき（`protection` がオフの場合を含む）、BACK-001〜004 をすべて行わない。

- 早期フックは、DUET 自身の `popstate` の処理を登録し直し、自分の `popstate` の処理と Alt+← の横取りをやめる。DUET 本来の「戻る」の警告に戻る
- 画面の見張りは、「戻る」のための送信をしない
- タブごとの履歴（CORE-002）は、今までどおり記録してよい。`back` をオンに戻したとき、オフの間に移った画面も履歴に入っているようにするため

受け入れ条件:
- `back` をオフにして画面を移ったあと、「戻る」を押すと DUET の警告が出て、画面は移らない
- 同じ状態で Alt+← を押しても、画面は移らない（DUET 自身が Alt+← のキーを止めるため、警告も出ない。E-037）

### SET-005 「外部リンクを新しいタブで開く」をオフにする

- 状態: Implemented
- 優先度: 必須

`links` がオフのとき、LINK-001 の書き換えをしない。リンクは DUET 本来の動き（別ウィンドウ）になる。

受け入れ条件:
- `links` をオフにしてメッセージ詳細を開き直すと、「参照URL」の `href` が `?newwindow=true#` のままで、押すと別ウィンドウで開く
- `tests/links.test.js` で、`links` がオフならリンクに手を加えないことを確かめる

### SET-006 切り替えが効き始める時点

- 状態: Implemented
- 優先度: 必須

- 遮断ルール（ルールセット `duet_guard`）のオン・オフは、`protection` を切り替えた直後から効く（SET-007）。ただし、二重動作で DUET の機能を止めている間は、`protection` をオンにしても `duet_guard` は無効のままで、止めるのをやめたときから効く（BASE-006、COEX-002）
- それ以外は、画面ごとに、その画面が読み込まれた時点の設定で決める。読み込んだあとに設定が変わっても、その画面の動きは変えない。早期フックの差し替えを途中で付けたり外したりすると、その画面が最新かどうかを送信係が判断できなくなるためである
- 設定を切り替えても、拡張機能は DUET のタブを再読み込みせず、DUET のタブにメッセージも送らない（UI-003）。再読み込みは GET なので、`protection` がオフならセッションが壊れる
- `protection` がオフの間に読み込まれた画面は、オンに戻しても、次に画面を移るまで保護されない。設定画面の補足（SET-001）で伝える
- 元の拡張機能と同時に有効になり、COEX-002 で DUET の機能を止めている間は、COEX-002 がこの要件より優先する。止めている間に読み込まれた画面の扱いは COEX-002 が、止めるのをやめたあとに効き始める時点は COEX-004 が決める

受け入れ条件:
- 次の条件は、元の拡張機能が有効になっていない状態（`deffica:base:coex` の `betterDuet` が `"absent"`）で確かめる。止めている間の扱いは、COEX-002 と SET-007 の受け入れ条件で確かめる
- DUET のタブを開いたまま `protection` をオフにすると、DUET のタブで何もしないうちに、Service Worker の DevTools で `chrome.declarativeNetRequest.getEnabledRulesets()` の結果から `duet_guard` が消える。オンに戻すと、同じように `duet_guard` が戻る
- DUET のタブを開いたまま `links` をオフにしても、そのタブのリンクは書き換わったまま。サイドメニューで画面を移ると、書き換わらなくなる
- 設定を切り替えたときに、DUET へのリクエストが1つも起きない（DevTools のネットワークで確かめる）。DUET のタブは再読み込みされない

### SET-007 Service Worker の起動時に遮断ルールを合わせる

- 状態: Implemented
- 優先度: 必須

`updateEnabledRulesets` で変えた状態は、拡張機能の更新で `manifest.json` の初期値（有効）に戻ることがある。Service Worker は、起動したとき（`chrome.runtime.onInstalled`、`chrome.runtime.onStartup`）と、`deffica:duet:settings` が変わったとき（`chrome.storage.onChanged`）に、ルールセット `duet_guard` の有効・無効を `protection` に合わせる。「起動したとき」には、Chrome が止めた Service Worker を、どのイベントであれ起こし直したときも含む。起動のたびに、起動の理由を問わず合わせ直す。同じ状態への呼び出しが重なることがある。

- 合わせ方は BASE-006 の表に従う。`duet_guard` を有効にするのは、`protection` がオンで、かつ二重動作で DUET の機能を止めていない（`deffica:base:coex` の `betterDuet` が `"absent"`）ときだけにする
- 二重動作の扱い（COEX-002）は、`protection` との同期より優先する。止めている間は、`protection` がオンでも、設定が変わっても、起動しても、`duet_guard` を有効に戻さない。起動したときは、二重動作の検知の結果と設定の両方を読んでから合わせる（BASE-006）
- 起動を終えた Service Worker で `deffica:eclass:settings` だけが変わったときは、何もしない（BASE-006）
- 合わせる処理は1つずつ順に行い、毎回その時点の設定と検知の結果を読み直す（BASE-006）
- 二重動作の検知の結果が変わったときの合わせ方は、BASE-006 と COEX-004 が決める
- 保存した `protection` の値は書き換えない

受け入れ条件:
- 元の拡張機能がない状態で、`protection` をオフにしたまま拡張機能を再読み込みしても、`duet_guard` が無効のままになる（`chrome.declarativeNetRequest.getEnabledRulesets` で確かめる）
- Service Worker のテストで、`betterDuet` が `"absent"` のとき、起動時の処理（`onInstalled`、`onStartup`）と `deffica:duet:settings` の変更で、`protection` がオンなら `duet_guard` を有効にする呼び出しが、オフなら無効にする呼び出しが起きる
- 同じテストで、`betterDuet` が `"enabled"` か `"unknown"` のときは、`protection` がオンでも、起動時の処理でも、`deffica:duet:settings` の変更でも、`duet_guard` を有効にする呼び出しが起きない。`deffica:duet:settings` の値は変わらない
- 同じテストで、起動を終えた Service Worker に `deffica:eclass:settings` だけが変わる変更を渡すと、`updateEnabledRulesets` は呼ばれない。止まっていた Service Worker がこの変更で起こされたときの起動時の合わせ方は、この条件の対象にしない

確認方法: `node --test tests/*.test.js`（`tests/rulesets.test.js`、`tests/service-worker.test.js`）と、次の手動確認。2026-12-11 に、メンテナーの依頼でエージェントが、使い捨てのプロファイルの Chrome 158（158.0.8127.109）に拡張機能を読み込んで確認した。元の拡張機能を無効にして、Deffica の Service Worker で `chrome.storage.local.set` により `protection` を `false` にすると `duet_guard` が消え、拡張機能を再読み込みしても消えたままで、保存した値も `false` のままだった。キーを `remove` すると `duet_guard` が戻った。ただし、Service Worker の DevTools を開くと Service Worker が起動し、起動のたびに合わせ直すため、この確認で分かるのは起動したあとの状態である。拡張機能を無効にして有効に戻す手順の結果は、記録していない。Chrome 自身が状態を保つかどうかは、確かめていない

## ほかの仕様への変更

実装と同じ変更で、次を直した。

- [architecture.md](../architecture.md)
  - 部品の表に「設定画面」（ポップアップ、スイッチの表示と保存）を足す
  - CORE-008 に「設定は `chrome.storage.local` に置く。設定には DUET の画面の内容もトークンも含まない」を足す
- [product.md](../product.md)：含める機能の表に、この文書の行を足す
- [docs/plan/implementation-plan.md](https://github.com/kmch4n/BetterDuet/blob/main/docs/plan/implementation-plan.md)：§7.1 の MAIN と ISOLATED のやり取りの表に、`back` をオフにする知らせを足す

## 今回は対象にしないこと

- **DUET の機能全体を止める1つのスイッチ**：3つをすべてオフにすれば、DUET については拡張機能を外した場合と同じになる。Chrome の拡張機能の管理画面でもオフにできる
- **設定の同期**（`chrome.storage.sync`）：パソコンごとに誤作動の状況が違いうるため、端末ごとに持つ
- **オフになっている機能があることを、DUET の画面やアイコンのバッジで知らせること**
- **開発者向けの設定（デバッグ表示など）**

## 未決事項

### Q-SET-1 設定画面を Deffica の統一設定画面に合わせる

SET-001、SET-002、SET-006、SET-007 は、BetterDuet 単体のポップアップを前提に書いたため、状態を `Draft` にしていました。Deffica の統一設定画面（`UI`）の要件が決まるまで、確定できませんでした（下の決定のとおり書き直し、2026-12-11 に `Accepted` にしました）。

- SET-001（設定画面）：ポップアップの構成は、統一設定画面の構成に置き換わる。ここに書いた画面の構成（左の列の「Deffica」の表示を含む）は、`UI` の要件に合わせて書き直す
- SET-002（設定の保存）：保存のキーは `deffica:duet:settings` に決まっている（Q-CORE-2、BASE-002）。保存の構造は `UI` の要件と合わせる
- SET-006（切り替えが効き始める時点）、SET-007（Service Worker の起動時に遮断ルールを合わせる）：サービスごとのルールセットの分け方（Q-BASE-4、Q-CORE-6）と、二重動作のときのルールセットの扱い（Q-COEX-3）に合わせて見直す

SET-003〜SET-005（機能ごとにオフにしたときの挙動）は、画面の構成によらないため、`Accepted` のままにします。

決める人と時期：メンテナーが、段階 1 で `UI` の要件を書くときに決めます。

決定（2026-12-11、メンテナー。2026-12-10 の SET-001〜SET-007 の書き直しの案を承認。Q-UI-1 の選択肢 A に合わせる）：4つの要件を、Deffica の設定画面と土台の要件に合わせて書き直した。SET-001 は「DUET」の見出しの下に並べるカテゴリ（識別子 `protection`、`links`）、スイッチ、文言だけを決め、画面の枠組みは UI-001〜UI-005 に任せる。SET-002 は `deffica:duet:settings` の中身を決め、キーの規則は BASE-002 に任せる。SET-006 は DUET の効き始めの時点を残し、DUET のタブを再読み込みしない規則は UI-003 を引く。遮断ルールは切り替えた直後から効くが、二重動作で止めている間は除く。SET-007 は起動時と設定の変更時の同期を残し、二重動作の扱い（COEX-002）を優先する（BASE-006）。意味が変わったので、4つとも `Draft` のままにする。SET-006 と SET-007 が従う BASE-006 と COEX-004 も、メンテナーの確認を待っている。

補足（2026-12-11）：この決定で書き直した SET-001、SET-002、SET-006、SET-007 と、あわせて書いた BASE-006、COEX-004（[../../../architecture.md](../../../architecture.md)）は、2026-12-11 に `Accepted` にした。

## BetterDuet での確認の記録

この節は、BetterDuet 単体で行った確認の記録です。Deffica で確かめたものではありません。

2026-10-19 に、Chrome 155 に `extension/` を読み込み、実際の DUET で確認しました。設定画面は、ツールバーのアイコンを本物のマウスで押して開き、スイッチも本物のクリックで切り替えました。`node --test tests/*.test.js` もすべて通っています。

| 要件 | 確認方法 |
|---|---|
| SET-001 | 実機：アイコンから設定画面が開き、バージョンが `v0.3.0`（`manifest.json` と同じ）、カテゴリの件数（`2/2` など）がスイッチに合わせて変わった。テスト：`tests/manifest.test.js`（`action.default_popup`、参照するファイル、`role="switch"` と `<label>`）。Tab キーと Space での操作、スクリーンリーダーでの読み上げは実機で試していない |
| SET-002 | 実機：切り替えて閉じ、開き直すと、切り替えた状態のままだった。テスト：`tests/core.test.js`（不正な値、欠けた項目、読み出しの失敗） |
| SET-003 | 実機：オフにしたあとサイドメニューで「お知らせ」に移ると、タブの記録（`sessionStorage`）が更新されなかった。その画面で「戻る」を押すと DUET の警告が出て、再読み込みすると着地ページを通らずに DUET の認証エラーになった。設定画面では「戻る」のスイッチが薄くなり、押しても変わらず、保護をオンに戻すと元のオンに戻った。テスト：`tests/early-hook.test.js`、`tests/core.test.js` |
| SET-004 | 実機：「戻る」だけをオフにして画面を移り、ツールバーの「戻る」を押すと DUET の警告が出て、画面はそのままだった。Alt+← では何も起きなかった。オンに戻して画面を移ると、「戻る」で前の画面が開いた（オフの間に移った画面も履歴に入っていた）。テスト：`tests/early-hook.test.js` |
| SET-005 | 実機：オフにしてマニュアルを開くと、11件のリンクがどれも `?newwindow=true#` のままだった。テスト：`tests/links.test.js` |
| SET-006 | 実機：マニュアルを開いたまま外部リンクをオンに戻しても、その画面のリンクは書き換わらず、画面を移ってから「戻る」でマニュアルを開くと11件が書き換わった。切り替えで DUET のタブは再読み込みされなかった。ネットワークの記録は取っていないが、設定画面のコードは `chrome.storage.local` に書くだけで、DUET には触れない |
| SET-007 | 実機：保護をオンに戻したあと、SSO ポータルから入り直して再読み込みすると、着地ページを通って画面が開き直された（遮断ルールが戻った）。テスト：`tests/background.test.js`、`tests/manifest.test.js`。オフのまま拡張機能を再読み込みする確認は、実機では行っていない |

## 確認の記録

2026-12-13 に、メンテナーの承認を得て、エージェントが Univ のプロフィールの Chrome 158（158.0.8127.109）に段階 4 の拡張機能（コミット 2468645）を読み込み、`deffica:base:coex` の `betterDuet` が `"absent"` の状態で、実際の DUET で確かめました。`node --test tests/*.test.js` もすべて通っています。「未確認」と書いた条件は、実機では確かめていません。

| 要件 | 確認方法 |
|---|---|
| SET-003 | 実機：`protection` をオフにして画面を移ったあと、「戻る」を押すと DUET の警告が出た。記録の番号と画面 ID は変わらなかった。2026-12-18、コミット 2468645：`protection` をオフにしてホームから「お知らせ」に移り、再読み込みすると、着地ページを通らず DUET の「認証エラー」の画面になった（E-048）。同じ日に、URL と表示中の画面が同じ状態で再読み込みした1回は、エラーにならなかった（E-046）。再読み込みボタンは、メンテナーの指示でエージェントが押した。条件1の「URL と表示中の画面が違う状態で」は、この結果をふまえて 2026-12-19 にメンテナーの承認を得て足した。テスト：`tests/early-hook.test.js`、`tests/popup.test.js` |
| SET-004 | 実機：`back` をオフにして画面を移ったあと、「戻る」では DUET の警告が出て画面は移らず、Alt+← では警告も出ず画面は移らなかった。テスト：`tests/early-hook.test.js` |
| SET-005 | 実機：`links` をオフにして既読のメッセージの詳細を開き直すと、「参照URL」の `href` は `?newwindow=true#` のままで、押すと別ウィンドウで開いた。テスト：`tests/links.test.js` |
| SET-006 | 実機：`protection` の切り替えで `duet_guard` が消えて戻った。`links` をオフにしても開いたままの画面は書き換わったままで、移り直すと書き換わらなくなった。`protection` をオフに切り替えたとき、DUET のタブの通信に DUET への要求はなく、`links` を切り替えてもタブは再読み込みされなかった。`protection` をオフにする以外の切り替えで要求が起きないことと、`protection` の切り替えでタブが再読み込みされないことは、観察を記録していないので未確認 |
| SET-007 | 実機：`protection` をオフにしたまま拡張機能を再読み込みしても、`duet_guard` は無効のままだった。オンに戻すと有効になった |
