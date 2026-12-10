# Deffica のアーキテクチャ

- 状態: Draft
- 要件 ID の接頭辞: `BASE`、`UI`、`COEX`
- 最終更新: 2026-12-10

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
| サービスごとの部品 | Service Worker、コンテンツスクリプト、ページのスクリプト、`declarativeNetRequest` のルール | サービスの機能を実現する。中身は各サービスの仕様が決める。DUET の部品（送信係、早期フック、遮断ルールなど）は `services/duet/architecture.md` の部品の表のとおり。e-class の部品は段階 1 で決める |
| 設定画面 | ポップアップ（ツールバーのアイコン） | 全サービスの設定を、サービスごとのまとまりに分けて表示し、保存する（Q-UI-1） |
| 二重動作の検知 | Service Worker | `management` 権限で拡張機能の一覧を読み、元の拡張機能が同時に有効になっていることを見つける（Q-COEX-1）。帯で利用者に知らせ、見つけた元の拡張機能と同じサービスの Deffica の機能とルールセットを止める（Q-COEX-3、BASE-006） |

## 共通の要件

全サービスに共通する要件です。サービスごとの要件は、ここで決めるメッセージの振り分け、保存のキー、ページに追加する UI の名前、ルールセット、`manifest.json` の権限に従い、自分では決めません。

### BASE-001 メッセージを1つの受け口で振り分ける

- 状態: Draft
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

確認方法: （Implemented にするときに書く）

### BASE-002 保存のキーと設定の形

- 状態: Draft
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

確認方法: （Implemented にするときに書く）

### BASE-003 ページに追加する UI の名前の接頭辞

- 状態: Draft
- 優先度: 必須

Deffica が e-class と DUET のページ（フレームの中を含む）に追加するものの名前には、サービスごとの接頭辞を付けます。元の拡張機能と同時に有効になったときに、片方の CSS やスクリプトが、もう片方の部品に当たらないようにするためです（Q-BASE-3 の決定）。

| サービス | クラス名、要素の ID | CSS 変数 | `data-` 属性 |
|---|---|---|---|
| DUET | `dfd-` | `--dfd-*` | `data-dfd-*` |
| e-class | `dfe-` | `--dfe-*` | `data-dfe-*` |

- クラス名と CSS 変数だけでなく、追加する要素の ID と `data-` 属性にも、同じ接頭辞を付ける（例：DUET のお知らせ帯の ID `dfd-notice`、書き換えたリンクの印 `data-dfd-link`）
- 例外は、DUET の着地ページの要素の ID `deffica-landing` だけにする（DUET の Q-CORE-1 の決定）。着地ページは DUET に存在しないパスのページで、Deffica の要素しか置かないため
- 元の拡張機能の接頭辞（BetterDuet の `bd-`、`--bd-*`、`data-bd-link`、BetterE-class の `bec-`、`--bec-*`、`betterEclass-`）は使わない
- 設定画面は Deffica 自身のページなので、この要件の対象にしない

受け入れ条件:
- Deffica だけを有効にして DUET の画面と e-class の画面を開き、DevTools で Deffica が追加した要素を調べると、クラス名、ID、`data-` 属性が、DUET では `dfd-`（`data-dfd-`）、e-class では `dfe-`（`data-dfe-`）で始まる。例外は着地ページの `deffica-landing` だけである
- 同じ画面で、Deffica の CSS が定める CSS 変数が、DUET では `--dfd-`、e-class では `--dfe-` で始まる
- `extension/` の CSS とスクリプトを検索すると、`bd-`、`bec-`、`betterEclass-` で始まるクラス名と ID、`--bd-`、`--bec-` で始まる CSS 変数、`data-bd-` で始まる属性が1つもない

確認方法: （Implemented にするときに書く）

### BASE-004 `declarativeNetRequest` のルールセット

- 状態: Draft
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

確認方法: （Implemented にするときに書く）

### BASE-005 `manifest.json` の権限と、対応する Chrome

- 状態: Draft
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

確認方法: （Implemented にするときに書く）

### BASE-006 設定の変更を伝え、二重動作の扱いを優先する

- 状態: Draft
- 優先度: 必須

この要件は、Q-BASE-6 の答えの案です。メンテナーの確認を待っています。

設定はサービスごとのキー（BASE-002）に保存し、そのサービスの部品だけが見張ります。ルールセットの有効・無効は、設定と、二重動作の検知の結果（`COEX` の要件）の両方から決め、二重動作の側を優先します。元の拡張機能が有効な間は、同じサービスの Deffica の機能を止めるためです（Q-COEX-3 の決定）。DUET では、2つの拡張機能が別々に DUET へ送ると、セッションが壊れます。

設定の見張り:

- Service Worker は `chrome.storage.onChanged` で、`local` にある各サービスの設定のキーを見張る。DUET の処理は `deffica:duet:settings` が変わったときだけ動き、`duet_guard` を合わせる（DUET の SET-007）。e-class の設定だけが変わったときは、DUET の処理は何もしない
- コンテンツスクリプトも、見張るのは自分のサービスの設定のキーだけにする
- 設定を変えたあと、どのタブにどう伝えるかは、サービスの仕様が決める。e-class は、e-class のタブにメッセージを送るか、e-class のタブを再読み込みする。DUET のタブは再読み込みしない。DUET の設定は、DUET の画面を次に移ったときから効く（DUET の SET-006）

ルールセットの状態:

| ルールセット | 有効にする条件 |
|---|---|
| `duet_guard` | `deffica:duet:settings` の `protection` がオンで、かつ BetterDuet が有効になっていない |
| `eclass_headers` | BetterE-class が有効になっていない。e-class には、このルールセットを切り替える設定がない |

