# Deffica のアーキテクチャ

- 状態: Accepted
- 要件 ID の接頭辞: `BASE`、`UI`、`COEX`
- 最終更新: 2026-12-22

全サービスが共通に使う言葉、拡張機能の部品、全サービスに共通する要件を定めます。要件は3種類です。共通の土台（`BASE`）、設定画面（`UI`）、元の拡張機能と同時に有効になったときの扱い（`COEX`）です。サービスごとの仕組みは、各サービスのフォルダ（`services/duet/`、`services/eclass/`）にある文書が決めます。

要件は、下の「未決事項」で決めた答えをもとに書きます。決定の理由は、未決事項の各項に残します。

## 用語

| 用語 | 意味 |
|---|---|
| サービス | Deffica が対象にする大学の Web サービス。今は e-class と DUET の2つ。サービスごとに仕様のフォルダ（`services/<サービス>/`）を持つ。将来 testable を足すときも、サービスを1つ足す形にする |
| 土台 | どのサービスにも属さず、全サービスが共通に使う部品と決まり。Service Worker の振り分け、保存の場所と名前、`manifest.json` の組み立て、設定画面、二重動作の検知がこれに当たる |
| 元の拡張機能 | Deffica が置き換える BetterE-class（v1.8.4）と BetterDuet（v0.4.0）。詳しくは [product.md](product.md) の「元の拡張機能」 |
| 二重動作 | 元の拡張機能と Deffica が、同じブラウザで同時に有効になっている状態 |

## 部品

拡張機能は次の部品で動きます。部品の分け方はファイルの分け方を縛りませんが、責任の境目はこの表に従います。

| 部品 | 動く場所 | 責任 |
|---|---|---|
| 振り分け係 | Service Worker | `chrome.runtime.onMessage` のただ1つの受け口。コンテンツスクリプトや設定画面から届いたメッセージを、種類（`type`）の接頭辞（`duet:`、`eclass:`、`base:`）を見て、該当するサービスの処理に渡す。知らない種類には何も返さない（BASE-001） |
| サービスごとの部品 | Service Worker、コンテンツスクリプト、ページのスクリプト、`declarativeNetRequest` のルール | サービスの機能を実現する。中身は各サービスの仕様が決める。DUET の部品（送信係、早期フック、遮断ルールなど）は `services/duet/architecture.md` の部品の表のとおり。e-class の部品（保存の係、ルールセット `eclass_headers`、設定の係など）は `services/eclass/architecture.md` の部品の表のとおり |
| 設定画面 | ポップアップ（ツールバーのアイコン） | 全サービスの設定を、サービスごとのまとまりに分けて表示し、保存する（Q-UI-1） |
| 二重動作の検知 | Service Worker | `management` 権限で拡張機能の一覧を読み、元の拡張機能が同時に有効になっていることを見つける（Q-COEX-1）。帯で利用者に知らせ、見つけた元の拡張機能と同じサービスの Deffica の機能とルールセットを止める（Q-COEX-3、BASE-006）。詳しくは COEX-001〜COEX-005 |

## 共通の要件

全サービスに共通する要件です。サービスごとの要件は、ここで決めるメッセージの振り分け、保存のキー、ページに追加する UI の名前、ルールセット、`manifest.json` の権限に従い、自分では決めません。

### BASE-001 メッセージを1つの受け口で振り分ける

- 状態: Implemented
- 優先度: 必須

Service Worker は1つの `background.js` で、共通の部品とサービスごとの部品を `importScripts` で読み込みます。コンテンツスクリプトや設定画面から `chrome.runtime.sendMessage` で届くメッセージは、振り分け係が1か所で受け、`type` の接頭辞を見て、該当するサービスの処理に渡します（Q-BASE-1 の決定）。

- Service Worker の中で `chrome.runtime.onMessage` に受け口を登録するのは、振り分け係だけにする。サービスごとの処理は自分で登録せず、振り分け係から渡されたメッセージだけを扱う
- 設定画面など、Service Worker 以外の拡張機能のページは、`chrome.runtime.onMessage` で応答しない。Chrome は最初に返された応答だけを使うため、応答する受け口を1つに保つ
- メッセージの `type` は、宛先を示す接頭辞で始める。`duet:` は DUET、`eclass:` は e-class、`base:` はどのサービスにも属さない土台（設定画面、二重動作の検知など）の処理に渡す
- 各サービスの処理は、自分が受け付ける `type` の一覧を振り分け係に登録する。振り分け係は、接頭辞が合い、かつ一覧にある `type` だけを、そのサービスの処理に渡す。応答を返すかどうか、非同期で返すかどうかは、渡した先の処理が決める
- 知らない `type`（文字列でない、接頭辞がない、接頭辞に当たる処理がない、一覧にない）には何も返さない。`sendResponse` を呼ばず、受け口は `false` を返す。BetterDuet の「知らない種類にエラーを返す」処理は移さない
- e-class の `type` は、BetterE-class の名前に `eclass:` を付けたものにする（Q-BASE-5 の決定）。Service Worker 宛ての `eclass:downloadDirect`、`eclass:downloadWithDialog`、`eclass:previewFile` と、設定画面から e-class のタブへ送る `eclass:darkModeSettingChanged`、`eclass:scheduleSettingsChanged` の5つである
- 設定画面からタブへ直接送るメッセージ（`chrome.tabs.sendMessage`）は Service Worker を通らないが、名前は同じ規則で付ける
- DUET の `type` も `duet:` で始める。接頭辞のあとの名前は、実装で決めてよい

受け入れ条件:
- 振り分け係のテストで、DUET の処理と e-class の処理を両方登録した状態で `eclass:downloadDirect` のメッセージを渡すと、e-class の処理だけが1回呼ばれ、その処理の応答が送り元に届く。DUET の処理は呼ばれず、エラーの応答も返らない
- 同じテストで、DUET の処理が登録した `duet:` の `type` を渡すと、DUET の処理だけが呼ばれる
- 同じテストで、`type` のないメッセージ、接頭辞のない `downloadDirect`、`other:ping`、登録していない `eclass:unknown` を渡すと、どの処理も呼ばれず、`sendResponse` も呼ばれず、受け口は `false` を返す
- `extension/` のコードを検索すると、`chrome.runtime.onMessage.addListener` を呼ぶのは、Service Worker が読み込むファイルでは振り分け係の1か所だけで、設定画面のファイルにはない
- Chrome に読み込み、e-class の添付資料の「ダウンロード」のボタンを押すと、DUET の処理を読み込んだ Service Worker のもとで、ファイルが保存される

確認方法: 次のテストと手動の確認。

- テスト（`tests/router.test.js`、`tests/background.test.js`、`tests/service-worker.test.js`、`tests/eclass-background.test.js`、`tests/popup.test.js`）：`BASE-001` の名前を持つテスト
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：DUET の処理を読み込んだ Service Worker のもとで、教材の操作パネルの「保存」「保存先」「表示」と、目次の行のダウンロードのボタンが、ファイルを保存またはタブに表示した
- 未確認：受け入れ条件の、内容の画面の添付資料の「ダウンロード」のボタン。開いた教材の表示中の節に、添付がなかった

### BASE-002 保存のキーと設定の形

- 状態: Accepted
- 優先度: 必須

Deffica が保存するキーには、`deffica:` と、キーを持つサービスの名前か `base` を付けます。同じ Deffica の中で、サービスどうしのキーが重ならないようにするためです。設定は、サービスごとに別のキーに保存します（Q-BASE-2 の決定）。

- この要件の対象は、Deffica が書くすべてのキーである。`chrome.storage`（`local` と `session`）、サービスのオリジンの `sessionStorage` と `localStorage`、拡張機能自身のページ（設定画面）の `localStorage` のどれにも、同じ形を使う
- サービスのキーは `deffica:<サービス>:<キー>` の形にする。`<サービス>` は `duet` か `eclass`。DUET のキーは DUET の仕様のとおり（DUET の Q-CORE-2 の決定。例：`deffica:duet:state`、`deffica:duet:tab`）
- どのサービスにも属さない土台のキー（設定画面で最後に開いたカテゴリなど）は、`deffica:base:<キー>` の形にする。`<キー>` の部分は、それを定める要件（`UI`、`COEX`）が決める
- 設定は、サービスごとに1つのキーにまとめ、`chrome.storage.local` に保存する。DUET は `deffica:duet:settings`、e-class は `deffica:eclass:settings`。値は、設定の項目名と値を並べた1つのオブジェクトにする。項目と既定値は、サービスの仕様が決める（DUET の SET-002、e-class の仕様）
- サービスのコードは、自分のサービスのキーだけを読み書きする。設定画面は、変えた設定のサービスのキーだけを書く。あるサービスの設定を変えても、ほかのサービスのキーは書き直さない
- 設定ではない画面の状態（e-class のピン留め科目、折りたたんだセクションなど）は、`chrome.storage.local` の `deffica:eclass:ui:<キー>` に置く（例：`deffica:eclass:ui:pinnedCourses`）。BetterE-class の `betterEclass_ui_` で始まるキーに当たる
- 元の拡張機能からの引き継ぎはしない（[product.md](product.md) の「元の拡張機能」）。Deffica は BetterE-class と BetterDuet の保存データを読まない。BetterE-class が古い形から移し替えていた処理も移さない。接頭辞のない `chrome.storage.local` と `chrome.storage.sync` のキーから設定を読む処理と、e-class のページの `localStorage` の `betterEclassPinnedCourses`、`betterEclassCollapsedSections` から読む処理である
- 保存するのは機能に必要な最小限の情報に限り、ブラウザの中に置く（G-1）

受け入れ条件:
- Deffica だけを入れ、DUET と e-class の画面をそれぞれ1つ以上開き、設定画面でカテゴリを移って設定を1つ切り替えたあとに、Deffica が書いたキーを一覧する。対象は `chrome.storage.local`、`chrome.storage.session`、DUET と e-class のオリジンの `sessionStorage` と `localStorage`、設定画面の `localStorage` である。どのキーも `deffica:duet:`、`deffica:eclass:`、`deffica:base:` のどれかで始まる
- 設定画面で e-class のスイッチを1つ切り替えると、`chrome.storage.onChanged` に届く変更は `deffica:eclass:settings` だけで、`deffica:duet:settings` の変更は届かない
- e-class のページの `localStorage` に `betterEclassPinnedCourses` を置き、`chrome.storage.local` に接頭辞のない `enableDarkMode: true` を置いてから e-class のトップページを開くと、ピン留め科目は空で、ダークモードはオフのまま（どちらも初期値）である。置いた値は書き換えも消去もされない

確認方法: （`Accepted` のまま。条件1の残りの実際の Chrome の確認が残る）段階 5d のテストの分は、次のとおり。

- 条件1の一部：`tests/names.test.js`「BASE-002: every storage key has the form deffica:<service>:<key> or deffica:base:<key>」、「BASE-002: no unprefixed key, no storage.sync and no key of the original extensions」、「BASE-002: the storage scan sees literal keys in every form of call」。保存の呼び出しに直接書いたキー（`set({ foo: 1 })` の形を含む）と、定数で渡すキーの値を見る
- 上のテストが見ていない形：関数の引数や変数で渡すキー（DUET の `nav.js` の `sessionStorage` など。元の定数 `KEY_…` の値は見る）、変数に入れたオブジェクトを `set` に渡す形、`storage.local` を `area` 以外の名前の変数に入れて呼ぶ形
- 条件2：`tests/popup.test.js`「BASE-002: an e-class switch changes the e-class settings key only」
- 条件3：`tests/names.test.js`「BASE-002: values that BetterE-class stored are neither used nor changed on the top page」
- 実際の Chrome（2026-12-22、コミット 1d684bd。BetterE-class と BetterDuet は無効、Deffica は有効）：Deffica の Service Worker のコンソールで、`chrome.storage.local` のキーは `deffica:base:coex`、`deffica:duet:settings`、`deffica:eclass:settings`、`deffica:eclass:ui:collapsedSections`、`deffica:eclass:ui:courseTimelineCollapsed`、`deffica:eclass:ui:pinnedCourses` の6つで、`chrome.storage.session` のキーは `deffica:duet:state` だけだった（条件1の一部）。設定画面の e-class のスイッチを2回切り替えると、`chrome.storage.onChanged` に届いたのは `deffica:eclass:settings`（`local`）だけだった（条件2）。`chrome.storage.local` に `enableDarkMode: true`（接頭辞なし）と、e-class のページの `localStorage` に見本の `betterEclassPinnedCourses` を置いてトップページを開くと、ダークモードはオフのまま、ピン留めに見本は出ず、置いた2つの値は変わらなかった（条件3）。確認のあと、置いた値は元に戻した
- 未確認（実際の Chrome）：DUET と e-class のオリジンの `sessionStorage` と `localStorage`、設定画面の `localStorage` に Deffica が書いたキーの一覧（条件1の残り。サービスのページの記憶領域は、サイト自身のキーと区別できない）

### BASE-003 ページに追加する UI の名前の接頭辞

- 状態: Accepted
- 優先度: 必須

Deffica が e-class と DUET のページ（フレームの中を含む）に追加するものの名前には、サービスごとの接頭辞を付けます。元の拡張機能と同時に有効になったときに、片方の CSS やスクリプトが、もう片方の部品に当たらないようにするためです（Q-BASE-3 の決定）。

| サービス | クラス名、要素の ID | CSS 変数 | `data-` 属性 |
|---|---|---|---|
| DUET | `dfd-` | `--dfd-*` | `data-dfd-*` |
| e-class | `dfe-` | `--dfe-*` | `data-dfe-*` |

- クラス名と CSS 変数だけでなく、追加する要素の ID と `data-` 属性にも、同じ接頭辞を付ける（例：DUET のお知らせ帯の ID `dfd-notice`、書き換えたリンクの印 `data-dfd-link`）
- 例外は、DUET の着地ページの要素の ID `deffica-landing` だけにする（DUET の Q-CORE-1 の決定）。着地ページは DUET に存在しないパスのページで、Deffica の要素しか置かないため
- 元の拡張機能の接頭辞（BetterDuet の `bd-`、`--bd-*`、`data-bd-link`、BetterE-class の `bec-`、`--bec-*`、`betterEclass-`）は使わない
- e-class 自身のクラス（`side-block`、`page-header`、`btn btn-default` など）は、Deffica の部品に一緒に付けてよい。e-class の Q-TOP-1 の決定（選択肢 A。[services/eclass/features/course-top.md](services/eclass/features/course-top.md)）で、付けてよいクラスは下の受け入れ条件の一覧のとおりである。付ける場合も、Deffica が名付けるクラス名、ID、`data-` 属性、CSS 変数は、どれも上の接頭辞で始める
- 設定画面は Deffica 自身のページなので、この要件の対象にしない

受け入れ条件:
- Deffica だけを有効にして DUET の画面と e-class の画面を開き、DevTools で Deffica が追加した要素を調べると、Deffica が名付けたクラス名、ID、`data-` 属性が、DUET では `dfd-`（`data-dfd-`）、e-class では `dfe-`（`data-dfe-`）で始まる。接頭辞のない名前として許すのは、着地ページの `deffica-landing` と、e-class の Q-TOP-1 で付けてよいと決めた e-class 自身のクラスだけである（Q-TOP-1 の決定は選択肢 A で、`side-block-outer`、`side-block`、`side-block-title`、`side-block-content`、`page-header`、`btn`、`btn-default`、`btn-sm`）
- 同じ画面で、Deffica の CSS が定める CSS 変数が、DUET では `--dfd-`、e-class では `--dfe-` で始まる
- `extension/` の CSS とスクリプトを検索すると、`bd-`、`bec-`、`betterEclass-` で始まるクラス名と ID、`--bd-`、`--bec-` で始まる CSS 変数、`data-bd-` で始まる属性が1つもない

確認方法: （`Accepted` のまま。実際の Chrome の確認が残る）段階 5d のテストの分は、次のとおり。

- 条件3：`tests/names.test.js`「BASE-003: no name of BetterDuet or BetterE-class is left in extension/」（同梱の `vendor/` は除く）
- 条件1と条件2の一部：同じファイルの「BASE-003: the scripts give only prefixed classes, IDs and data- attributes」、「BASE-003: every CSS variable the page styles define or use has the prefix of its service」。どの書き方を見るかは「BASE-003: the name scan sees every form the scripts use」のとおりで、代入、`classList`、`setAttribute`、`dataset`、クラス名を受け取る補助関数の引数、`ID` と `CLASS` の定数を見る
- 上のテストが見ていない形：変数や式で組み立てた名前（テンプレートの `${…}` の中と、その中のテンプレート。例：`dfe-btn--` に続く種類の名前、目次の下の一覧の ID）、上に挙げた以外の補助関数や定数の名前で渡す名前
- 未確認（実際の Chrome）：Deffica だけを有効にした DUET と e-class の画面で、足した要素の名前と CSS 変数をすべて調べること（条件1、条件2）

段階 5c で確かめた分は、次のとおり（`Accepted` のまま）。

- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：教材の操作パネルと目次の行のボタンは、`dfe-` で始まるクラスを持つ要素の中にあった

### BASE-004 `declarativeNetRequest` のルールセット

- 状態: Implemented
- 優先度: 必須

ルールセットは、サービスごとに1つずつ、静的なルールセットとして `manifest.json` に置きます（Q-BASE-4 の決定）。

| ルールセットの ID | サービス | 元のルールセット | 中身 |
|---|---|---|---|
| `duet_guard` | DUET | BetterDuet の `guard` | DUET の遮断ルール（ルールの ID 1、2、3）。中身は DUET の GUARD-001 と GUARD-004 が決める |
| `eclass_headers` | e-class | BetterE-class の `ruleset_1` | e-class の応答から `Content-Disposition` ヘッダーを取り除く2つのルール（ルールの ID 1、2）。中身は e-class の仕様が決める |

- ルールの ID は、元の拡張機能のまま使う。ルールの ID はルールセットごとに数えるので、2つのルールセットに同じ ID があってよい
- `manifest.json` の初期値は、どちらのルールセットも有効（`"enabled": true`）にする。元の2つの拡張機能と同じである
- サービスのルールの有効・無効は、`chrome.declarativeNetRequest.updateEnabledRulesets` でルールセットごとに切り替える方法だけで変える。ルールを1つずつ止める `updateStaticRules` と、動的なルール（`updateDynamicRules`、`updateSessionRules`）は使わない
- `updateEnabledRulesets` を呼ぶのは Service Worker だけにする。いつどちらの状態にするかは BASE-006 が決める
- ルールセットを足すときは、ID にサービス名を入れる

受け入れ条件:
- テストで `manifest.json` を読むと、`declarative_net_request.rule_resources` に ID が `duet_guard` と `eclass_headers` の2つだけあり、どちらも `"enabled": true` である
- テストで各ルールセットのファイルを読むと、`duet_guard` のルールの ID は 1、2、3、`eclass_headers` のルールの ID は 1、2 である
- Chrome に読み込み、Service Worker の DevTools で `duet_guard` だけを `updateEnabledRulesets` で無効にすると、`getEnabledRulesets` の結果は `eclass_headers` だけになる。その状態で e-class の教材の「表示」で PDF を開くと、保存されずにタブの中に表示される
- `extension/` のコードを検索すると、`updateStaticRules`、`updateDynamicRules`、`updateSessionRules` の呼び出しがない

確認方法: 次のテストと手動の確認。

- テスト（`tests/manifest.test.js`、`tests/rulesets.test.js`）：`BASE-004` の名前を持つテスト
- 実際の e-class（2026-12-22、Chrome 159.0.8154.110、コミット 6fda2a0、Deffica を有効、BetterE-class と BetterDuet を無効）：DUET のタブをタイトルで探して見つからない状態で、設定画面の DUET の保護をオフにし、PDF の教材の「表示」を押すと、`_preview=1` の付いた URL のタブに PDF が表示され、ダウンロードは増えなかった。そのあと保護をオンに戻した
- 未確認：受け入れ条件の DevTools での `updateEnabledRulesets` と `getEnabledRulesets`。DevTools を使わず、保護の設定で `duet_guard` を外したので、ルールセットの一覧は読んでいない。`duet_guard` が無効になることは、`extension/base/rulesets.js` と、`tests/rulesets.test.js` の `BASE-006` と `SET-007` の名前を持つテストによる
- 未確認：DUET のタブが1つもなかったこと。タブの一覧をタイトルだけで調べた

### BASE-005 `manifest.json` の権限と、対応する Chrome

- 状態: Implemented
- 優先度: 必須

統合後の `manifest.json` の権限、ホストの権限、対応する Chrome の最低バージョンは、この要件が決めます。サービスの仕様は、そのサービスの部品が必要とする分だけを書きます（DUET の CORE-008）。

ホストの権限（`host_permissions`）は、次の2つだけにします。

| ホスト | 使うサービス |
|---|---|
| `*://eclass.doshisha.ac.jp/*` | e-class |
| `*://duet.doshisha.ac.jp/*` | DUET |

権限（`permissions`）は、次の5つだけにします。

| 権限 | 使うサービス | 使い道 |
|---|---|---|
| `storage` | DUET、e-class | 設定と画面の状態の保存（BASE-002）。DUET は最新の画面を `chrome.storage.session` に置く（DUET の CORE-008） |
| `declarativeNetRequest` | DUET、e-class | ルールセット `duet_guard` と `eclass_headers`（BASE-004） |
| `downloads` | e-class | 添付資料と教材のファイルを、そのまま保存する機能と、保存先を選んで保存する機能（Service Worker の `chrome.downloads.download`） |
| `clipboardWrite` | e-class | 小テストの問題をクリップボードにコピーする機能 |
| `management` | 土台 | 元の拡張機能が同時に有効になっていることの検知（Q-COEX-1 の決定、`COEX` の要件） |

- `tabs` は入れない（Q-BASE-9 の決定）。e-class の設定画面と Service Worker が使う `chrome.tabs` の呼び出し（`tabs.create`、URL を指定した `tabs.query`、`tabs.reload`、`tabs.sendMessage`）は、e-class のホストの権限で動かす。動くことは、段階 3 で実際の Chrome に読み込んで確かめる
- `content_scripts` の `matches` は、上の2つのホストの中に収める
- `minimum_chrome_version` は `"111"` にする。DUET の早期フックが使う `content_scripts` の `world: "MAIN"` が、Chrome 111 から使えるためである（DUET の CORE-009）
- 権限やホストを足すときは、先にこの要件を変え、メンテナーの承認を得る。外部への送信は足さない（G-1）

受け入れ条件:
- テストで `manifest.json` を読むと、`permissions` が `storage`、`declarativeNetRequest`、`downloads`、`clipboardWrite`、`management` の5つと過不足なく一致し（順は問わない）、`tabs` を含まない
- 同じテストで、`host_permissions` が `*://eclass.doshisha.ac.jp/*` と `*://duet.doshisha.ac.jp/*` の2つと過不足なく一致する
- 同じテストで、`minimum_chrome_version` が `"111"` である
- 同じテストで、`content_scripts` のすべての `matches` が、`eclass.doshisha.ac.jp` か `duet.doshisha.ac.jp` のページを指す

確認方法: `node --test tests/*.test.js`（`tests/manifest.test.js`）。4番目の条件は、段階 3b で加わった e-class の行（E1）について確かめている。`chrome.tabs` の呼び出しは、2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）の使い捨てのプロファイル（画面なし。元の拡張機能は読み込まない）に段階 3b の拡張機能（`permissions` に `tabs` はない）を読み込んで確かめた。
- e-class の URL を指定した `chrome.tabs.query` は、開いていた2つのタブを返した
- `chrome.tabs.reload` はエラーにならなかった
- 受け手のないタブへの `chrome.tabs.sendMessage` は「Could not establish connection. Receiving end does not exist.」で失敗した。権限のエラーではない。受け手に届くことは、下の段階 5a の確認で確かめた（UI-003）
- `index: 1` を指定した `chrome.tabs.create` はエラーにならなかった
- 2026-12-19 の段階 5a の確認（Chrome 159、コミット cba22d3）で、`tabs` 権限なしのまま、設定画面の `chrome.tabs.sendMessage` が受け手のある e-class のタブに届いた（ダークモードと時間割表の切り替え）。`tabs.query` と `tabs.reload` も動いた
- 設定画面からの再読み込みが e-class のタブだけに起きることは、ECORE-003 の確認方法に書いた

### BASE-006 設定の変更を伝え、二重動作の扱いを優先する

- 状態: Implemented
- 優先度: 必須

この要件は、Q-BASE-6 と Q-COEX-3 の決定（2026-12-11 にメンテナーが承認した BASE-006 の案）を書いたものです。

設定はサービスごとのキー（BASE-002）に保存し、そのサービスの部品だけが見張ります。ルールセットの有効・無効は、設定と、二重動作の検知の結果（`COEX` の要件）の両方から決め、二重動作の側を優先します。元の拡張機能が有効な間は、同じサービスの Deffica の機能を止めるためです（Q-COEX-3 の決定）。DUET では、2つの拡張機能が別々に DUET へ送ると、セッションが壊れます。

設定の見張り:

- Service Worker は `chrome.storage.onChanged` で、`local` にある各サービスの設定のキーを見張る。DUET の処理は `deffica:duet:settings` が変わったときだけ動き、`duet_guard` を合わせる（DUET の SET-007）。起動を終えた Service Worker で e-class の設定だけが変わったときは、DUET の処理は何もしない
- コンテンツスクリプトも、見張るのは自分のサービスの設定のキーだけにする
- 設定を変えたあと、どのタブにどう伝えるかは、サービスの仕様が決める。e-class は、e-class のタブにメッセージを送るか、e-class のタブを再読み込みする。DUET のタブは再読み込みしない。遮断ルール以外の DUET の設定は、DUET の画面を次に移ったときから効く。`duet_guard` は、下の表のとおり、設定が変わった直後に合わせる（DUET の SET-006）

ルールセットの状態:

| ルールセット | 有効にする条件 |
|---|---|
| `duet_guard` | `deffica:duet:settings` の `protection` がオンで、かつ BetterDuet が有効になっていない |
| `eclass_headers` | BetterE-class が有効になっていない。e-class には、このルールセットを切り替える設定がない |

- 元の拡張機能が有効になっているかどうかは、COEX-001 の検知の結果（`deffica:base:coex`）で決める。検知できなかったときの扱いは COEX-001 が決める。BetterDuet は有効になっているものとして扱い、BetterE-class は有効になっていないものとして扱う
- Service Worker は、次のときに上の表から状態を決め、`updateEnabledRulesets` で合わせる。起動したとき（`chrome.runtime.onInstalled`、`chrome.runtime.onStartup`。Chrome が止めた Service Worker を、どのイベントであれ起こし直したときを含み、起動のたびに合わせ直す。同じ状態への呼び出しが重なることがある）、設定が変わったとき、二重動作の検知の結果が変わったとき
- 合わせる処理は1つずつ順に行い、毎回その時点の設定と検知の結果を読み直す。古い値で上書きしないためである
- 起動したときは、検知の結果と設定の両方を読んでから合わせる。設定だけを見て、ルールセットを有効に戻さない
- 二重動作で止めている間は、設定の見張りも起動時の処理も、止めたルールセットを有効に戻さない。元の拡張機能が無効になるか、アンインストールされたら、上の表のとおりに戻す
- 二重動作で止めるときも、保存した設定の値は書き換えない
- 二重動作で止めたサービスのコンテンツスクリプトの扱いは、`COEX` の要件が決める

受け入れ条件:
- Service Worker のテストで、起動を終えた Service Worker に `deffica:eclass:settings` だけが変わる変更を渡すと、`updateEnabledRulesets` は呼ばれない。止まっていた Service Worker がこの変更で起こされたときの起動時の合わせ方は、この条件の対象にしない
- 同じテストで、元の拡張機能がない状態で `protection` をオンからオフにすると `duet_guard` を無効にする呼び出しが、オフからオンにすると有効にする呼び出しが、それぞれ起きる
- 同じテストで、BetterDuet が有効だと検知した状態では、`protection` をオンに変えても、起動時の処理（`onInstalled`、`onStartup`）でも、`duet_guard` を有効にする呼び出しが起きない
- 同じテストで、BetterDuet が無効になったと検知したとき、`protection` がオンなら `duet_guard` を有効にし、オフなら無効のままにする
- 同じテストで、BetterE-class が有効だと検知すると `eclass_headers` を無効にし、無効になったと検知すると有効に戻す
- Chrome で BetterDuet と Deffica を両方有効にし、`protection` がオンのまま Deffica を再読み込みすると、`getEnabledRulesets` の結果に `duet_guard` が入らない。`deffica:duet:settings` の `protection` はオンのままである
- 設定画面で設定を切り替えても、DUET のタブは再読み込みされない

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- 条件1のテスト：`tests/rulesets.test.js`「SET-007: an e-class settings change does nothing」、`tests/service-worker.test.js`「SET-007: an e-class settings change makes no call」
- 条件2のテスト：`tests/rulesets.test.js`「SET-007: protection decides duet_guard at startup and on change」、`tests/service-worker.test.js`「SET-007: with BetterDuet absent, startup and a settings change follow protection」
- 条件3のテスト：`tests/rulesets.test.js`「SET-007: BetterDuet enabled or unknown never enables duet_guard」、`tests/service-worker.test.js`「SET-007: with BetterDuet enabled or unknown, nothing enables duet_guard」
- 条件4のテスト：`tests/rulesets.test.js`「BASE-006: duet_guard follows protection once BetterDuet is absent again」、`tests/service-worker.test.js`「BASE-006: a later detection result reaches the rulesets through storage」
- 条件5のテスト：`tests/rulesets.test.js`「BASE-006: BetterE-class decides eclass_headers」
- 条件6の手動確認（使い捨てのプロファイル、画面なし。デベロッパーモードをオンにし、BetterDuet v0.4.0 を読み込んだ）：`betterDuet` は `enabled` だった。Deffica を再読み込みすると有効のままで、有効なルールセットは再読み込みの前もあとも `eclass_headers` だけだった（`duet_guard` は入らなかった）。保存した `protection` は `true` のままで、`links` の切り替えは保存され、エラーはなかった
- 条件6の手動確認（メンテナー自身のプロファイル（入っている BetterDuet はオンのまま））：`chrome://extensions` で Deffica を再読み込みした。エラーは出ず、保護はオンのままで、`links` は切り替えられ、DUET の `/deffica-landing` のタブは再読み込みされなかった。このプロファイルでは、有効なルールセットを読んでいない
- 条件7のテスト：`tests/popup.test.js`「BASE-006, SET-001: a DUET switch touches no tab」「BASE-006: an e-class switch never reloads or messages a DUET tab」
- 条件7の手動確認（メンテナー自身のプロファイル（入っている BetterDuet はオンのまま）。BetterE-class はオフ）：DUET の3つのスイッチをそれぞれ切って戻しても、どのタブも再読み込みされなかった。「レポートを新しいタブで開く」を切り替えても、DUET の `/deffica-landing` のタブは再読み込みされなかった
- 注記：コンテンツスクリプトの見張りは、いまは e-class の側だけがある（`deffica:eclass:settings` だけを受ける。`tests/eclass-settings.test.js`「ECORE-001: other keys, other areas and unchanged items do not call back」）。段階 4 で足す DUET のコンテンツスクリプトも、見張るのは `deffica:duet:settings` だけにする（2026-12-12 にメンテナーが決定）

### BASE-007 配布用の zip の中身

- 状態: Implemented
- 優先度: 必須

配布用の zip は、リポジトリのスクリプトで `extension/` から作ります。入れるファイルと入れないファイルはスクリプトが決め、中身はテストで確かめます（Q-BASE-7 の決定）。スクリプトの作り方と zip の置き場所は、実装計画（段階 2）で決めます。

- `extension/_metadata/` は入れない。Chrome が拡張機能を読み込んだときに作る索引済みのルールのフォルダで、Chrome は `_` で始まる名前を予約している
- `vendor/mux.js/LICENSE` を入れる。同梱する mux.js は Apache-2.0 で、ライセンス表示を配布物に含める必要がある

受け入れ条件:
- `extension/_metadata/` がある状態でスクリプトを実行すると、できた zip に `_metadata/` で始まる項目がない
- 同じ zip に `vendor/mux.js/LICENSE` がある
- `node --test tests/*.test.js` の中のテストが、スクリプトの作る zip について上の2つを確かめ、`_metadata/` が入るか、`vendor/mux.js/LICENSE` が欠けると失敗する

確認方法: `node --test tests/*.test.js`（`tests/build-zip.test.js`）と、次の手動確認。2026-12-11 に、メンテナーの依頼でエージェントが、使い捨てのプロファイルの Chrome 158（158.0.8127.109）に拡張機能を読み込んで確認した。
- 拡張機能を読み込むと `extension/_metadata/` ができた。そこに空でないダミーのファイルを足して `node tools/build-zip.js` を実行し、zip を空のフォルダに展開した
- 展開した15ファイルに `_metadata/` はなく、`vendor/mux.js/LICENSE` があった

### UI-001 サービスごとのまとまりを持つ設定画面を1つ置く

- 状態: Implemented
- 優先度: 必須

`manifest.json` の `action.default_popup` に設定画面を1つだけ置き、ツールバーのアイコンから開けるようにします。全サービスの設定を、サービスごとのまとまりに分けて並べます（Q-UI-1 の決定、選択肢 A）。

- 設定画面の枠組み（まとまりの並べ方、見た目、検索、キーボード操作、再読み込みの規則、最後に開いたカテゴリの記憶）は `UI` の要件が決める。まとまりの中のスイッチ、名前、説明、補足は、サービスの仕様が決める（DUET は SET-001、e-class は e-class の仕様）。この文書にスイッチは列挙しない
- 左の列は、サービスごとのまとまり（見出し）に分け、各まとまりの下にそのサービスのカテゴリを並べる。BetterE-class の設定画面が左の列にカテゴリを並べる形を、サービスの見出しで一段増やした形である。見出しは「e-class」と「DUET」にする
- カテゴリは必ず1つのサービスに属する。カテゴリを増やすときは、属するサービスの仕様に書く。e-class の既存のカテゴリ（動画、ファイル・リンク、トップページ、コース、外観、開発者向け）は「e-class」の下に、DUET のカテゴリ（SET-001 の「保護と操作」「リンク」）は「DUET」の下に置く
- カテゴリの識別子（`data-category`）は、サービスをまたいで重ならないようにする。サービスの仕様が決めた識別子をそのまま使う
- 左の列の上に、アイコン、「Deffica」、`manifest.json` の `version` を表示する。サービスのスイッチは、サービスの見出しの下のカテゴリを開いたときにだけ表示し、1つのカテゴリに複数のサービスのスイッチを混ぜない
- スイッチが切り替わると、そのサービスの設定のキーだけを書く（BASE-002）。保存の失敗は UI-002 の規則で知らせる
- 設定画面は Deffica 自身のページなので、BASE-003 の接頭辞の対象にしない。設定画面は `chrome.runtime.onMessage` で応答しない（BASE-001）