- Service Worker は、次のときに上の表から状態を決め、`updateEnabledRulesets` で合わせる。起動したとき（`chrome.runtime.onInstalled`、`chrome.runtime.onStartup`）、設定が変わったとき、二重動作の検知の結果が変わったとき
- 合わせる処理は1つずつ順に行い、毎回その時点の設定と検知の結果を読み直す。古い値で上書きしないためである
- 起動したときは、検知の結果と設定の両方を読んでから合わせる。設定だけを見て、ルールセットを有効に戻さない
- 二重動作で止めている間は、設定の見張りも起動時の処理も、止めたルールセットを有効に戻さない。元の拡張機能が無効になるか、アンインストールされたら、上の表のとおりに戻す
- 二重動作で止めるときも、保存した設定の値は書き換えない
- 二重動作で止めたサービスのコンテンツスクリプトの扱いは、`COEX` の要件が決める

受け入れ条件:
- Service Worker のテストで、`deffica:eclass:settings` だけが変わる変更を渡すと、`updateEnabledRulesets` は呼ばれない
- 同じテストで、元の拡張機能がない状態で `protection` をオンからオフにすると `duet_guard` を無効にする呼び出しが、オフからオンにすると有効にする呼び出しが、それぞれ起きる
- 同じテストで、BetterDuet が有効だと検知した状態では、`protection` をオンに変えても、起動時の処理（`onInstalled`、`onStartup`）でも、`duet_guard` を有効にする呼び出しが起きない
- 同じテストで、BetterDuet が無効になったと検知したとき、`protection` がオンなら `duet_guard` を有効にし、オフなら無効のままにする
- 同じテストで、BetterE-class が有効だと検知すると `eclass_headers` を無効にし、無効になったと検知すると有効に戻す
- Chrome で BetterDuet と Deffica を両方有効にし、`protection` がオンのまま Deffica を再読み込みすると、`getEnabledRulesets` の結果に `duet_guard` が入らない。`deffica:duet:settings` の `protection` はオンのままである
- 設定画面で設定を切り替えても、DUET のタブは再読み込みされない

確認方法: （Implemented にするときに書く）

### BASE-007 配布用の zip の中身

- 状態: Draft
- 優先度: 必須

配布用の zip は、リポジトリのスクリプトで `extension/` から作ります。入れるファイルと入れないファイルはスクリプトが決め、中身はテストで確かめます（Q-BASE-7 の決定）。スクリプトの作り方と zip の置き場所は、実装計画（段階 2）で決めます。

- `extension/_metadata/` は入れない。Chrome が拡張機能を読み込んだときに作る索引済みのルールのフォルダで、Chrome は `_` で始まる名前を予約している
- `vendor/mux.js/LICENSE` を入れる。同梱する mux.js は Apache-2.0 で、ライセンス表示を配布物に含める必要がある

受け入れ条件:
- `extension/_metadata/` がある状態でスクリプトを実行すると、できた zip に `_metadata/` で始まる項目がない
- 同じ zip に `vendor/mux.js/LICENSE` がある
- `node --test tests/*.test.js` の中のテストが、スクリプトの作る zip について上の2つを確かめ、`_metadata/` が入るか、`vendor/mux.js/LICENSE` が欠けると失敗する

確認方法: （Implemented にするときに書く）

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

決定（2026-12-10、BASE-006 の案。メンテナーの確認待ち）：Q-BASE-2 の B に合わせ、見張りはサービスごとに自分の設定のキーだけを見る。ルールセットの有効・無効は、設定と二重動作の検知の結果の両方から決め、二重動作の側を優先する。元の拡張機能が有効な間は、設定の見張りも Service Worker の起動時の処理も、そのサービスのルールセットを有効に戻さない。元の拡張機能が無効になるか、アンインストールされたら、設定のとおりに戻す。保存した設定の値は書き換えない。詳しくは BASE-006。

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

### Q-COEX-3 二重動作を検知したときの扱い

方向（BetterDuet を検知したとき）：元の拡張機能を無効にするよう、帯で利用者に知らせます。あわせて、Deffica の DUET の遮断ルールを `updateEnabledRulesets` で止め、Deffica の DUET の機能を止めます。2つの拡張機能が別々の送信の列から DUET に送ると、DUET のセッションが壊れるためです。

BetterE-class を検知したときの扱いは、基本設計では決めていません。

- 選択肢 A：帯で知らせるだけにし、Deffica の e-class の機能は動かし続ける。利用者は e-class を使い続けられるが、同じボタンやパネルが2つずつ出る可能性がある。2つが同時に動いたときに e-class の側で困ることが起きるかは、まだ確かめていない
- 選択肢 B：DUET と同じく、Deffica の e-class の機能も止める。画面は BetterE-class だけの状態になるが、Deffica を入れた意味がその間はなくなる

あわせて、止めた機能をいつ戻すか（元の拡張機能を無効にしたあと、再読み込みで戻るか、ブラウザの再起動が要るか）と、設定の見張り（Q-BASE-6）との優先順位を決めます。

決める人と時期：メンテナーが、Q-COEX-1 と Q-COEX-2 を決めたあとに、段階 1 で `COEX` の要件を書くときに決めます。

決定（2026-12-10、メンテナー）：BetterE-class を検知したときは選択肢 B。Deffica の e-class の機能も止め、帯で知らせる。止めた機能をいつ戻すかと Q-BASE-6 との優先順位は、`COEX` の要件を書くときに決める。