受け入れ条件:
- Chrome のツールバーのアイコンを押すと、設定画面が1つだけ開く。`manifest.json` の `action.default_popup` が指すファイルは1つで、DUET と e-class で別々の設定画面は存在しない
- 設定画面の左の列に、「e-class」「DUET」の見出しがあり、「e-class」の下に動画、ファイル・リンク、トップページ、コース、外観、開発者向けが、「DUET」の下に保護と操作、リンクが並ぶ。すべてのカテゴリがどちらか1つの見出しの下にある
- 「DUET」の下の「リンク」を開くと右の列に DUET のスイッチだけが並び、「e-class」の下の「外観」を開くと e-class のスイッチだけが並ぶ。どのカテゴリにも、2つのサービスのスイッチは混ざらない
- テストで、設定画面の HTML のカテゴリの `data-category` がすべて異なり、すべてのカテゴリがサービスの見出しのどれか1つに属する
- 設定画面で DUET のスイッチを1つ切り替えたあとに `chrome.storage.local` を調べると、変わったのは `deffica:duet:settings` だけである

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト：`tests/manifest.test.js`「UI-001, SET-001: the toolbar icon opens popup/popup.html, and every file it loads exists」（条件1）。`tests/popup.test.js`「UI-001: one popup page, and every category is under one service heading」（条件1、2、4）、「UI-001: each panel holds the switches of its own service only」（条件3）、「UI-001, BASE-002: a switch writes only its own service's key」「SET-002: the popup writes only the three DUET items」（条件5）
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：設定画面が1つ開いた（640×560）。左の列には、アイコン、「Deffica」、`v0.1.0`、検索欄、「e-class」の見出しと6つのカテゴリ、「DUET」の見出しと2つのカテゴリ、「使い方」「不具合の報告」が並んだ。8つのカテゴリのスイッチと順は仕様の表と一致し、2つのサービスは混ざらなかった
- メンテナー自身のプロファイル（入っている BetterDuet はオンのまま）：ツールバーのアイコンをマウスで押すと、設定画面が開いた

### UI-002 設定画面の見た目は BetterE-class の設定画面にならう

- 状態: Implemented
- 優先度: 必須

設定画面の見た目と部品は、BetterE-class v1.8.4 の設定画面（`popup.html`、`popup.css`、`popup.js`）にならいます。BetterDuet の設定画面もこれにならっていたので、3つの画面の見た目がそろいます。

- 画面は左の列と右の列の2列にする。左の列は、アイコン、名前、バージョン、検索欄、カテゴリ、リンクを縦に並べる。右の列は、選んだカテゴリの見出し、1行の説明、スイッチの一覧を表示する。幅は 640px にする
- カテゴリには、そのカテゴリのスイッチのうちオンのものの数を `オン/全体`（例：`2/3`）で添える。カテゴリの項目数とオンの数の説明（`title`）も持たせる。スイッチを切り替えると、すぐに数が変わる
- スイッチは、`<input type="checkbox" role="switch">` を `<label>` で包んだ形にする。名前、説明、補足（再読み込みなどの注意）は、同じ `<label>` の中に入れる。スクリーンリーダーが名前と説明を読めるようにするためである
- キーボードで操作しているときは、フォーカスのある要素に、輪郭線で見えるフォーカス表示（`:focus-visible`）を出す。検索欄、カテゴリ、スイッチのどれにも出す
- OS の配色が暗いとき（`prefers-color-scheme: dark`）は暗い配色にする。動きを減らす設定（`prefers-reduced-motion: reduce`）のときは、スイッチなどの動きをなくす。この2つは、設定画面自身の見た目であり、e-class のダークモードのスイッチとは関係ない
- 保存に成功したときは何も出さない（スイッチの状態が結果を示す）。保存に失敗したときは、スイッチを元の状態に戻し、そのスイッチに `aria-invalid="true"` を付け、画面の `role="status"` の領域に「設定を保存できませんでした。もう一度切り替えてください」を約4秒出す
- 左の列の下に、「使い方」と「不具合の報告」のリンクを置く。「使い方」は `https://github.com/kmch4n/Deffica#readme`、「不具合の報告」は `https://github.com/kmch4n/Deffica/issues/new/choose` を指す。どちらも `target="_blank"` と `rel="noopener"` で新しいタブに開く。リンクは利用者が押したときに開くだけで、設定やページの内容は送らない
- ページの言語は `lang="ja"`、カテゴリの一覧は `aria-label="設定のカテゴリ"` を持たせる

受け入れ条件:
- 設定画面を開くと、左の列と右の列に分かれ、左の列に「Deffica」とバージョン、検索欄、カテゴリが縦に並ぶ。バージョンは `manifest.json` の `version` と同じである
- テストで、左の列の下の「使い方」と「不具合の報告」のリンクが、どちらも `target="_blank"` と `rel="noopener"` を持ち、`href` がそれぞれ `https://github.com/kmch4n/Deffica#readme` と `https://github.com/kmch4n/Deffica/issues/new/choose` に過不足なく一致する
- e-class の「外観」でダークモードのスイッチをオンにすると、左の列の「外観」の数が `0/1` から `1/1` に変わる
- Tab キーで、検索欄、選んでいるカテゴリ、「使い方」、「不具合の報告」、表示しているスイッチの順に移り、そのたびにフォーカスの輪郭が見える。カテゴリのうち Tab キーが止まるのは、選んでいるカテゴリだけである。スイッチは Space キーで切り替わる（BetterE-class の設定画面の並びのとおりで、2つのリンクはカテゴリとスイッチの間になる。2026-12-12 にメンテナーが決定）
- テストで、設定画面の HTML のすべてのスイッチが `type="checkbox"` と `role="switch"` を持ち、`<label>` の中にある
- `chrome.storage.local.set` を失敗させた状態でスイッチを切り替えると、スイッチが元の状態に戻り、`aria-invalid="true"` が付き、保存できなかった旨の文が出て、約4秒後に消える。保存に成功したときは、文は出ない
- OS の配色を暗くして設定画面を開くと、背景が暗くなる。配色を明るくして開くと、背景が明るくなる

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/popup.test.js`）：「UI-001, UI-002: the rail shows Deffica and the manifest version」（条件1）、「UI-002: the two rail links are exact」（条件2）、「UI-002: the count follows the switch at once」（条件3）、「UI-004: only the selected category is in the tab order」（条件4のカテゴリの部分）、「UI-002: every switch is a role=switch checkbox inside its label」（条件5）、「UI-002: a failed e-class save reverts the switch and shows the message for about 4 s」「UI-002, SET-002: a failed DUET save reverts the switch the same way」（条件6）、「UI-002: language, list label, width, focus, color scheme and motion」（暗い配色の指定があること）
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：
  - 左の列に、アイコン、「Deffica」、`v0.1.0`、検索欄、カテゴリ、リンクが縦に並んだ
  - 「外観」の数は `0/1` から `1/1` になり、オフに戻すと `0/1` になった
  - 「ファイル・リンク」を選んで検索欄から Tab キーを押すと、検索欄、選んでいるカテゴリ、「使い方」、「不具合の報告」、4つのスイッチの順に移り、検索欄に戻った。どこで止まっても 2px の輪郭線が見え、Space キーでスイッチが切り替わった
  - `chrome.storage.local.set` を失敗する関数に置き換え（`toString()` で置き換わったことを確かめた）、`enableNewTab` と `links` を切り替えると、どちらも元に戻り、「設定を保存できませんでした。もう一度切り替えてください」が出て、5秒後には消えていた（約4秒で消えることはテストで確かめた）
  - DevTools の `prefers-color-scheme` の模擬で `dark` と `light` を切り替えると、背景、文字、左の列の色が変わった（DevTools の模擬による）
- メンテナー自身のプロファイル（入っている BetterDuet はオンのまま）：OS の配色が暗い状態で、設定画面は暗い配色で表示された

### UI-003 設定を変えたときの再読み込みは e-class のタブに限る

- 状態: Implemented
- 優先度: 必須

設定を変えたとき、設定画面が開いているタブを再読み込みしてよいのは、e-class のタブ（URL が `*://eclass.doshisha.ac.jp/*` に合うタブ）だけです。DUET のタブは、どの設定を変えても再読み込みしません。DUET のタブの再読み込みは DUET への GET になり、ほかのタブも含めてログアウトの原因になるためです（DUET の SET-006、G-2）。設定がどのタブにどう伝わるかの全体は BASE-006 が決めます。この要件は、設定画面の側の規則だけを決めます。

- どの e-class の設定が、再読み込み、メッセージ送信（`eclass:darkModeSettingChanged`、`eclass:scheduleSettingsChanged`）、何もしない、のどれで反映されるかは、e-class の仕様が決める。BetterE-class の対応表（`popup.js` の `applySettingChange`）が元になる
- 再読み込みするタブは、`chrome.tabs.query` の URL の指定で選ぶ。指定は `*://eclass.doshisha.ac.jp/*` の中に収める（コースページだけを再読み込みする設定は、その中のさらに狭い範囲にしてよい）。ほかのホストのタブを選ぶ指定を使わない
- DUET の設定を変えても、`chrome.tabs.reload` と `chrome.tabs.sendMessage` を DUET のタブに向けて呼ばない。DUET の設定の効き始めは DUET の SET-006 に従う
- 再読み込みするスイッチには、補足に「切り替えると、開いている e-class のページを再読み込みします」のような、再読み込みが起きることを書く。DUET のスイッチには、再読み込みしないことを補足に書かず、SET-001 の補足（DUET の画面を次に移ったときから効くこと）を書く
- `tabs` 権限は使わない（BASE-005）。上の `chrome.tabs` の呼び出しは、e-class のホストの権限だけで動かす
- BetterE-class が有効な間は、e-class の設定を変えても、e-class のタブの再読み込みもメッセージの送信もしない（COEX-003）。この要件の再読み込みとメッセージの送信は、COEX-001 の結果で BetterE-class が有効でないときだけ行う

受け入れ条件:
- 次の条件は、どれも元の拡張機能（BetterE-class と BetterDuet）が有効になっていない状態（COEX-001 の `deffica:base:coex` が両方とも `"absent"`）で確かめる。BetterE-class が有効なときの扱いは COEX-003 の受け入れ条件で確かめる
- 設定画面のテストで、e-class の再読み込みが要るスイッチを切り替えると、`chrome.tabs.query` に渡される `url` がすべて `*://eclass.doshisha.ac.jp/` で始まり、`chrome.tabs.reload` はその結果のタブだけに呼ばれる
- 同じテストで、DUET のスイッチ（`protection`、`back`、`links`）を切り替えると、`chrome.tabs.reload` と `chrome.tabs.sendMessage` は1回も呼ばれない
- `extension/` の設定画面のコードを検索すると、`chrome.tabs.query` の `url` が `duet.doshisha.ac.jp` を含むものも、`url` を指定しないもの（すべてのタブ）もない
- e-class のタブを2つ、DUET のタブを1つ開き、e-class の再読み込みが要るスイッチを切り替えると、e-class の2つのタブが再読み込みされ、DUET のタブは再読み込みされない。DUET のタブはそのままログインしている
- e-class のタブを2つ、DUET のタブを1つ開き、設定画面でダークモードを切り替えると、e-class の2つのタブの表示が切り替わる。DUET のタブは再読み込みされず、設定画面にも、Service Worker の DevTools にも、エラーが出ない。マニフェストに `tabs` 権限がなくても、`chrome.tabs.query`、`chrome.tabs.sendMessage`、`chrome.tabs.reload` が動くことの確認である（BASE-005）

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-19 に、メンテナーの指示でエージェントが、メンテナーのサインイン済みの Chrome 159（インストールされている版は 159.0.8154.59）に Deffica（バージョン 0.1.0、コミット cba22d3）を読み込み、BetterE-class と BetterDuet を無効にして、実際の e-class で確かめた。

- 条件1：テスト `tests/eclass-popup-settings.test.js`「ECORE-003: enableNewTab reloads every e-class tab once」「ECORE-003: the five reload items reload e-class tabs only」「ECORE-003: enableTocSidebar reloads course pages only」
- 条件2：テスト `tests/popup.test.js`「BASE-006, SET-001: a DUET switch touches no tab」
- 条件3：テスト `tests/eclass-popup-settings.test.js`「ECORE-003: every tabs.query in the popup names an e-class url」
- 条件4：e-class のタブ2つ（トップページとコースページ）と DUET のタブ1つを開き、「締切の強調表示」を切り替えると e-class の2つのタブが、「目次を表示」を切り替えるとコースページのタブだけが再読み込みされた。DUET のタブは再読み込みされず（`performance.timeOrigin` が変わらない）、ログインしたままだった
- 条件5：同じ状態で「ダークモード」を切り替えると、e-class の2つのタブが再読み込みなしで切り替わり、DUET のタブは変わらなかった。`chrome://extensions` の Deffica に「エラー」は出なかった
- 未確認：設定画面と Service Worker の DevTools のコンソールにエラーが出ないこと（開いていない）

### UI-004 設定の検索と、カテゴリの矢印キー操作

- 状態: Implemented
- 優先度: 必須

左の列に設定の検索欄を置き、すべてのサービスの設定を横断して探せるようにします。カテゴリは矢印キーで移れます。どちらも BetterE-class の設定画面（`popup.js` の `applySearch`、`setupCategories`）の動きにならいます。

検索:

- 検索欄の名前（`<label>`）と `placeholder` は「設定を検索」にする。`type="search"`、`autocomplete="off"`、`spellcheck="false"` を付ける
- 入力のたびに、すべてのサービスのすべてのスイッチの項目の文から探す。BetterE-class と同じく、項目全体の文が対象で、名前、説明、補足のほかに、「Beta」の札、`protection` の注意、`back` を押せないときの添え書き（SET-003。隠れている間も含む）も含む。このため、保護がオンで添え書きが出ていなくても、「使えません」で `back` が見つかる（2026-12-12 にメンテナーが決定）。比べるときは、全角と半角、大文字と小文字、空白の違いを無視する（Unicode の NFKC に正規化し、小文字にして、空白を取り除く）
- 一致しないスイッチは隠し、一致するスイッチが1つもないカテゴリの右の列の表示は出さない。一致したスイッチは、サービスやカテゴリが違っても、まとめて表示する
- 検索中は、カテゴリの一覧を検索中の見た目（`is-searching`）にして、選んでいるカテゴリの強調を弱める
- 一致する設定がないときは、「「（入力した文字）」に一致する設定はありません」を出す
- 検索欄が空になる（Escape キー、または入力を消す）か、カテゴリを選ぶと、検索をやめて、選んでいるカテゴリの表示に戻る

カテゴリの矢印キー操作:

- カテゴリは `role="tablist"`（`aria-orientation="vertical"`）の中の `role="tab"`、右の列の表示は `role="tabpanel"` にする。選んでいるカテゴリだけが `tabindex="0"`、ほかは `-1` にする
- カテゴリにフォーカスがあるとき、下矢印は次のカテゴリ、上矢印は前のカテゴリ、Home は先頭、End は末尾を選び、フォーカスも移す。末尾から下矢印で先頭に、先頭から上矢印で末尾に、順に回る。サービスの見出しをまたいでも、1つの並びとして移る
- 選んだカテゴリは `aria-selected="true"` にする

受け入れ条件:
- 検索欄に「ダーク」と入力すると、e-class のダークモードのスイッチだけが表示され、ほかのスイッチと、一致するスイッチがないカテゴリの表示は消える。「ﾀﾞｰｸ」（半角カナ）と「ダー ク」（空白入り）でも同じ結果になる
- 検索欄に、DUET のスイッチの説明にだけある語を入力すると、DUET のスイッチが表示される。e-class のカテゴリを開いていても表示される
- どの設定にも一致しない語を入力すると、「一致する設定はありません」の文が出る。Escape キーを押すと、検索欄が空になり、文が消え、選んでいたカテゴリの表示に戻る
- 検索中にカテゴリを押すと、検索欄が空になり、そのカテゴリのスイッチがすべて表示される
- カテゴリにフォーカスを置いて下矢印を押すと次のカテゴリが選ばれて表示が替わり、フォーカスも移る。e-class の最後のカテゴリで下矢印を押すと、「DUET」の下の最初のカテゴリに移る。全カテゴリの最後で下矢印を押すと最初のカテゴリに、最初で上矢印を押すと最後のカテゴリに移る。Home と End も同じように動く
- テストで、選んでいるカテゴリだけが `tabindex="0"` と `aria-selected="true"` を持ち、ほかは `tabindex="-1"` と `aria-selected="false"` である

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/popup.test.js`）：「UI-004: ダーク, ﾀﾞｰｸ and ダー ク find only the dark mode switch」（条件1）、「UI-004: a word only in a DUET description shows that switch while an e-class category is open」（条件2）、「UI-004: no match shows the message and Escape restores the category」（条件3）、「UI-004: choosing a category during a search clears it」（条件4）、「UI-004: arrow keys, Home and End move through both services as one list」（条件5）、「UI-004: only the selected category is in the tab order」（条件6）、「UI-004: the search covers the whole item text, as BetterE-class does」（項目全体の文）
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：
  - 「ダーク」「ﾀﾞｰｸ」「ダー ク」は `enableDarkMode`、「休止」は `protection` のスイッチが表示された。「zzz」では「「zzz」に一致する設定はありません」が出て、Escape（CDP で送ったキー）で検索欄が空になり、設定画面は開いたままだった
  - 「ログアウトすることがあります」では `protection`、「使えません」では `back` が表示された
  - 下矢印と上矢印は見出しをまたいで移り、端では反対の端に回った。End で「リンク」、Home で「動画」に移り、左右の矢印では何も起きなかった
- メンテナー自身のプロファイル（入っている BetterDuet はオンのまま）：ツールバーから開いた設定画面に「zzz」を入れてキーボードの Escape を押すと、設定画面は開いたまま検索欄が空になり、スイッチの表示が戻った。もう一度押すと設定画面が閉じた
- 「Beta」の札が検索の対象に含まれることは、テストでも手動でも確かめていない（`popup.js` が項目全体の文を読むことによる）

### UI-005 最後に開いたカテゴリを覚える

- 状態: Implemented
- 優先度: 推奨

設定画面は、最後に開いたカテゴリを覚え、次に開いたときに同じカテゴリを表示します。

- 覚える場所は、設定画面自身のページの `localStorage` で、キーは `deffica:base:popupCategory`（BASE-002）。値はカテゴリの識別子（UI-001 の `data-category`）だけにする。DUET の Q-CORE-2 で、段階 1 に残してあった `popupCategory` の名前は、この名前に決まる
- カテゴリを選ぶたびに、書き直す
- 読むときに、キーがない、読めない、記録した識別子のカテゴリがもうない、のいずれかなら、左の列の最初のカテゴリを表示する
- `localStorage` が使えないとき（読み書きで例外が出るとき）は、何も言わずに最初のカテゴリを表示し、設定画面の動作は続ける。覚えることは便利さのためだけで、設定の保存には関係しない
- BetterE-class の `betterEclass_popupCategory` は読まない（BASE-002、移行はしない）

受け入れ条件:
- 設定画面で DUET の「リンク」を選んで閉じ、開き直すと、「リンク」が選ばれた状態で表示される。設定画面の DevTools で `localStorage` を調べると、`deffica:base:popupCategory` の値は「リンク」の識別子で、`deffica:` で始まらない古い形のキー（`betterEclass_popupCategory`、`betterduet:popupCategory`）はない
- 設定画面の `localStorage` に、存在しない識別子を `deffica:base:popupCategory` として書いてから開くと、最初のカテゴリが表示され、エラーは出ない
- 設定画面の `localStorage` に `betterEclass_popupCategory` を書いてから、`deffica:base:popupCategory` を消して開くと、最初のカテゴリが表示される
- `localStorage` の読み書きで例外が出るようにしたテストで、設定画面は最初のカテゴリを表示し、スイッチは切り替えられて保存される

確認方法: `node --test tests/*.test.js` と、次の手動確認。2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）に段階 3b の拡張機能（バージョン 0.1.0、コミット e2a8782）を読み込んで確認した。
- テスト（`tests/popup.test.js`）：「UI-005: the stored category is restored and each choice is stored」（条件1）、「UI-005: a missing, unknown or old-style key shows the first category」（条件2、3）、「UI-005: a throwing localStorage still shows the first category and saves switches」（条件4）
- 使い捨てのプロファイル（元の拡張機能は読み込まない。CDP で操作し、設定画面は `Extensions.triggerAction`（ツールバーのアイコンと同じ操作）で開いた）：「外観」と「リンク」のそれぞれを選んで開き直すと、同じカテゴリが選ばれていた。`localStorage` にあるのは `deffica:base:popupCategory`（値は `appearance`、`links`）だけだった

### COEX-001 元の拡張機能を名前で検知する

- 状態: Implemented
- 優先度: 必須

Service Worker は、`management` 権限（BASE-005）で拡張機能の一覧を読み、元の拡張機能が同じブラウザで有効になっているかを調べます（Q-COEX-1 の決定）。拡張機能の ID では見分けません。BetterE-class と BetterDuet は GitHub の zip から「パッケージ化されていない拡張機能」として読み込まれるので、ID がパソコンごとに違うためです。

見分け方:

- 一覧の各項目のうち、`name` が `BetterE-class` か `BetterDuet` にちょうど一致し（大文字と小文字も区別する）、かつ `enabled` が `true` のものを、その元の拡張機能が有効になっている印とする。どちらの名前も、元の拡張機能の `manifest.json` の `name` のとおりである
- 拡張機能の `id`、`version`、インストールの経路（`installType`）は見ない
- 同じ名前の項目が複数あるときは、1つでも `enabled` が `true` なら有効とする。元の拡張機能とは関係のない拡張機能が同じ名前を持っていても、名前が一致すれば元の拡張機能とみなす。名前の一致を印として受け入れ、それ以上は見分けない。利用者がその拡張機能を無効にすれば、Deffica は動き出す
- 名前を書き換えた元の拡張機能は見つけられない。これも受け入れる

調べる時点:

- Service Worker が起動するたびに（`chrome.runtime.onInstalled`、`chrome.runtime.onStartup` を含む）、`chrome.management.getAll()` で一覧を読む
- `chrome.management.onEnabled`、`onDisabled`、`onInstalled`、`onUninstalled` を受け、どれが届いても一覧を読み直す。`onUninstalled` には拡張機能の ID しか届かないので、届いた内容から判断せず、毎回 `getAll()` の結果から決め直す
- コンテンツスクリプトと設定画面は `chrome.management` を呼ばない。下の保存した結果だけを読む

結果の保存:

- 結果は、`chrome.storage.local` のキー `deffica:base:coex` に置く（BASE-002 の土台のキー）。値は `{ "betterDuet": <状態>, "betterEclass": <状態> }` の形で、`<状態>` は `"enabled"`（有効）、`"absent"`（ない、または無効）、`"unknown"`（不明）のどれかにする。拡張機能の名前と ID、一覧のほかの項目は保存しない（G-1）
- 結果が前と変わったときだけ書く。ルールセットは、結果が変わったときに BASE-006 の表のとおりに合わせる
- 保存した値が上の形でないとき（オブジェクトでない、項目がない、状態が3つのどれでもない）は、その項目を `"unknown"` として読む
- `deffica:base:coex` の書き込みに失敗したときは、追加の処理をしない。前の値が残るので、次に検知して書けるまで、ルールセットは前の値で決まる。前の値の `betterDuet` が `"absent"` のままだと、BetterDuet が有効でも `duet_guard` が有効のままになることがある

検知できなかったとき:

- `chrome.management.getAll()` が失敗するか例外を投げたら、両方の状態を `"unknown"` にする
- DUET では、`"unknown"` を「BetterDuet があるかもしれない」として、`"enabled"` と同じく DUET の機能と `duet_guard` を止める（COEX-002）。DUET は Deffica を入れていないときと同じ動きになる（G-2）。2つの送信の列が DUET に送るとセッションが壊れるので、分からないときは止める側に倒す
- e-class では、`"unknown"` を「BetterE-class はない」として扱い、Deffica の e-class の機能を動かし続ける。`eclass_headers` も有効のままにする
- 次に Service Worker が起動するか、`chrome.management` の出来事が届いたときに、読み直す
- コンテンツスクリプトと着地ページの係が読んだときに `deffica:base:coex` がない（Deffica を入れた直後で、まだ書かれていない）ときは、書かれるまで最大5秒待つ。5秒たっても書かれなければ、両方を `"unknown"` として扱う。読み出しに失敗したときも `"unknown"` として扱う

検知するまでの間:

- Deffica を入れた直後、更新した直後、再読み込みした直後は、`manifest.json` の初期値のとおり `duet_guard` が有効になっている（BASE-004）。Service Worker が最初の結果を書くまでの短い間は、BetterDuet の遮断ルールと `duet_guard` の両方が有効になる。この間に DUET への GET をどちらのルールが付け替えるかは、Q-COEX-2 の実験で確かめる（まだ確かめていない）
- この要件と COEX-002 は、どちらのルールが使われても成り立つように決める。BetterDuet の着地ページが受け取ったら、Deffica は何もしない。Deffica の着地ページが受け取ったら、着地ページの係は `deffica:base:coex` を読み（なければ上のとおり待ち）、BetterDuet が `"enabled"` か `"unknown"` なら、DUET に何も送らずに COEX-002 のとおりお知らせを出す
- Chrome の説明では、`updateEnabledRulesets` で変えたルールセットの状態は、ブラウザを再起動しても保たれ、拡張機能を更新すると `manifest.json` の初期値に戻る。そのため、この間が生じるのは、主に Deffica を入れた直後、更新した直後、再読み込みした直後である（Chrome の説明による。実機では確かめていない）

受け入れ条件:
- Service Worker のテストで、`getAll()` が `{ name: "BetterDuet", enabled: true }` を含む一覧を返すと、`deffica:base:coex` の `betterDuet` が `"enabled"`、`betterEclass` が `"absent"` になる
- 同じテストで、`{ name: "BetterDuet", enabled: false }`、`{ name: "betterduet", enabled: true }`、`{ name: "BetterDuet (fork)", enabled: true }` だけを含む一覧では、`betterDuet` は `"absent"` になる
- 同じテストで、`name` が `BetterDuet` の項目が2つあり、片方が `enabled: false`、もう片方が `enabled: true` なら、`betterDuet` は `"enabled"` になる
- 同じテストで、`name` と `enabled` が同じで `id` だけが違う2通りの一覧を渡すと、結果は同じになる
- 同じテストで、`getAll()` が失敗すると、両方が `"unknown"` になり、`duet_guard` を無効にする呼び出しが起き、`eclass_headers` を無効にする呼び出しは起きない
- 同じテストで、`chrome.management.onUninstalled` に ID だけを渡すと、`getAll()` が呼ばれ、その結果で `deffica:base:coex` が決め直される。`onEnabled`、`onDisabled`、`onInstalled` でも、`getAll()` が呼ばれる
- コンテンツスクリプトのテストで、`deffica:base:coex` がない状態で読み込み、3秒後にキーを書くと、書いた値で動きが決まる。5秒たっても書かないと、両方を `"unknown"` として扱う
- `extension/` のコードを検索すると、`chrome.management` を呼ぶのは Service Worker が読み込むファイルだけで、拡張機能の ID（`a` から `p` の32文字）を書いた箇所がない
- Chrome に BetterDuet を GitHub の zip から「パッケージ化されていない拡張機能」として読み込み、Deffica と両方を有効にすると、Deffica の Service Worker の DevTools で `chrome.storage.local.get("deffica:base:coex")` の `betterDuet` が `"enabled"` になる。BetterDuet を `chrome://extensions` で無効にすると、`"absent"` に変わる。BetterE-class でも同じになる

確認方法: `node --test tests/*.test.js`（`tests/coex.test.js`、`tests/coex-reader.test.js`、`tests/service-worker.test.js`）と、次の手動確認。2026-12-11 に、メンテナーの依頼でエージェントが、使い捨てのプロファイルの Chrome 158（158.0.8127.109）に拡張機能を読み込んで確認した。BetterDuet v0.4.0 と BetterE-class v1.8.4 は、各リポジトリのタグから取り出したものを読み込み、`chrome://extensions` のスイッチで切り替えた。値は Deffica の Service Worker で `chrome.storage.local.get("deffica:base:coex")` と `getEnabledRulesets()` を実行して読んだ。
- 両方オフ: `betterDuet`、`betterEclass` とも `absent`、ルールセットは `duet_guard` と `eclass_headers`
- BetterDuet をオン: `betterDuet` が `enabled`、`eclass_headers` だけ。そのまま Deffica を再読み込みしても同じ。オフに戻すと `absent`、両方
- BetterE-class をオン: `betterEclass` が `enabled`、`duet_guard` だけ。オフに戻すと `absent`、両方
- BetterDuet が有効な状態で Deffica を新しく読み込んでも、`enabled` と `eclass_headers` だけになった
- `chrome://extensions` に、Deffica の manifest のエラーと実行時のエラーはなかった
- 7番目の条件（3秒と5秒）は、この時点では `readCoex` だけで確かめた。段階 3b で E1 の行（`base/coex-reader.js`、`eclass/utils/settings.js`）を `manifest.json` に足し、コンテンツスクリプトの環境でもう一度確かめた
  - テスト：`tests/manifest.test.js`「COEX-001: the E1 scripts load in one content-script context and the reader waits for a later write」
  - 手動確認：2026-12-13 に、メンテナーの指示でエージェントが、Chrome 158（158.0.8127.109）の使い捨てのプロファイル（画面なし）にバージョン 0.1.0（コミット e2a8782）を読み込み、e-class のページの「Deffica」のコンテンツスクリプトの環境で確かめた。`DefficaEclass.settings.getSettings` と `DefficaCoexReader.readCoex` は関数で、`readCoex()` は保存された値（両方 `absent`）を返した。キーを消して3秒後に書くと、書いた値が返った（3149 ミリ秒）。書かないと、前面のタブでは 5009 ミリ秒で両方 `unknown` になった（背面のタブでは 6002 ミリ秒。背面のタブのタイマーは1秒単位に丸められる）
  - 書いた値で e-class の機能の動きが決まることは、その値を読むスクリプトを足す段階 5a と 5d で確かめる（COEX-003 のコンテンツスクリプトのテスト）
  - 段階 5a では、テスト `tests/eclass-coex.test.js` と、2026-12-19 の実機の確認（BetterE-class と Deffica の両方を有効にすると、トップページとコースページに Deffica の部品が1つも出なかった）で確かめた。5d の分（`"unknown"` のとき帯が出ないこと）は、テスト `tests/eclass-notice.test.js`「COEX-003: with absent, unknown or no stored result there is no banner」で確かめた。実際の Chrome では未確認である
  - E1 が実際の e-class のフレームの中でも動くことは、未確認である（段階 3b の実装計画の未決の点 14。フレームを持つ、ログインした e-class のページがなかった）。テストが確かめるのは、manifest の行が全フレーム（`all_frames`）の指定を持つことまでである（`tests/manifest.test.js`「ECORE-001: the e-class settings row comes first and runs in every frame at document_start」）

### COEX-002 BetterDuet が有効な間は、Deffica の DUET の機能を止める

- 状態: Implemented
- 優先度: 必須

`deffica:base:coex` の `betterDuet` が `"enabled"` か `"unknown"` の間（以下、DUET を止めている間）、Deffica は DUET の画面に何もせず、DUET に何も送りません。2つの拡張機能が別々の送信の列から DUET に送ると、DUET のセッションが壊れるためです（Q-COEX-3 の方向）。利用者には、お知らせ帯と設定画面で知らせます。

この要件は、DUET を止めている間、DUET の CORE-004 の判断の表（送信元のタブと操作の種類で、送る、書き換えて送る、送らない、を選ぶ表）と、DUET の SET-003（`protection` がオフのときの動き。着地ページの係は設定にかかわらず動く、を含む）より上に立つ規則です。止めている間は、送信係、画面の見張り、早期フック、着地ページの係は、それらの要件より先にこの要件で判断します。DUET の仕様からこの要件への参照は、DUET の仕様の側で足します。

止めるもの:

- ルールセット：`duet_guard` を無効にする。いつ合わせるか、設定の見張りと起動時の処理より優先することは BASE-006 が決める
- 送信係：止めている間は、DUET に何も送らない（`fetch` も、タブでの送信も）。止め始めたときに送信の途中だったものは、すでに DUET に届いているので取り消さない
- 送信係の記録：止め始めたとき、`chrome.storage.session` にある DUET の記録（DUET の CORE-001、CORE-008）のうち、最新の画面（画面 ID、タブ、フォームの型）だけを消す。止めている間に BetterDuet が DUET の現在の画面を動かすので、この記録は古くなり、あとでこの記録の型で送ると、古い画面からの POST になるためである
  - 画面を記録するたびに増える番号（画面が最新かどうかを見分ける番号。BetterDuet の `gen`）は、戻さずに増やし続ける。戻すと、止める前に読み込まれた画面の番号が、戻したあとの新しい最新の画面の番号と一致し、古い画面から送ってしまうためである
  - ログアウトした状態（DUET の TAB-005）は消さずに残す。消すと、ログアウトした利用者を DUET の GUARD-003 が勝手に入り直させるためである
  - 止め始めたときの番号（以下、止めた時点の番号）を覚えておく。この番号以下の画面、つまり止める前に読み込まれた画面は、止めている間も、戻したあと（COEX-004）も、最新の画面として扱わない
  - 止めた時点の番号と、下の1回だけの受け渡しの記録（渡してよい画面の番号と、もう渡したかどうか）は、番号とログアウトした状態と同じ `chrome.storage.session` の DUET の記録に置く。Service Worker のメモリだけに置かない。止めている間に Service Worker が止まって起動し直すと、メモリの値は消え、1回だけの受け渡しをもう一度許したり、戻したあとに止める前の画面を普通の古いタブとして扱い、DUET の CORE-004 のとおり共通の操作を書き換えて送ったりするためである。止めた時点の番号は、次にまた止め始めるときに書き直す。1回だけの受け渡しの記録は、戻したとき（COEX-004）に、もう渡したものとして扱う
- 止める前に読み込まれた画面（Deffica の早期フックだけが入っている画面。BetterDuet のコンテンツスクリプトは、すでに開いているタブには入らない）から送信が回ってきたとき、送信係は次のように決める
  - 止め始めた時点で最新のタブだった画面だけが、送信を1回だけ DUET に渡せる。止め始めたときに送信の途中だった場合は、どの画面にも渡させない。送信係はこの1回を記録し、同じ画面の2回目の送信には渡させない。渡す方法は、下の「DUET に渡す方法」のとおり
  - それ以外の送信（止め始めた時点で古いタブだった画面からの送信、2回目の送信、止め始めたときに送信の途中だった場合のすべての送信）は、送らずに取り消し、その画面に NOTICE-COEX-4 の帯を出す。古い画面から送ると、DUET の現在の画面と合わず、すべてのタブがログアウトするためである（DUET の platform.md）
  - 待たせていた送信を、まとめて DUET に渡すことはしない。渡すのは上の1回だけで、ほかは取り消す
  - 渡してよい画面の番号は、止め始めたとき（BetterDuet が有効だと検知したとき）の最新の画面の記録の番号（BetterDuet の `latest.gen`）にする。止め始めたときに最新の画面の記録がなければ、どの画面にも渡させない
  - 渡してよいかの確かめと、もう渡したという記録は、DUET の CORE-003 の1つずつ順に送る経路の中で、1つの手順として続けて行う。もう渡したという記録は、DUET に渡させる前に `chrome.storage.session` に書き終える。ほぼ同時に2つの送信が回ってきても、先に受け付けた1つだけが確かめを通り、次の送信は記録を書き終えてから確かめるので、両方が通ることはない
  - この1回だけの受け渡しは、DUET の CORE-003 の列の中の1つの仕事として扱い、もう渡したという記録を `chrome.storage.session` に書き終え、その画面に DUET へ渡すよう知らせた時点で終わる。DUET の CORE-001 の画面の記録も、CORE-003 の30秒の待ちも待たない。止めている間、送信係は画面を記録しないので、記録を待つと、列のあとの送信がどれも30秒ずつ止まるためである
  - 止め始めたときにログアウトした状態（DUET の TAB-005。BetterDuet の `loggedOut`）なら、どの画面にも渡させない。止め始めた時点で最新のタブだった画面からの送信も取り消し、DUET の TAB-005 と同じく NOTICE-TAB-2 の帯を出す。ほかの画面からの送信も、NOTICE-COEX-4 ではなく NOTICE-TAB-2 を出す。止めている間に読み込まれた画面のログアウトは Deffica に届かない（下の「止めている間に読み込まれた画面」、Q-COEX-4）。止める前に読み込まれた画面で止めている間にログアウトしたときは、送信係に届くので、DUET の TAB-005 のとおり記録し、そのあとはどの画面にも渡させずに NOTICE-TAB-2 の帯を出す（Q-COEX-6）
  - 残るおそれ：止め始めてから利用者がその画面で操作するまでの間に、BetterDuet が別のタブで DUET の現在の画面を動かしていると、最新のタブだった画面から渡した1回も、古い画面からの送信になり、DUET からログアウトする。Deffica はこれを知る手段を持たないので、このおそれは受け入れる
- 止める前に読み込まれた画面の「戻る」（DUET の BACK-002）と、帯の「この画面を開き直す」（DUET の TAB-002）：送信係は DUET に何も送らず、その画面に NOTICE-COEX-4 の帯を出す。ログアウトした状態なら NOTICE-TAB-2 を出す（Q-COEX-5）
- 止めている間に読み込まれた画面：画面の見張りと早期フックは、DUET の SET-003 で `protection` がオフのときと同じく、送信係に何も知らせず、早期フックを止め（`hook:disable`）、DUET 自身の `popstate` の処理を登録し直す。SET-003 と違い、ログアウトの XHR も送信係に知らせない。`back` と `links` の働き（BACK-001〜004、LINK-001／002）も行わない
  - 残るおそれ：この画面では Deffica の早期フックが止まっているので、DUET 自身の送信はそのまま DUET に届く。BetterDuet が無効になったあと（COEX-004）、この画面に残った BetterDuet の部品も働かなくなると、ほかのタブで画面を移ったあとに古くなったこの画面から送れば、古い画面からの POST になり、DUET からログアウトする。これは Deffica を入れていないときの DUET と同じ動き（G-2）で、Deffica は防がない（「確かめていないこと」）
  - この画面のログアウトは送信係に届かないので、Deffica のログアウトした状態は変わらない。戻したあとの入り直しは、COEX-004 が限る（Q-COEX-4 の決定）
- 画面ごとに、読み込んだ時点の `deffica:base:coex` で決める。読み終えるまでは、DUET の SET-003 と同じく送信の判断を待つ。止めると決まったら、待たせた送信のうち最初の1つだけを、下の方法で DUET に渡し、残りは取り消す。この画面は止めている間の POST の応答で、読み込んだ時点の DUET の現在の画面である
- DUET に渡す方法：早期フックは、自分を入れたときに取っておいた関数を呼ぶ。取っておくのは、差し替える直前の `HTMLFormElement.prototype.submit`、`HTMLFormElement.prototype.requestSubmit` と、`submit`、`popstate` の受け口を登録する関数である。ブラウザ本来の関数を新しく取り出して呼ぶことはしない。2つの拡張機能の早期フックは、MAIN world で読み込まれた順に重ねて差し替えるので、取っておいた関数を通せば、もう片方の拡張機能の早期フックもその送信を受け取れる。早期フックを止める（`hook:disable`）ときは、`HTMLFormElement.prototype.submit`、`HTMLFormElement.prototype.requestSubmit`、`window.addEventListener` に今入っている関数が Deffica 自身の差し替えた関数であるときだけ、取っておいた関数を書き戻す。ほかの関数に替わっていれば（Deffica のあとで、もう片方の拡張機能の早期フックが差し替えた場合）、書き戻さず、Deffica の差し替えた関数が呼ばれたら、何もせずに取っておいた関数へそのまま渡す。MAIN world でどちらの早期フックが先に読み込まれるかは決まっていないので、書き戻すと、あとから入ったもう片方の拡張機能の差し替えを外してしまうためである
- 着地ページの係：画面を開き直さない。この要件が DUET の SET-003 より上に立つので、「着地ページの係は設定にかかわらず動く」は、止めている間は当てはまらない。ページの中央に、下のお知らせを表示する
- Deffica が `manifest.json` で差し込む CSS は、Deffica の部品の名前（`dfd-` で始まるクラス、ID、`data-dfd-` 属性と、着地ページの `deffica-landing`）を条件にした指定だけにする。止めている間も CSS は差し込まれるが、Deffica が部品を足さなければ DUET の画面に当たらない
- 保存した設定の値（`deffica:duet:settings`）は書き換えない（BASE-006）

知らせ方:

- DUET の画面を読み込むたびに、DUET の NOTICE-001 のお知らせ帯（要素の ID `dfd-notice`）を `#contents` の先頭に出す。文言は、`betterDuet` が `"enabled"` なら NOTICE-COEX-1、`"unknown"` なら NOTICE-COEX-3（COEX-005）。見出しと見た目は DUET の NOTICE-002 のとおり。`#contents` がなければ帯を出さない（G-2）
- 着地ページでは、同じ文言をページの中央に出す
- 設定画面（UI-001）で「DUET」の下のカテゴリを開くと、右の列のスイッチの一覧の上に、同じ文言を1つ出す。スイッチは切り替えられ、`deffica:duet:settings` に保存される。保存した値は、止めるのをやめたときから効く

受け入れ条件:
- Chrome で BetterDuet と Deffica を両方有効にし、SSO ポータルから DUET を開いてサイドメニューで「お知らせ」に移ると、`#contents` の先頭に NOTICE-COEX-1 の帯が1つだけ出る
- 同じ状態で、Deffica の Service Worker の DevTools のネットワークに、DUET への要求が1つもない。`chrome.storage.session` に DUET の最新の画面の記録がなく、DUET のタブの `sessionStorage` の `deffica:duet:tab` が、画面を移っても書き換わらない
- 同じ状態で、Deffica の設定画面の「DUET」の下の「リンク」を開くと、スイッチの上に NOTICE-COEX-1 の文が出る。`links` のスイッチを切り替えると `deffica:duet:settings` が変わり、DUET のタブは再読み込みされない
- コンテンツスクリプトのテストで、`deffica:base:coex` の `betterDuet` を `"unknown"` にして DUET の画面を読み込むと、早期フックに `hook:disable` が送られ、送信係へのメッセージは1つも送られず、NOTICE-COEX-3 の帯が出る
- 同じテストで、`betterDuet` を `"enabled"` にして、読み終える前に DUET の送信を2回起こすと、送信係には回らず、最初の1回だけが早期フックの取っておいた関数に渡り、2回目は取り消される
- 早期フックのテストで、Deffica の早期フックより先に、別の拡張機能に見立てた関数で `HTMLFormElement.prototype.submit` を差し替えておく。Deffica が送信を DUET に渡すと、その見立てた関数が1回呼ばれる。`hook:disable` のあとも、`HTMLFormElement.prototype.submit` はその見立てた関数に戻る
- 同じテストで、順を逆にし、Deffica の早期フックを入れたあとに、見立てた関数で `HTMLFormElement.prototype.submit` と `window.addEventListener` を差し替える。`hook:disable` のあとも、`HTMLFormElement.prototype.submit` と `window.addEventListener` は見立てた関数のままで、Deffica は書き戻さない。その状態でフォームを送信すると、見立てた関数が1回呼ばれ、続けて Deffica の取っておいた関数（ブラウザ本来の関数）が1回呼ばれ、Deffica は送信を止めない
- 送信係のテストで、番号が 5 の最新の画面と、ログアウトしていない状態を記録しておき、`betterDuet` を `"absent"` から `"enabled"` に変える。最新の画面（画面 ID、タブ、フォームの型）は消え、番号は 5 のまま残り、ログアウトした状態も変わらない。次に記録する画面の番号は 6 になる
- 同じテストで、タブ A（番号 5、止め始めた時点で最新）とタブ B（番号 4）を用意し、`betterDuet` を `"enabled"` にしてから、タブ B の送信を回すと、送信係は取り消しを返し、タブ B に NOTICE-COEX-4 が出る。タブ A の送信を回すと1回だけ DUET に渡させ、タブ A の2回目の送信には取り消しを返す。どの場合も、送信係の `fetch` も、タブでの送信も起きない
- 同じテストで、送信の途中に `betterDuet` を `"enabled"` に変えると、タブ A の送信にも取り消しを返す
- 同じテストで、`betterDuet` を `"enabled"` にしてタブ A の送信を1回渡させたあと、Service Worker のメモリを捨てて起動し直した状態にする（`chrome.storage.session` の値だけを残す）。タブ A の次の送信には取り消しを返す。`chrome.storage.session` の DUET の記録に、止めた時点の番号 5 と、もう渡したことが残っている
- 同じテストで、`betterDuet` を `"enabled"` にしたあと、タブ A に渡させる前に Service Worker を起動し直した状態にしても、タブ A の最初の送信は1回だけ渡させ、タブ B の送信には取り消しを返す
- 同じテストで、最新の画面の記録がない状態（ログアウトしていない）で `betterDuet` を `"enabled"` にすると、どのタブの最初の送信にも取り消しを返し、その画面に NOTICE-COEX-4 が出る。DUET に渡させる送信は1つもない
- 同じテストで、`betterDuet` を `"enabled"` にしたあと、タブ A の送信を2つ、1つ目の確かめが終わる前に2つ目を回す。DUET に渡させるのは1つだけで、もう1つには取り消しを返す。渡させる前に、`chrome.storage.session` の DUET の記録に、もう渡したことが書かれている
- 同じテストで、ログアウトした状態と、番号 5 のタブ A を最新の画面として記録しておき、`betterDuet` を `"enabled"` にする。タブ A の送信を回すと取り消しを返し、タブ A に NOTICE-TAB-2 が出る。タブ B の送信にも取り消しを返し、NOTICE-TAB-2 が出る。DUET に渡させる送信は1つもない
- 同じテストで、ログアウトした状態で、最新の画面の記録がない状態（DUET の CORE-006 のとおり、ログアウトすると最新の画面の記録は消える）にしてから、`betterDuet` を `"enabled"` にする。タブ A とタブ B のどの送信にも取り消しを返し、どちらにも NOTICE-COEX-4 ではなく NOTICE-TAB-2 が出る。DUET に渡させる送信は1つもない
- 同じテストで、`betterDuet` を `"enabled"` にしてタブ A の送信を1回渡させると、その仕事は、もう渡したことを `chrome.storage.session` に書き、タブ A に渡すよう知らせた時点で終わる。続けて回したタブ B の送信には、画面の記録を待たず、30秒の待ちもなく、すぐに取り消しを返す
- 同じテストで、`betterDuet` を `"enabled"` にしたあと、タブ A の画面から「戻る」と「この画面を開き直す」の要求を回すと、どちらにも NOTICE-COEX-4 を返し、送信係の `fetch` も、タブでの送信も起きない
- 同じテストで、`betterDuet` を `"enabled"` にしたあと、タブ A の画面からログアウトの知らせを回すと、ログアウトした状態になり、続けて回したタブ A の送信には取り消しを返して NOTICE-TAB-2 が出る
- `betterDuet` が `"enabled"` の状態で、アドレスバーから `https://duet.doshisha.ac.jp/deffica-landing` を開くと、着地ページの中央に NOTICE-COEX-1 が出て、Deffica の Service Worker から DUET への要求は起きない
- テストで、Deffica の DUET 用の CSS のすべてのセレクターが、`dfd-` か `deffica-landing` を含む

確認方法: `node --test tests/*.test.js`（`tests/duet-content.test.js`、`tests/background.test.js`、`tests/early-hook.test.js`、`tests/links.test.js`、`tests/popup.test.js`、`tests/manifest.test.js`）。実機：2026-12-14 に、Univ の Chrome 158 で BetterDuet と Deffica（コミット 2468645）を両方有効にして確かめた。SSO ポータルから DUET を開いて「お知らせ」と「登録科目一覧」に移ると、`#contents` の先頭に NOTICE-COEX-1 の帯が1つだけ出た（`role="alert"`）。`deffica:base:coex` の `betterDuet` は `"enabled"`、`duet_guard` は無効で、`chrome.storage.session` に最新の画面の記録はなく、DUET のタブの `deffica:duet:tab` は書かれなかった。Service Worker の DevTools で `performance.getEntriesByType("resource")` を読むと 0 件だった（ネットワークの画面は見ていない）。設定画面の「DUET」の「リンク」ではスイッチの上に NOTICE-COEX-1 の文が出て、`links` の切り替えは `deffica:duet:settings` に反映され、DUET のタブは再読み込みされなかった。`/deffica-landing` を開くと、横の中央に NOTICE-COEX-1 が出た（縦方向の位置と、このときの Service Worker からの要求は記録していないので未確認）。

### COEX-003 BetterE-class が有効な間は、Deffica の e-class の機能を止める

- 状態: Accepted
- 優先度: 必須

`deffica:base:coex` の `betterEclass` が `"enabled"` の間（以下、e-class を止めている間）、Deffica は e-class の機能をすべて止めます（Q-COEX-3 の決定、選択肢 B）。ルールセット `eclass_headers` も無効にし、Deffica の e-class の動きは何も残しません。`"unknown"` のときは止めません（COEX-001）。

止めるもの:

- ルールセット：`eclass_headers` を無効にする。いつ合わせるかは BASE-006 が決める
- 止めている間に読み込まれたページ（フレームの中を含む）では、Deffica の e-class のコンテンツスクリプトはどれも何もしない。部品を足さない、ページの見た目を変えない（ダークモードを含む）、ページの関数を差し替えない（メッセージをタブで開く機能を含む）、e-class に要求を送らない（締め切りの一覧の取得を含む）、`deffica:eclass:` のキーを書かない、Service Worker にメッセージを送らない
- ページごとに、読み込んだ時点の `deffica:base:coex` で決める。読み終えるまでは何もしない。ダークモードのようにページの読み込みの早い時点で動く機能も、読み終えてから動き出す
- 止める前に読み込まれたページは、次に読み込まれるまで、読み込んだ時点の動きのままにする。e-class は DUET と違い、2つが同時に送ってもセッションは壊れないためである
- 止めている間は、設定画面で e-class の設定を変えても、e-class のタブを再読み込みせず、`eclass:darkModeSettingChanged` などのメッセージも送らない（UI-003 の例外）。止めている間に読み込まれたページは、届いたメッセージを無視する
- Deffica が `manifest.json` で差し込む CSS は、Deffica の部品の名前（`dfe-` で始まるクラス、ID、`data-dfe-` 属性）を条件にした指定だけにする。e-class 自身の要素に当てる指定も、Deffica が `html` などに付けた `dfe-` のクラスを条件にする。止めている間も CSS は差し込まれるが、Deffica が名前を付けなければ e-class のページに当たらない
- 保存した設定の値（`deffica:eclass:settings`）と画面の状態（`deffica:eclass:ui:`）は書き換えない（BASE-006）

知らせ方:

- e-class のお知らせ帯は、e-class の仕様にまだない。ここでは最低限だけを決め、見た目は e-class の仕様が決める
  - いちばん上のページ（フレームの中ではないページ）の `body` の先頭に、帯を1つだけ出す。フレームの中のページには出さない。いちばん上のページに `body` がなければ（フレームセットのページなど）出さない（G-2）
  - 帯の要素の ID は `dfe-notice`、クラス名と CSS 変数は `dfe-`、`--dfe-` で始める（BASE-003）
  - 見出しは「Deffica からのお知らせ」、本文は NOTICE-COEX-2（COEX-005）。`role="status"` を持たせる
  - 帯は右端の「×」で閉じられ、「×」は `<button>` でキーボードで押せる。閉じなくても、次にページを読み込めば消える
  - 帯は e-class の操作を隠さない
- 設定画面（UI-001）で「e-class」の下のカテゴリを開くと、右の列のスイッチの一覧の上に NOTICE-COEX-2 を1つ出す。スイッチは切り替えられ、`deffica:eclass:settings` に保存される

受け入れ条件:
- Chrome で BetterE-class と Deffica を両方有効にし、e-class のトップページを開くと、`body` の先頭に ID が `dfe-notice` の帯が1つだけあり、NOTICE-COEX-2 の文が出る。DevTools で調べると、`dfe-` で始まる名前を持つ要素は、この帯とその中の要素だけである
- 同じ状態で、Deffica の Service Worker の DevTools で `chrome.declarativeNetRequest.getEnabledRulesets()` の結果に `eclass_headers` が入らない
- 同じ状態で、Deffica の設定画面でダークモードをオンにしてから e-class のトップページを開き直すと、ページは Deffica によって暗くならない。e-class のタブは、スイッチを切り替えたときに再読み込みされない
- 同じ状態で e-class のトップページを開いたとき、DevTools のネットワークで、Deffica のスクリプトが始めた要求が1つもない
- 同じ状態で、教材のページ（いちばん上のページがフレームセットで、`body` を持たないページ）を開くと、帯はいちばん上のページにも、その中のどのフレームにも出ない（G-2）
- 帯の「×」に Tab キーで移り、Enter キーを押すと、帯が消える
- コンテンツスクリプトのテストで、`betterEclass` を `"unknown"` にして e-class のページを読み込むと、Deffica の e-class の機能は動き、帯は出ない
- テストで、Deffica の e-class 用の CSS のすべてのセレクターが `dfe-` を含む

確認方法: （`Accepted` のまま。段階 5d の実際の Chrome の確認が残る）段階 5a の分は、次のとおり。

- テスト（`tests/eclass-coex.test.js`）：「COEX-003: with BetterE-class enabled no 5a script touches the page, storage or listeners」、「COEX-003: with unknown the e-class features run」、「COEX-003: a dark mode message before the read is done is not applied」
- テスト（`tests/manifest.test.js`）：「COEX-003: every selector of the e-class styles contains dfe-」、「COEX-003: every script a top page receives runs in one context」
- 実際の e-class（2026-12-19、Chrome 159、コミット cba22d3）：BetterE-class と Deffica の両方を有効にすると、トップページとコースページに `dfe-` の付いた要素は1つも出ず、BetterE-class は動いた。保存のキーが増えないことは、3つのキーがそれまでの確認で作られていたため、確かめていない

段階 5b の分は、次のとおり。

- テスト（`tests/eclass-coex.test.js`）：「COEX-003: with BetterE-class enabled no 5b script touches the page, storage or listeners」、「COEX-003: with unknown the 5b features run on the same pages」
- テスト（`tests/manifest.test.js`）：「COEX-003: every script the frames of a quiz and a textbook receive runs in one context each」
- 実際の e-class（2026-12-20、コミット 14bb8cb）：BetterE-class と Deffica の両方を有効にすると、受信箱と提出済みレポートの一覧に `dfe-` の付いた要素は1つも出ず、「すべて既読にする」は BetterE-class のものだけだった。小テストと教材のフレームは確かめていない

段階 5c の分は、次のとおり（`Accepted` のまま。段階 5d の分が残る）。

- テスト（`tests/eclass-coex.test.js`）：「COEX-003: with BetterE-class enabled no 5c script touches the page, storage or listeners」、「COEX-003: with unknown the 5c features run on the same pages」
- 実際の e-class（2026-12-22、コミット 6fda2a0）：BetterE-class v1.8.4 と Deffica の両方を有効にすると、トップページと動画の教材に `dfe-` の付いた要素は1つも出ず、BetterE-class のフッターと保存のボタンは出た。締切のリクエストは、知らせがないのでどちらからもなく、「科目ごとに1回だけ」は確かめていない

段階 5d のテストの分は、次のとおり（`Accepted` のまま。条件4の実際の Chrome の確認が残る）。

- テスト（`tests/eclass-notice.test.js`）：「COEX-003, COEX-005: while BetterE-class is enabled the banner opens the body with the exact texts」、「COEX-003: with absent, unknown or no stored result there is no banner」、「COEX-003: no banner on a frameset page or in any frame, even when the script runs there」、「COEX-003: a page without a body gets no banner and no error」、「COEX-003: running the script twice leaves one banner」、「COEX-003, ECORE-007: the close control is a focusable button that removes the banner」
- テスト（`tests/manifest.test.js`）：「COEX-003: the banner row covers every e-class page and only top pages」、「COEX-003: every script a top page receives runs in one context」（`betterEclass` が `"enabled"` なら、`dfe-` の名前を持つ要素は帯とその中だけで、リクエスト、保存、メッセージの送信がないことを足した）
- テスト（`tests/eclass-coex.test.js`）：「COEX-003: the banner leaves only the click listener of its close control behind」。段階 5a〜5c の「with BetterE-class enabled no … script touches the page, storage or listeners」の3件には、ページの関数（`window`、`document`、要素、動画の要素のもの）を差し替えないことの確認を足した
- 実際の e-class（2026-12-22、Chrome 159、コミット abcf6e9。BetterE-class と BetterDuet と Deffica を有効）：トップページとコースページに、`body` の先頭の帯が1つだけ出て、`dfe-` の名前を持つ要素は帯とその中だけだった（条件1）。設定画面でダークモードをオンにしても、e-class のタブは再読み込みされず（タブに付けた目印が残り、読み込みの時刻も同じ）、開き直したトップページに `dark` を含むクラスも `dfe-` の要素（帯を除く）もなかった。そのあと設定を元に戻した（条件3）。教材を開くと、いちばん上のフレームセット（`show_frame.php`、`body` を持たない）にも、その中の2つのフレームにも、帯も `dfe-` の要素もなかった（条件5。確かめた教材は1つだけ）。Tab キーで「×」に移り、Enter キーで帯が消えた（条件6）
- 実際の Chrome（2026-12-22、コミット 1d684bd）：Deffica の Service Worker の DevTools のコンソールで、BetterE-class を有効にすると `getEnabledRulesets()` が `["duet_guard"]` になり、`eclass_headers` が入らなかった（条件2）。BetterE-class を無効に戻すと `eclass_headers` が戻った
- 未確認（実際の Chrome）：Deffica のスクリプトが始めたリクエストがないこと（条件4）。ページに足されたリソースの一覧に拡張機能のものがないことだけを見た。BetterE-class にも同じ機能があり、ネットワークの一覧からは、どちらが始めたリクエストか見分けられない

### COEX-004 元の拡張機能を無効にしたら、止めた機能を戻す

- 状態: Implemented
- 優先度: 必須

元の拡張機能が無効になるか、アンインストールされると、COEX-001 の結果がそのサービスについて `"absent"` に変わります。Deffica は、止めていたそのサービスの機能を戻します。ブラウザの再起動は要りません。

- ルールセット：結果が変わったら、すぐに BASE-006 の表のとおりに合わせる。`duet_guard` は `deffica:duet:settings` の `protection` がオンなら有効にし、オフなら無効のままにする。`eclass_headers` は有効にする
- DUET：Deffica は DUET のタブを再読み込みしない。再読み込みは DUET への GET になり、すべてのタブがログアウトする原因になるためである（DUET の SET-006）。止めている間に読み込まれた画面は、次に画面が移るまで止めたままにする。利用者が次に DUET の画面を移ったとき（その操作は、早期フックを止めた画面なので、COEX-002 の取っておいた関数を通って DUET に届く）、読み込まれた画面から Deffica の DUET の機能が動き出し、その画面を、止めた時点の番号より大きい番号で最新の画面として記録する（DUET の CORE-001）
- 戻したときにまだ開いている、止める前に読み込まれた画面（Deffica の早期フックが入ったままの画面）からの送信は、送らずに取り消し、その画面に NOTICE-TAB-1 の帯を出す（DUET の TAB-002 と同じ扱い）。ログアウトした状態なら、DUET の TAB-005 のとおり NOTICE-TAB-2 を出す（COEX-002 のログアウトした状態の扱いと、下の「逆向きのずれ」と同じ）。共通の操作でも、DUET の CORE-004 のように最新の画面の型に書き換えて送ることはしない。その画面の番号は止めた時点の番号以下なので、最新の画面として扱わず（COEX-002）、止めている間に DUET の現在の画面が動いたかどうかを Deffica は知らないためである。止めている間に1回だけ渡せた画面も、戻したあとは渡せない。帯の「この画面を開き直す」は DUET の TAB-002 のとおり開き直す。最新の画面の記録がないときは、下の入り直しの制限に従う
- 戻したあと、`protection` がオンなら、利用者が自分で DUET のタブを再読み込みしても、`duet_guard` が着地ページに付け替え、着地ページの係が開き直す（DUET の GUARD-001、GUARD-002）。戻したあとにまだ画面を移っていなければ、最新の画面の記録は COEX-002 で消してあり、下の入り直しの制限のとおり、入り直さずに NOTICE-GUARD-3 を出す。ログアウトした状態は COEX-002 で残してあるので、ログアウトしたあとなら、DUET の GUARD-002 のとおり入り直さずに NOTICE-TAB-2 の内容を出す。着地ページで止まっているタブ（`/deffica-landing`）は DUET に存在しないパスなので、再読み込みしても DUET のセッションに影響しない（DUET の platform.md の E-041）。再読み込みすれば開き直される
- 止めている間に読み込まれ、戻したときにまだ開いている画面は、Deffica の早期フックが止まったままで、DUET 自身の送信がそのまま DUET に届く。ほかのタブで画面を移ったあとにその画面から送ると、古い画面からの POST になり、DUET からログアウトする。Deffica を入れていないときの DUET と同じ動き（G-2）で、Deffica は防がない（COEX-002 の「残るおそれ」、「確かめていないこと」）
- 止めている間のログアウトは Deffica に届かないので、戻したときに Deffica のログアウトした状態が実際と合わないことがある。そのまま DUET の GUARD-003 が入り直すと、ログアウトした利用者を勝手に入り直させる（DUET の TAB-005 に反する）。そこで、戻したあとの入り直しを次のように限る（Q-COEX-4 の決定、選択肢 A）
  - DUET を止めるのをやめたとき（`betterDuet` が `"enabled"` か `"unknown"` から `"absent"` に変わったとき）、送信係は、入り直しを控えている印を、`chrome.storage.session` の DUET の記録に書く。止めた時点の番号と同じく、Service Worker のメモリだけには置かない
  - 印がある間は、DUET の GUARD-003 の入り直しをしない。GUARD-003 で入り直す場面（着地ページで画面を開こうとしたときに最新の画面の記録がない、DUET の応答がエラー画面だった、NOTICE-TAB-1 の帯の「この画面を開き直す」を押したときに最新の画面の記録がない）では、DUET に何も送らず、そのタブに NOTICE-GUARD-3 の帯を出す。着地ページでは、同じ内容をページの中央に出す
  - SSO ポータルからの入場（DUET の GUARD-002 の 1）は、利用者が自分で入ろうとした操作なので、この制限の対象にしない。印があっても、DUET の GUARD-002 と GUARD-003 のとおり入り直す
  - 送信係が、止めた時点の番号より大きい番号で新しい画面を記録したとき（DUET の CORE-001）、印を消す。新しい画面を記録できたことは、その時点で DUET のセッションが生きていることを示すので、そのあとは DUET の GUARD-003 のとおり入り直してよい。入場で入り直したときも、入り直したあとに記録した画面で印が消える
  - ログアウトしていなかった利用者も、戻したあと画面を移る前に再読み込みすると、一度 SSO ポータルから開き直すことになる。これは受け入れる
- 逆向きのずれ：止め始めたときにログアウトした状態で、止めている間に利用者が SSO ポータルから DUET に入り直しても、その入場は Deffica に届かないので、戻したあともログアウトした状態（DUET の TAB-005）が残る。戻したあとは、次に SSO ポータルから入場するまで、どの送信にも NOTICE-TAB-2 が出る。DUET には何も送らないので安全で、利用者の手間が SSO ポータルからの入場1回分増えるだけなので、これは受け入れる
- e-class：Deffica は e-class のタブを再読み込みしない。小テストの解答の途中などで、入力した内容が消えるのを避けるためである。e-class のページを次に読み込んだときから、Deffica の e-class の機能が動く。e-class のタブは再読み込みしても問題ないので、すぐに戻したい利用者は自分で再読み込みすればよい。帯の文言（NOTICE-COEX-2）でそれを伝える
- 設定画面：次に開いたときから、止めている旨の文を出さない。開いている間に結果が変わったら、`chrome.storage.onChanged` で受けて、その場で消す
- 保存した設定の値は、止めている間に切り替えたものも含めて、そのまま効く。Deffica は値を書き換えない
- 戻したあとに、元の拡張機能がまた有効になったら、COEX-002、COEX-003 のとおり、また止める

受け入れ条件:
- Service Worker のテストで、`betterDuet` が `"enabled"` の状態から、`getAll()` の結果を BetterDuet が `enabled: false` のものに変えて `onDisabled` を送ると、`betterDuet` が `"absent"` になる。`protection` がオンなら `duet_guard` を有効にする呼び出しが起き、オフなら起きない
- 同じテストで、`getAll()` の結果から BetterE-class の項目を取り除いて `onUninstalled` を送ると、`betterEclass` が `"absent"` になり、`eclass_headers` を有効にする呼び出しが起きる
- 同じテストで、結果が変わったときに、`chrome.tabs.reload` は1回も呼ばれない
- 送信係のテストで、止めた時点の番号を 5 として、`betterDuet` を `"enabled"` から `"absent"` に戻す。番号 5 の画面（止め始めた時点で最新だった画面）と番号 4 の画面からの送信は、画面固有の操作でも共通の操作でも取り消しになり、その画面に NOTICE-TAB-1 が出る。戻したあとに読み込まれた画面は番号 6 で記録され、その画面からの送信は DUET の CORE-004 のとおり送られる
- 同じテストで、止めている間に Service Worker のメモリを捨てて起動し直した状態にしてから（`chrome.storage.session` の値だけを残す）`"absent"` に戻しても、番号 4 と 5 の画面の共通の操作は書き換えて送られず、取り消しになる
- Chrome で BetterDuet と Deffica を両方有効にして、DUET の「お知らせ」に NOTICE-COEX-1 の帯が出ている状態で、`chrome://extensions` で BetterDuet を無効にする。DUET のタブは再読み込みされず、帯もそのまま残る。そのタブでサイドメニューの「ホーム」を押すと、ホームが表示され、帯は出ず、Deffica の Service Worker で `chrome.storage.session` の最新の画面の記録が `FB02001G` になる。続けてそのタブを再読み込みすると、着地ページを通ってホームが開き直される
- Chrome で BetterE-class と Deffica を両方有効にして、e-class のトップページに帯が出ている状態で、`chrome://extensions` で BetterE-class を無効にする。e-class のタブは再読み込みされない。そのタブを再読み込みすると、帯は出ず、Deffica の e-class の機能（締め切りの一覧など）が表示される
- 上の2つの操作のあと、`deffica:duet:settings` と `deffica:eclass:settings` の値は、操作の前と同じである
- 送信係と着地ページの係のテストで、止めた時点の番号を 5、ログアウトしていない状態にして、`betterDuet` を `"enabled"` から `"absent"` に戻すと、`chrome.storage.session` の DUET の記録に入り直しを控えている印が書かれる。`via=portal` のない着地ページで画面を開こうとすると、入り直しの `fetch` は起きず、着地ページに NOTICE-GUARD-3 が出る。番号 4 の画面の NOTICE-TAB-1 の帯の「この画面を開き直す」を押しても、入り直しの `fetch` は起きず、NOTICE-GUARD-3 が出る
- 同じテストで、印がある状態で `via=portal` の着地ページを開くと、DUET の GUARD-002 と GUARD-003 のとおり入り直しの `fetch` が起き、「お知らせ」を開く
- 同じテストで、番号 6 の画面を記録すると印が消える。そのあとに DUET の応答がエラー画面になると、DUET の GUARD-003 のとおり入り直しの `fetch` が起きる
- 同じテストで、印を書いたあとに Service Worker のメモリを捨てて起動し直した状態にしても（`chrome.storage.session` の値だけを残す）、`via=portal` のない着地ページでは入り直しの `fetch` は起きない

確認方法: 段階 5d のテストの分は、次のとおり。

- 条件1〜3：`tests/service-worker.test.js`「COEX-004: disabling BetterDuet restores duet_guard as protection says, and reloads no tab」、「COEX-004: uninstalling BetterE-class restores eclass_headers, and reloads no tab」
- e-class のページ：`tests/eclass-notice.test.js`「COEX-004: a stopped e-class page stays as it is, and the features run from the next load」
- 設定画面：`tests/popup.test.js`「COEX-004: the texts follow the result while the settings screen is open」
- 実際の Chrome（2026-12-22、Chrome 159、コミット abcf6e9）：SSO ポータルから DUET を開き、BetterDuet が有効なまま `#dfd-notice` に NOTICE-COEX-1 が出ている状態で BetterDuet を無効にした。DUET のタブは再読み込みされず（タブに付けた目印が残り、読み込みの時刻も同じ）、帯は残った（条件6の一部。ホームを押して以降は、2026-12-14 に確かめたので、今回は押していない）。e-class のトップページに帯が出ている状態で BetterE-class を無効にしても、タブは再読み込みされず、帯も残った。手で再読み込みすると、帯は出ず、`bec-` の要素は0になり、Deffica の e-class の部品（折りたたみの見出し、ピン留めのボタン、フッターのリンクなど）が出た（条件7）
- 実際の Chrome（2026-12-22、Chrome 159、コミット 1d684bd。BetterE-class と BetterDuet は無効、Deffica は有効で、Deffica の Service Worker の DevTools のコンソールから読んだ）：`getEnabledRulesets()` は `["duet_guard","eclass_headers"]`、`deffica:base:coex` は両方 `"absent"` だった。BetterE-class を有効にすると `["duet_guard"]` と `"enabled"` になり、無効に戻すと `["duet_guard","eclass_headers"]` と `"absent"` に戻った。`deffica:eclass:settings` と `deffica:duet:settings` の値は、有効にする前、有効にした間、無効に戻したあとで、同じだった（条件8）

段階 4 で作った DUET の側のテストは、次のとおり。

- 条件4：`tests/background.test.js`「COEX-004: after the restore, screens from before the stop are blocked, common forms too」
- 条件5：同じファイルの「COEX-004: a restart while stopped still blocks the old screens after the restore」
- 条件9：同じファイルの「COEX-004: the restore holds revivals until a new screen is recorded」、`tests/duet-content.test.js`「COEX-004: a held revival shows GUARD-3 on the landing page and fetches nothing」、「COEX-004: reopen on a TAB-1 bar under the hold fetches nothing」
- 条件10：`tests/background.test.js`「COEX-004: a portal entry revives despite the hold」、`tests/duet-content.test.js`「COEX-004: portal entry under the hold revives」
- 条件11：`tests/background.test.js`「COEX-004: a new screen ends the hold」
- 条件12：同じファイルの「COEX-004: the hold survives a worker restart」

補足（2026-12-13〜14）：DUET の側は段階 4 で実装し、テスト（`tests/duet-content.test.js`、`tests/background.test.js`、`tests/popup.test.js`、`tests/core.test.js`）で確かめた。実機：2026-12-14 に、上の状態から DUET のタブを開いたまま BetterDuet を無効にした。`duet_guard` は有効になり、タブは再読み込みされなかった（そのあとも帯が残っていたかは読んでいない）。そのタブの「ホーム」のリンクを押すとホームが表示されて帯は出ず、最新の画面の記録が `FB02001G`（番号1）になった。続けて再読み込みすると、ホームが開き直され（番号2）、ログアウトしなかった。操作の前後で `deffica:duet:settings` の値は同じだった。

### COEX-005 二重動作を知らせる文言

- 状態: Implemented
- 優先度: 必須

COEX-002 と COEX-003 で出すお知らせの文言です。どの拡張機能を無効にすればよいかを、名前で書きます。NOTICE-COEX-1〜3 は、同じ文言を、ページのお知らせ帯と設定画面の両方で使います。設定画面でも意味が通るよう、「このページ」のように場所によって意味が変わる言葉は使いません。NOTICE-COEX-4 は、操作を取り消した DUET の画面の帯にだけ出します。

| ID | 出す場所 | 種類 | 本文 | ボタン |
|---|---|---|---|---|
| NOTICE-COEX-1 | DUET の画面、着地ページ、設定画面の DUET のカテゴリ | 注意 | BetterDuet が有効になっているため、Deffica の DUET の機能を止めています。2つが同時に動くと DUET からログアウトすることがあるためです。Deffica を使うには、Chrome の拡張機能の管理画面（chrome://extensions）で BetterDuet を無効にしてください。無効にしたあと、DUET の画面を次に移ったときから Deffica が動きます。 | なし |
| NOTICE-COEX-2 | e-class のいちばん上のページ、設定画面の e-class のカテゴリ | 情報（e-class の ECORE-007） | BetterE-class が有効になっているため、Deffica の e-class の機能を止めています。Deffica を使うには、Chrome の拡張機能の管理画面（chrome://extensions）で BetterE-class を無効にしてください。無効にしたあと、e-class のページを開き直すと Deffica が動きます。 | なし |
| NOTICE-COEX-3 | DUET の画面、着地ページ、設定画面の DUET のカテゴリ | 注意 | 拡張機能の一覧を読めなかったため、Deffica の DUET の機能を止めています。DUET は、Deffica を入れていないときと同じ動きになります。BetterDuet が有効なら、Chrome の拡張機能の管理画面（chrome://extensions）で無効にしてください。 | なし |
| NOTICE-COEX-4 | 止める前に読み込まれ、操作（送信、戻る、開き直し）を取り消した DUET の画面（COEX-002） | 注意 | Deffica の DUET の機能を止めたため、この画面での操作を取り消しました。この画面は古くなっていることがあり、このまま送ると DUET からログアウトするためです。続けるには、SSO ポータルから DUET を開き直してください。 | SSO ポータルを開く（`https://doshisha.ex-tic.com/idm/user/portal/` を新しいタブで開く。DUET の NOTICE-TAB-2 と同じ） |

- 種類の「注意」は DUET の NOTICE-001 のとおりで、帯は `role="alert"` を持つ。e-class の帯は COEX-003 のとおり `role="status"` にする
- NOTICE-COEX-3 は、COEX-001 で検知できなかったときの文言である。BetterDuet があるかどうか分からないので、「BetterDuet が有効」とは書かない
- NOTICE-COEX-4 は、BetterDuet が `"enabled"` のときも `"unknown"` のときも同じ文言にする。どちらでも、SSO ポータルから開き直せば、古くない画面から続けられる。帯のボタンは SSO ポータルを新しいタブで開くだけで、DUET には何も送らない
- 帯の見出しは、DUET では「Deffica からのお知らせ」（DUET の NOTICE-002）、e-class でも同じにする
- `chrome://extensions` は文字として書くだけで、リンクにしない。コンテンツスクリプトからは `chrome://` のページを開けないためである

受け入れ条件:
- テストで、帯と設定画面に出す文が、上の表の文言と1文字も違わない
- NOTICE-COEX-4 の帯の「SSO ポータルを開く」を押すと、SSO ポータルが新しいタブで開き、帯を出したタブの画面は変わらず、DUET への要求は起きない
- NOTICE-COEX-1 には「BetterDuet」、NOTICE-COEX-2 には「BetterE-class」の名前が入り、どちらも無効にする場所として「chrome://extensions」が入る
- BetterDuet と BetterE-class を両方有効にして Deffica の設定画面を開くと、「DUET」の下のカテゴリでは NOTICE-COEX-1 が、「e-class」の下のカテゴリでは NOTICE-COEX-2 が出る

確認方法: テストの分は、次のとおり。

- 条件1：`tests/popup.test.js`「COEX-005: the settings screen shows the texts of the table, per service」と「COEX-005: the DUET texts equal the table」、`tests/eclass-notice.test.js`「COEX-003, COEX-005: while BetterE-class is enabled the banner opens the body with the exact texts」（どれも、この文書の表から読んだ文と比べる）、`tests/core.test.js`「COEX-005: the three DUET texts are verbatim」
- 条件2：`tests/duet-content.test.js`「NOTICE-001: the COEX-4 button opens the portal and sends nothing」
- 条件3：`tests/popup.test.js`「COEX-005: each text names the extension to disable and where」
- 条件4：`tests/popup.test.js`「COEX-005: the settings screen shows the texts of the table, per service」。出す場所は「COEX-002, COEX-003: the text sits between the heading and the switches of every category」、検索に当たらないことは「COEX-005: the search never matches the texts」
- 実際の Chrome（2026-12-22、Chrome 159、コミット abcf6e9）：BetterDuet と BetterE-class を両方有効にして、設定画面を、ツールバーの画面とタブの2つで開いた。「DUET」の下の2つのカテゴリ（保護と操作、リンク）に NOTICE-COEX-1 が、「e-class」の下の6つのカテゴリ（動画、ファイル・リンク、トップページ、コース、外観、開発者向け）に NOTICE-COEX-2 が、表の文のとおりに出た（条件4）。開いたまま BetterE-class を無効にすると、e-class の6つのカテゴリの文だけがその場で消え、DUET の文は残った（COEX-004 の設定画面の分）

## 確かめていないこと

`COEX` の要件が前提にしていて、まだ実際の Chrome と DUET で確かめていないことです。段階 3 で確かめ、前提が崩れていたら要件を見直します。2026-12-11 に、開いているタブには、無効から有効に切り替えた BetterDuet のコンテンツスクリプトが入らないこと（新しく読み込んだ場合は確かめていない）、BetterDuet を無効にしたあとも残った早期フックが DUET の送信を通すこと、`/deffica-landing` がセッションに影響しないことを確かめました（DUET の [platform.md](services/duet/platform.md) の E-040〜E-042）。

| 内容 | 関係する要件 |
|---|---|
| 残るおそれ：BetterDuet を無効にしたあとも開いている、止めている間に読み込まれた画面は、Deffica の早期フックが止まっているので、DUET 自身の送信がそのまま DUET に届く。ほかのタブで画面を移ったあとにその画面から送ると、古い画面からの POST になり、DUET からログアウトする。Deffica を入れていないときの DUET と同じ動き（G-2）として受け入れる。実際にどのくらい起きるかは確かめていない | COEX-002、COEX-004 |
| 止めている間に利用者が DUET からログアウトしても、Deffica には届かず、Deffica のログアウトした状態（DUET の TAB-005）は変わらない。戻したあとに、DUET の GUARD-003 がログアウトした利用者を入り直させるおそれがある。COEX-004 で、戻したあと新しい画面を記録するまで GUARD-003 の入り直しをしないことで防ぐ（Q-COEX-4 の決定） | COEX-002、COEX-004 |
| 逆向きのずれ：止め始めたときにログアウトした状態で、止めている間に SSO ポータルから DUET に入り直した利用者は、戻したあともログアウトした状態が残り、次に SSO ポータルから入場するまで、どの送信にも NOTICE-TAB-2 が出る。DUET には何も送らないので安全で、手間が入場1回分増えるだけなので、受け入れる（COEX-004）。実際にどのくらい起きるかは確かめていない | COEX-002、COEX-004 |

## 未決事項

ここに挙げるのは、基本設計（`docs/plan/2026-12-10-foundation-design.md`）の「土台の設計の方向」と「まだ決まっていないこと」のうち、段階 1 で決めるものです。「方向」として書いた内容は基本設計で決めた出発点で、段階 1 で要件にするときに確かめ直します。どれも、メンテナーが段階 1 で決め、答えを書き込んでから関係する要件に反映します。

### Q-BASE-1 Service Worker でのメッセージの振り分け

`manifest.json` に書ける Service Worker は1つだけです。BetterDuet と BetterE-class は、どちらも自分の Service Worker で `chrome.runtime.onMessage` を受けています。BetterDuet は、知らない種類のメッセージにもエラーを返します。そのまま1つにまとめると、BetterDuet の処理が e-class 宛てのメッセージにエラーを返し、e-class のメッセージが壊れます。

方向：1つの `background.js` が、共通の部品とサービスごとの部品を `importScripts` で読み込みます。メッセージの `type` に、サービス名の接頭辞（`duet:`、`eclass:`、`base:`）を付けます。振り分け係が接頭辞を見て該当するサービスの処理に渡し、知らない `type` には何も返しません。

- 選択肢 A：方向のとおり、振り分け係を1つ置く。`chrome.runtime.onMessage` の受け口は振り分け係の1つだけになり、知らない `type` の扱いを1か所で決められる。BetterDuet の「知らない種類にエラーを返す」処理は、振り分け係から渡されたメッセージだけを扱う形に直す
- 選択肢 B：サービスごとに `chrome.runtime.onMessage` の受け口を置き、それぞれが自分の接頭辞のメッセージだけに答える。元のコードを移しやすいが、Chrome は最初に返された応答だけを使うので、どの受け口も「自分の接頭辞でないものには答えない」を守る必要がある。守れているかは、テストで確かめる必要がある

決める人と時期：メンテナーが、段階 1 で `BASE` の要件を書くときに決めます。e-class のメッセージの名前（Q-BASE-5）も、ここで決めた規則に合わせます。

決定（2026-12-10、メンテナー）：選択肢 A。振り分け係を1つ置き、`type` の接頭辞（`duet:`、`eclass:`、`base:`）で各サービスの処理に渡す。知らない `type` には何も返さない。

### Q-BASE-2 保存のキーの名前と、設定の保存の形

拡張機能 ID が違うので、Deffica と元の拡張機能の保存データが混ざることはありません。ただし、同じ Deffica の中でサービスどうしのキーが重ならないようにする必要があります。

方向：キーに `deffica:` とサービス名を付けます（例：`deffica:duet:state`）。

残っているのは、設定をどう保存するかです。BetterDuet は設定を1つのキー（`betterduet:settings`）にまとめ、BetterE-class は設定の項目ごとに別のキーで保存しています（BetterE-class の `utils/settings.js`）。

- 選択肢 A：全サービスの設定を1つのキーにまとめる（例：`deffica:settings` の中に、サービスごとの項目を置く）。設定画面は1回の読み書きで済む。一方で、あるサービスの設定を変えると、ほかのサービスの設定も同じキーに書き直すことになる。設定の変更を見張る処理（Q-BASE-6）には、関係のないサービスの変更も届く
- 選択肢 B：サービスごとにキーを分ける（例：`deffica:duet:settings`、`deffica:eclass:settings`）。それぞれのサービスのコードは自分のキーだけを読めばよく、元のコードに近い形で移せる。設定画面は、サービスの数だけキーを読み書きする

決める人と時期：メンテナーが、段階 1 で `BASE` の要件を書くときに決めます。DUET の SET-002（設定の保存）は、この答えに合わせて書き直します。

決定（2026-12-10、メンテナー）：選択肢 B。設定はサービスごとのキーに保存する（`deffica:duet:settings`、`deffica:eclass:settings`）。

### Q-BASE-3 ページに追加する UI の名前の接頭辞

Deffica がページに追加する部品（お知らせ帯、ボタン、パネルなど）のクラス名と CSS 変数は、元の拡張機能のものと重なってはいけません。重なると、二重動作のときに、片方の CSS がもう片方の部品の見た目を変えてしまいます。BetterDuet は `bd-` と `--bd-*`、BetterE-class は `bec-` と `--bec-*` を使っています。

方向：元の拡張機能と重ならない接頭辞を付けます。

- 選択肢 A：全サービスで1つの接頭辞を使う。名前が短く、サービスをまたいで同じトークン（色や余白の値）を使い回せる
- 選択肢 B：サービスごとに接頭辞を分ける。どのサービスの部品かが名前で分かるが、名前が長くなる。e-class と DUET は見た目のまねる先が違う（DUET の NOTICE-002 は DUET の画面に、BetterE-class は e-class の画面にそろえている）ので、トークンを使い回す場面は少ない

具体的な接頭辞の名前は、選択肢を決めたあとに決めます。DUET で今使っている `bd-` と `data-bd-link` をどう変えるかは、Q-BASE-8 の DUET の未決事項で扱います。

決める人と時期：メンテナーが、段階 1 で `BASE` の要件を書くときに決めます。

決定（2026-12-10、メンテナー）：選択肢 B。接頭辞はサービスごとに分け、DUET は `dfd-`（CSS 変数は `--dfd-*`）、e-class は `dfe-`（`--dfe-*`）にする。

### Q-BASE-4 `declarativeNetRequest` のルールセットの分け方

`declarativeNetRequest` は、ネットワークの要求をルールで書き換える Chrome の仕組みです。BetterDuet はルールセット `guard`（DUET の遮断ルール）を、BetterE-class はルールセット `ruleset_1` を持っています。

方向：ルールセットはサービスごとに分け、ルールセットの ID にサービス名を入れます。ルールの ID はルールセットごとに数えるので、元の2つのルールの ID はそのまま使えます。

- 選択肢 A：方向のとおり、サービスごとに分ける。DUET の遮断ルールだけを `updateEnabledRulesets` で止められるので、DUET の SET-007（設定に合わせて遮断ルールを有効・無効にする）と、二重動作のときに DUET のルールを止める処理（Q-COEX-3）がそのまま使える
- 選択肢 B：1つのルールセットにまとめる。ルールの ID を振り直す必要があり、DUET のルールだけを止めるには、ルールセットではなくルールごとに有効・無効を切り替える仕組みが要る

ルールセットの ID の具体的な名前は、DUET の分を Q-BASE-8 の DUET の未決事項で、e-class の分を段階 1 の e-class の仕様で決めます。

決める人と時期：メンテナーが、段階 1 で `BASE` の要件を書くときに決めます。

決定（2026-12-10、メンテナー）：選択肢 A。ルールセットはサービスごとに分け、DUET は `duet_guard` にする。e-class のルールセットの ID は e-class の仕様で決める。

補足（2026-12-10）：e-class のルールセットの ID は、BASE-004 で `eclass_headers` に決めた。

### Q-BASE-5 e-class のメッセージの名前

BetterE-class には、2種類のメッセージがあります。

- Service Worker 宛てのメッセージ（`downloadDirect`、`downloadWithDialog`、`previewFile`）。名前に接頭辞がなく、送る側のコードは3つのファイル（`attachment-opener.js`、`quiz-attachment-buttons.js`、`textbook-chapter-buttons.js`）の11か所にある（2026-12-10 に BetterE-class v1.8.4 のコードで数えた）
- 設定画面から e-class のタブへ直接送るメッセージ（ダークモード、時間割の表示）。Service Worker を通らない

方向：どちらも、振り分けの規則（Q-BASE-1）に合わせて名前を変えます。

- 選択肢 A：元の名前に接頭辞だけを付ける（例：`eclass:downloadDirect`）。BetterE-class のコードと見比べやすい
- 選択肢 B：Deffica の名前の付け方で新しく付け直す。名前はそろうが、元のコードと見比べるときに対応表が要る

決める人と時期：メンテナーが、段階 1 で e-class の仕様と `BASE` の要件を書くときに決めます。

決定（2026-12-10、メンテナー）：選択肢 A。元の名前に `eclass:` を付ける（例：`eclass:downloadDirect`）。

### Q-BASE-6 設定の変更を見張る処理

BetterDuet の Service Worker は、`chrome.storage.onChanged` で自分の設定のキーを見張り、設定が変わったら遮断ルールの有効・無効を合わせています（DUET の SET-007）。

方向：設定の保存の形（Q-BASE-2）を変えるときは、この見張りも合わせて変えます。

- Q-BASE-2 で A（1つのキー）を選んだ場合：見張りは、変更の前と後の値から DUET の部分だけを比べる必要がある。e-class の設定を変えただけでも、見張りが呼ばれる
- Q-BASE-2 で B（サービスごとのキー）を選んだ場合：見張りは DUET のキーだけを見ればよく、BetterDuet とほぼ同じ形で移せる

どちらの場合も、二重動作のときに DUET の遮断ルールを止めている間（Q-COEX-3）に、この見張りや Service Worker の起動時の処理がルールを有効に戻さないよう、どちらを優先するかを決める必要があります。

決める人と時期：メンテナーが、Q-BASE-2 と Q-COEX-3 を決めたあとに、段階 1 で決めます。

決定（2026-12-11、メンテナー。2026-12-10 の BASE-006 の案を承認）：Q-BASE-2 の B に合わせ、見張りはサービスごとに自分の設定のキーだけを見る。ルールセットの有効・無効は、設定と二重動作の検知の結果の両方から決め、二重動作の側を優先する。元の拡張機能が有効な間は、設定の見張りも Service Worker の起動時の処理も、そのサービスのルールセットを有効に戻さない。元の拡張機能が無効になるか、アンインストールされたら、設定のとおりに戻す。保存した設定の値は書き換えない。詳しくは BASE-006。

### Q-BASE-7 配布用の zip の中身

`extension/_metadata/` は、Chrome が拡張機能を読み込んだときに作る、索引済みのルールのフォルダです。Chrome は `_` で始まる名前を予約しているので、zip に入れてはいけません。BetterE-class の過去の zip には入ってしまっていました。また、Deffica が同梱する `vendor/mux.js`（BetterE-class から引き継ぐ。教材動画の保存に使う）は Apache-2.0 なので、そのライセンス表示を zip に含める必要があります。

方向：`_metadata/` は zip に入れず、mux.js のライセンス表示は入れます。

- 選択肢 A：zip を作るスクリプトを用意し、入れるファイルと入れないファイルをスクリプトで決める。zip の中身をテストで確かめられる。スクリプトの作り方は実装計画（段階 2）で決める
- 選択肢 B：リリースの手順書に確認の項目として書き、手で確かめる。仕組みは要らないが、確認を忘れると同じ問題が起きる

決める人と時期：メンテナーが、段階 1 で `BASE` の要件を書くときに決めます。

決定（2026-12-10、メンテナー）：選択肢 A。zip はスクリプトで作り、中身をテストで確かめる。

### Q-BASE-8 BetterDuet から引き継ぐ名前を何に変えるか

BetterDuet と Deffica が同時に有効になっていても互いのメッセージや部品を取り違えないよう、BetterDuet の名前（着地ページのパスと要素の ID、保存のキー、ページの中で使うイベント名と `postMessage` の印、CSS の接頭辞と属性、SSO の入り直しの URL に付ける印、ルールセットの ID）を変える必要があります。

どの名前を何に変えるかは、DUET の仕様の未決事項として、[services/duet/architecture.md](services/duet/architecture.md) の Q-CORE-1〜Q-CORE-6（名前の種類ごとの項）と、Q-NOTICE-1（画面に出す名前）の各項で扱います。この項は、それらの入り口です。名前の付け方の共通の規則は、Q-BASE-2（保存のキー）、Q-BASE-3（UI の接頭辞）、Q-BASE-4（ルールセットの ID）で決めます。同じ節の Q-CORE-7 は名前ではなく、DUET の CORE-008 が BetterDuet 単体の権限とホスト権限を定めている点を扱います。統合後の `manifest.json` の権限は `BASE` の要件で決め、CORE-008 は段階 1 で DUET の部品が必要とするものに書き直します。

決める人と時期：メンテナーが、段階 1 で DUET の仕様を Deffica に合わせて直すときに決めます。

決定（2026-12-10、メンテナー）：名前は Q-CORE-1〜6 の各項の決定のとおりに変える。

### Q-BASE-9 `tabs` 権限が要るか

BetterE-class は `tabs` 権限を使っていますが、使い道は、URL を指定したタブの検索、タブの再読み込み、タブへのメッセージの送信だけです。e-class のホストの権限（`*://eclass.doshisha.ac.jp/*`）だけで足りる可能性があります。足りるかどうかは、まだ確かめていません。

- 選択肢 A：`tabs` 権限を残す。BetterE-class と同じ動きになることが確かだが、インストール時の警告がその分増え、ウェブストアの審査で使用理由の説明も要る
- 選択肢 B：`tabs` 権限を外し、ホストの権限だけで動かす。警告と説明が1つ減る。BetterE-class での3つの使い道が、ホストの権限だけで動くことを段階 1 で確かめる必要がある

決める人と時期：段階 1 で BetterE-class のコードと Chrome の説明を確かめ、その結果を見てメンテナーが決めます。答えは `manifest.json` の権限を決める `BASE` の要件に反映します。

決定（2026-12-10、メンテナー）：選択肢 B。`tabs` 権限は外す。BetterE-class v1.8.4 の `chrome.tabs` の呼び出し（`tabs.create`、`tabs.query` の URL 指定、`tabs.reload`、`tabs.sendMessage`）は、どれもタブの `url`、`title`、`favIconUrl` を読んでおらず、Chrome の説明では e-class のホストの権限だけで動く。段階 3 で、実際の Chrome に読み込んで確かめる。

### Q-BASE-10 e-class の要件 ID の接頭辞と、仕様ファイルの分け方

e-class の仕様はまだありません。e-class の機能の目録（[services/eclass/README.md](services/eclass/README.md)）ができたので、そこにある「分類の案」（仕様ファイルを8つに分ける案）をもとに、機能の分類と、それに合わせた接頭辞を決めます。決めた接頭辞は、[README.md](README.md) の「要件 ID の接頭辞」の表に足してから使います。

- 選択肢 A：DUET と同じく、仕様ファイル（機能の分類）ごとに接頭辞を1つずつ付ける。要件 ID を見れば機能の分類が分かる。接頭辞の数が増えるので、DUET の接頭辞と重ならないよう表で確かめる
- 選択肢 B：e-class 全体で接頭辞を1つにする。表への追加は1行で済むが、ID から機能の分類が分からない

決める人と時期：メンテナーが、段階 1 で e-class の仕様を書き始めるときに決めます。この項は土台の要件ではありませんが、`services/eclass/` に未決事項を書く場所ができるまで、ここに置きます。

決定（2026-12-10、メンテナー）：選択肢 A。仕様ファイルごとに接頭辞を1つ付ける。接頭辞の名前は e-class の仕様を書くときに決め、表に足してから使う。

補足（2026-12-10）：接頭辞は、共通の要件が `ECORE`、仕様ファイルごとに `FILE`、`VIDEO`、`MSG`、`DUE`、`TOP`、`PAGE`、`QUIZ`、`LOOK` に決め、[README.md](README.md) の表に足した。e-class の未決事項は [services/eclass/architecture.md](services/eclass/architecture.md) に書く場所ができたので、e-class の仕様についての新しい未決事項は、この節ではなく、そちらに書く。

### Q-UI-1 設定画面の組み立て

設定画面は、Deffica 全体で1つにします。BetterDuet と BetterE-class は、それぞれ自分の設定画面を持っていました。

方向：

- 1つの設定画面に、サービスごとのまとまりを並べる。どのスイッチがどのサービスのものか、見て分かるようにする
- 見た目は BetterE-class の設定画面に合わせる（BetterDuet の設定画面も、BetterE-class に合わせている）
- BetterE-class の設定画面は、設定を変えると e-class のタブを再読み込みする。DUET のタブの再読み込みは DUET への GET になり、保護をオフにしているとセッションが壊れるので、禁止されている（DUET の SET-006）。再読み込みは e-class のタブに限る

残っているのは、設定画面の要件をどこに書くかです。DUET の SET-001（設定画面）、SET-002（設定の保存）は、設定画面が1つになるので `Draft` に戻します。

- 選択肢 A：設定画面の枠組み（まとまりの並べ方、見た目、再読み込みの規則）を `UI` の要件に書き、DUET の SET-001 には DUET のまとまりに並べるスイッチと説明文だけを残す。e-class も同じ形にする
- 選択肢 B：`UI` の要件には全体の枠組みだけを書き、DUET のまとまりの表示は SET-001 に、e-class のまとまりの表示は e-class の仕様に、それぞれ見た目も含めて書く。サービスごとに見た目がずれやすい

決める人と時期：メンテナーが、段階 1 で `UI` の要件と DUET の SET の見直しを書くときに決めます。

決定（2026-12-10、メンテナー）：選択肢 A。

### Q-COEX-1 元の拡張機能を検知する方法

検知は遅れることを前提にします。BetterDuet の遮断ルールと早期フック（DUET の画面のスクリプトより先に動く部品）は、どのコンテンツスクリプトよりも先に動きます。一方で、ページに残る BetterDuet の印（`sessionStorage` の `betterduet:tab` など）は、BetterDuet が画面を1つ処理したあとにしか現れません。BetterE-class の印（`bec-`、`betterEclass-` で始まるクラスや ID）は、ページの種類と設定によっては現れません。そのため、印を見つけた時点で、すでに2つの拡張機能の送信の列が DUET に送っていることがあります。

- 選択肢 A：ページの印を見る。権限は増えないが、検知が遅れたり、検知できなかったりする
- 選択肢 B：`management` 権限で拡張機能の一覧を読む。確実に検知できるが、インストール時の警告に「アプリ、拡張機能、テーマの管理」が増える。Deffica には `tabs` や `downloads` などの警告がすでにあり（`tabs` は Q-BASE-9 で外れる可能性がある）、その上に1つ増える形になる

決める人と時期：メンテナーが、段階 1 で `COEX` の要件を書くときに決めます。

決定（2026-12-10、メンテナー）：選択肢 B。`management` 権限で拡張機能の一覧を読む。

### Q-COEX-2 同じ種類の遮断ルールが2つあるとき、どちらが使われるか

Chrome の `declarativeNetRequest` の説明には、複数の拡張機能のルールが同じ要求に当たったときは、最後にインストールした拡張機能のルールが使われる、と書いてあります。BetterDuet と Deffica は、どちらも DUET への GET を着地ページに付け替えるルールを持つので、両方が有効なときはこの規則でどちらかのルールが使われるはずです。ただし、実際の DUET で確かめてはいません。

段階 1 の実験で、次のことを確かめます。

この実験で決まるのは、二重動作を検知するまでの間（Q-COEX-1 のとおり検知は遅れる）、DUET への GET をどちらの拡張機能の遮断ルールが付け替え、どちらの着地ページがタブを受け取るかです。

- 説明のとおりなら：検知するまでの間は、あとからインストールした方の着地ページが DUET の GET を受け取る。元の拡張機能を入れたまま Deffica を入れた場合は Deffica の着地ページが受け取るので、`COEX` の要件は、その間に BetterDuet の送信の列も動いていることを前提に書く
- 説明と違ったら：検知するまでの間に、どちらの着地ページが GET を受け取るかを前提にできない。どちらが受け取っても困らない扱いにするか、検知を早める方法（Q-COEX-1 の選択肢 B）を選ぶかを考える

決める人と時期：段階 1 の実験の結果を見て、メンテナーが Q-COEX-3 に反映します。

補足（2026-12-10）：Q-COEX-1 で management 権限を選んだので、検知の遅れは Service Worker の起動までに縮まる。実験は、その短い間にどちらのルールが使われるかを確かめるものになる。

補足（2026-12-11、メンテナー）：実験は段階 3 で、Deffica の `extension/` を実際の Chrome に読み込んでから行う。

補足（2026-12-11）：どの要件も、この実験の結果によらない。COEX-001 の箇条書き「この要件と COEX-002 は、どちらのルールが使われても成り立つように決める」のとおり、BetterDuet の着地ページが受け取っても Deffica の着地ページが受け取っても、COEX-001 と COEX-002 は成り立つ。そのため、`COEX` の要件は、この実験を待たずに `Accepted` にした。結果は段階 3 で記録する。上の「段階 1 の実験で、次のことを確かめます」と「段階 1 の実験の結果を見て」は、この補足と上の補足で置き換える。

### Q-COEX-3 二重動作を検知したときの扱い

方向（BetterDuet を検知したとき）：元の拡張機能を無効にするよう、帯で利用者に知らせます。あわせて、Deffica の DUET の遮断ルールを `updateEnabledRulesets` で止め、Deffica の DUET の機能を止めます。2つの拡張機能が別々の送信の列から DUET に送ると、DUET のセッションが壊れるためです。

BetterE-class を検知したときの扱いは、基本設計では決めていません。

- 選択肢 A：帯で知らせるだけにし、Deffica の e-class の機能は動かし続ける。利用者は e-class を使い続けられるが、同じボタンやパネルが2つずつ出る可能性がある。2つが同時に動いたときに e-class の側で困ることが起きるかは、まだ確かめていない
- 選択肢 B：DUET と同じく、Deffica の e-class の機能も止める。画面は BetterE-class だけの状態になるが、Deffica を入れた意味がその間はなくなる

あわせて、止めた機能をいつ戻すか（元の拡張機能を無効にしたあと、再読み込みで戻るか、ブラウザの再起動が要るか）と、設定の見張り（Q-BASE-6）との優先順位を決めます。

決める人と時期：メンテナーが、Q-COEX-1 と Q-COEX-2 を決めたあとに、段階 1 で `COEX` の要件を書くときに決めます。

決定（2026-12-10、メンテナー）：BetterE-class を検知したときは選択肢 B。Deffica の e-class の機能も止め、帯で知らせる。止めた機能をいつ戻すかと Q-BASE-6 との優先順位は、`COEX` の要件を書くときに決める。

決定（2026-12-11、メンテナー。2026-12-10 の COEX-004 の案を承認）：止めた機能を戻すのは、元の拡張機能が無効になるか、アンインストールされたときで、ブラウザの再起動は要らない。ルールセットはその時点で設定のとおりに戻す。DUET の機能は、利用者が次に DUET の画面を移ったときから動き出し、Deffica は DUET のタブを再読み込みしない。e-class の機能は、次に e-class のページを読み込んだときから動き、Deffica は e-class のタブも自分では再読み込みしない。詳しくは COEX-004。

決定（2026-12-11、メンテナー。2026-12-10 の BASE-006 の案を承認）：設定の見張り（Q-BASE-6）と Service Worker の起動時の処理より、二重動作の側を優先する。元の拡張機能が有効な間は、どちらもそのサービスのルールセットを有効に戻さず、保存した設定の値も書き換えない。検知できなかったときは、DUET は止め、e-class は動かし続ける（COEX-001）。詳しくは BASE-006。

### Q-COEX-4 止めている間のログアウトと、戻したあとの入り直し

COEX-002 は、DUET の機能を止めている間に読み込まれた画面から、ログアウトの XHR を送信係に知らせないと決めています。そのため、止めている間に利用者が DUET からログアウトしても、Deffica のログアウトした状態（DUET の TAB-005）は「ログアウトしていない」のまま残ることがあります。BetterDuet を無効にして戻したあと（COEX-004）、最新の画面の記録は COEX-002 で消してあるので、利用者が DUET のタブを再読み込みするか古い画面で操作すると、DUET の GUARD-003 が裏で入り直します。ログアウトした利用者を勝手に入り直させることになり、DUET の TAB-005 に反します。

- 選択肢 A：戻したあと、Deffica が新しく読み込まれた DUET の画面を記録する（DUET の CORE-001）までは、GUARD-003 の入り直しをしない。入り直す場面では、送らずに NOTICE-GUARD-3 の帯（SSO ポータルから開き直す）を出す。SSO ポータルからの入場（DUET の GUARD-002 の 1）は、利用者が自分で入ろうとした操作なので、この制限の対象にしない。ログアウトしていなかった利用者も、戻した直後の再読み込みでは一度 SSO ポータルから開き直すことになる
- 選択肢 B：止めている間も、ログアウトの XHR だけは送信係に知らせる（DUET の SET-003 で `protection` がオフのときと同じ）。ただし、止めている間に読み込まれた画面では Deffica の早期フックを止めているので、ログアウトの XHR を見つけられるかは確かでない。COEX-002 の「送信係に何も知らせない」を変えることにもなる
- 選択肢 C：戻したときに、ログアウトした状態にする。戻したあとは、利用者が SSO ポータルから DUET を開くまで、どのタブでも NOTICE-TAB-2 を出す。確実だが、ログアウトしていなかった利用者も、必ず一度 SSO ポータルから開き直すことになる
- 選択肢 D：このおそれを受け入れ、何も足さない。止めている間にログアウトし、戻したあとに古い画面で操作した利用者だけが、勝手に入り直される

決める人と時期：メンテナーが、段階 1 の受け入れのときに決めます。決まるまで、COEX-004 は `Accepted` にしません。

決定（2026-12-11、メンテナー。2026-12-10 の Q-COEX-4 の案を承認）：選択肢 A。戻したあと、Deffica が新しく読み込まれた DUET の画面を記録するまでは、GUARD-003 の入り直しをしない。新しい画面が記録できたことは、その時点で DUET のセッションが生きていることを示すので、そのあとは DUET の GUARD-003 のとおりに入り直してよい。C より、ログアウトしていなかった利用者の手間が少なく、B のように止めている間の動きを変えずに済む。

補足（2026-12-11）：逆向きのずれもある。止め始めたときにログアウトした状態で、止めている間に SSO ポータルから DUET に入り直した利用者は、戻したあともログアウトした状態が残り、次に SSO ポータルから入場するまで、どの送信にも NOTICE-TAB-2 が出る。安全で、手間が入場1回分増えるだけなので、受け入れる（COEX-004、「確かめていないこと」）。

### Q-COEX-5 止めている間の、止める前の画面の「戻る」と開き直し

COEX-002 は、止める前に読み込まれた画面の送信の扱いを決めていますが、同じ画面の「戻る」（DUET の BACK-002）と、帯の「この画面を開き直す」（DUET の TAB-002）は決めていません。どちらも、移植元では送信係が DUET への送信を組み立てます。

- 選択肢 A：DUET に何も送らず、NOTICE-COEX-4 を出す（ログアウトした状態なら NOTICE-TAB-2）
- 選択肢 B：何も出さず、何もしない

決定（2026-12-13、メンテナー。単位 4 の実装計画の D1 の案を承認）：選択肢 A。

### Q-COEX-6 止めている間の、止める前の画面からのログアウト

止める前に読み込まれた画面には Deffica の早期フックが入ったままなので、止めている間にその画面で LOGOUT を押すと、ログアウトの知らせは送信係に届きます。

- 選択肢 A：DUET の TAB-005 のとおり記録する（BetterDuet と同じ。DUET には何も送らない）
- 選択肢 B：捨てる

決定（2026-12-13、メンテナー。単位 4 の実装計画の D2 の案を承認）：選択肢 A。

### Q-COEX-7 設定画面に出す NOTICE-COEX-2 の見た目

COEX-005 は、NOTICE-COEX-2 の種類を「情報」、NOTICE-COEX-1 と NOTICE-COEX-3 の種類を「注意」としています。設定画面での見た目を種類で分けるかどうかは決めていません。段階 5d の実装では、どれも同じ見た目（注意の色の小さな文字）で出しています。COEX-005 の受け入れ条件には関わりません。

- 選択肢 A（勧める）：同じ見た目のままにする。どちらも、下のスイッチが今は効かないことを知らせる文である
- 選択肢 B：NOTICE-COEX-2 だけ、情報の色にする。設定画面の CSS に色を1つ足す

決める人と時期：メンテナーが、段階 5d の実際の Chrome の確認のときに決める。
