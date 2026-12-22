# Deffica への貢献

Deffica に興味を持っていただきありがとうございます。不具合の報告、要望、仕様やコード、ドキュメントの修正など、どんな形の参加も歓迎します。

Deffica は、e-class と DUET を使いやすくする Chrome 拡張機能です。BetterE-class と BetterDuet の機能を1つにまとめ、両方を置き換えることを目指しています。いまは段階 3（土台の実装）で、拡張機能のコード（`extension/`）にあるのは土台だけです。段階の一覧は [基本設計](docs/plan/2026-12-10-foundation-design.md) の「作業の段階」にあります。

## はじめる前に

- e-class（`eclass.doshisha.ac.jp`）と DUET（`duet.doshisha.ac.jp`）は、同志社大学のアカウントでしか利用できません。動作確認には、ログインできる環境が必要です
- e-class や DUET の運営とは関係のない、非公式のプロジェクトです。e-class や DUET への問い合わせはしないでください
- 脆弱性を見つけた場合は、Issue ではなく [SECURITY.md](SECURITY.md) の手順で報告してください

> [!CAUTION]
> e-class と DUET の画面には、氏名、学生番号、成績、履修科目、課題、メッセージなどの個人情報が含まれます。Issue や Pull Request にスクリーンショットや HTML を載せるときは、必ず該当箇所を塗りつぶすか、架空の内容に置き換えてください。

## 不具合の報告と要望

[Issues](https://github.com/kmch4n/Deffica/issues/new/choose) からテンプレートを選んで投稿してください。

- 投稿する前に、同じ内容の Issue がないか検索してください
- どのサービス（e-class か DUET）で起きたかを選んでください
- 不具合は、起きた画面の名前、手順、バージョンがわかると調べやすくなります。DUET では、パンくずリストに表示される名前を書いてください
- 新しい機能は、実装を始める前に Issue で相談してください。仕様を決めてから実装します。元の2つの拡張機能にない新機能は、移植が終わってから検討します

## 仕様駆動開発

Deffica は仕様駆動開発で進めています。拡張機能の動作は [docs/spec/](docs/spec/README.md) の仕様書がすべて決めていて、コードはそれに従います。

- 仕様書は2層です。全体に共通する文書（目的、原則、共通の部品）を `docs/spec/` の直下に、サービスごとの文書を `docs/spec/services/<サービス>/` に置いています
- 動作を変える Pull Request は、先に仕様を変える必要があります。仕様の変更とコードの変更は、別々の Pull Request に分けてかまいません
- 実装してよいのは、状態が `Accepted` の要件だけです
- 実装の途中で仕様に書かれていないことが出てきたら、コードで決めずに Issue か仕様の「未決事項」で相談してください
- テストと Pull Request には、対応する要件 ID（例：`TAB-001`）を書いてください
- 新しい要件 ID の接頭辞は、[docs/spec/README.md](docs/spec/README.md) の「要件 ID の接頭辞」の表に足してから使ってください

流れと要件の書き方は [docs/spec/README.md](docs/spec/README.md) にまとめています。

## 開発の流れ

### 環境

ビルドや依存パッケージのインストールは不要です。`package.json` もありません。用意するのは次の2つだけです。

- Node.js 22 以上（テスト、構文チェック、仕様の形の確認に使います）
- Google Chrome 111 以降（拡張機能を動かすときに使います）

### 手元で動かす

次の手順で動かします。

1. リポジトリをフォークしてクローンする
2. `chrome://extensions/` でデベロッパー モードをオンにし、「パッケージ化されていない拡張機能を読み込む」から `extension` フォルダを選ぶ
3. ファイルを変更したら、`chrome://extensions/` の再読み込みボタン（↻）を押す

BetterE-class や BetterDuet が入っている場合は、併用の扱いを確かめるときを除き、動作確認の間は無効にしてください。仕様では、Deffica は元の拡張機能を名前で検知し、BetterDuet が有効な間は DUET の機能を、BetterE-class が有効な間は e-class の機能を、それぞれのルールセットも含めて止めます。検知できなかったときは、DUET の側だけを止めます（[docs/spec/architecture.md](docs/spec/architecture.md) の COEX-001〜COEX-003）。いまのコードにあるのは、検知とルールセットの切り替えまでです。

段階 4 のマージまでは、確認が終わるたびに Deffica は無効にし、無効にしていた BetterE-class と BetterDuet は有効に戻してください。Deffica を有効にしたままにすると、遮断ルール `duet_guard` が有効で着地ページのスクリプトがまだないため、DUET のページが何もない画面になります。

DUET のページは、ブラウザの再読み込みでセッションが切れることがあります。拡張機能を読み込み直したあとは、SSO のポータルから DUET を開き直してください。ただし段階 4 のマージまでは、Deffica が有効な間は SSO のポータルからも DUET を開かないでください（例外は [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) の「実機での確認」を参照）。

> [!WARNING]
> DUET は、ページの URL を直接開いたり、古い画面から送信したりすると、すべてのタブがログアウトされます。動作確認では、履修登録やアンケートの送信など、DUET 側のデータを変える操作は避けてください。e-class でも、課題の提出や小テストの解答の送信など、データを変える操作は避けてください。

実際の e-class と DUET での確認の手順と道具は、[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) にまとめています。

### 構成

| パス | 内容 |
|---|---|
| `docs/spec/` | 仕様書。拡張機能の動作の正本。`README.md` に開発の流れ、要件の書き方、要件 ID の接頭辞の表がある |
| `docs/spec/product.md`、`docs/spec/architecture.md` | 全体の目的と原則、共通の部品と要件 |
| `docs/spec/services/duet/` | DUET の仕様。BetterDuet の仕様を取り込んだもの |
| `docs/spec/services/eclass/` | e-class の仕様。`product.md`、`architecture.md`、`features/` と、移植元の機能の目録（`README.md`） |
| `docs/plan/` | 基本設計と実装計画。仕様書ではなく、食い違ったときは `docs/spec/` に従う |
| `docs/DEVELOPMENT.md` | 開発と、実際の e-class と DUET での確認の手順 |
| `extension/` | 拡張機能の本体。いまは土台だけで、`manifest.json`、Service Worker（`background.js` と `base/`）、DUET の判定と計算（`duet/core.js`）、DUET の遮断ルール（`duet/rules.json`）、e-class の応答から `Content-Disposition` ヘッダーを取り除くルール（`eclass/rules.json`）、アイコン、`vendor/mux.js` がある。設定画面と、ページに差し込むスクリプトはまだない |
| `experiments/` | DUET の挙動を調べる検証用の拡張機能（`probe/`）。配布しない |
| `tools/spec-lint.js` | 仕様の形を確かめるスクリプト。Node.js の標準機能だけで動く |
| `tools/build-zip.js` | `extension/` から配布用の zip を作るスクリプト |
| `tools/chrome-ext.ps1` | Chrome の拡張機能の読み込み、再読み込み、オン・オフを行う PowerShell スクリプト |
| `tests/` | Node.js 標準のテストランナーで動くテスト |
| `.github/` | CI（`workflows/test.yml`）、Issue と Pull Request のテンプレート |
| `AGENTS.md` | AI エージェント向けの作業の規約（英語） |

### コーディングの決まり

- コード中の識別子とコメント、コミットメッセージは英語、利用者に見える文言とドキュメント・仕様書は日本語にする
- ファイルは UTF-8（BOM なし）、改行は LF にする（`.gitattributes` でそろえる）
- インデントは 4 スペース、1行は120桁まで。書式は Prettier 3.3.3 とリポジトリの `.prettierrc` でそろえ、CI でも確かめる
- Prettier にかけるのは、CI が確かめる範囲（`tools/` と `tests/` の JavaScript、`extension/` の JavaScript、JSON、CSS）だけにする。Markdown と YAML にはかけない（`.prettierignore` で外している）
- npm の依存パッケージとビルドの工程は持ち込まない

段階 3 以降、拡張機能のコードには次の決まりも当てはまります。

- コンテンツスクリプトは素の JavaScript で書き、IIFE で囲んでほかのスクリプトと干渉しないようにする
- e-class と DUET の HTML は予告なく変わるため、セレクタは狭く指定し、要素が見つからないときも壊れないようにする
- 画面に追加する要素は、初期化が何度走っても重複しないようにする
- DUET へのリクエストは、仕様で決めた共通の経路からだけ送る。機能ごとに `fetch` を書かない
- 設定の変更でタブを再読み込みするときは、e-class のタブだけにする。DUET のタブを再読み込みすると、ログアウトされる
- スクリプトを追加・削除・並べ替えたときは `extension/manifest.json` も更新する

> [!IMPORTANT]
> 外部へのデータ送信、ホスト権限の拡大、新しい Chrome の権限の追加は、利用者のプライバシーに関わるため、事前に Issue で相談してください。

### 確認

Pull Request を出す前に、次を実行してください。

```bash
# テスト（仕様の形の確認も含む）
node --test tests/*.test.js

# 仕様の形の確認だけを実行する
node tools/spec-lint.js docs/spec

# 変更した JavaScript の構文チェック
node --check path/to/changed-file.js

# 書式（直すときは --check を --write にする）
npx --yes prettier@3.3.3 --check "tools/**/*.js" "tests/**/*.js" "extension/**/*.{js,json,css}"
```

同じ確認は、`main` への push と Pull Request のたびに GitHub Actions（`.github/workflows/test.yml`）でも実行されます。CI が確かめるのは、テスト、JavaScript の構文、Prettier の書式、JSON の構文、仕様の形です。

段階 3 以降に動作を変えたときは、あわせて、変更が関係する e-class や DUET の画面で実際に動かして確かめてください。DUET では複数のタブを開いた状態も、e-class では教材や小テストのフレームの中と、設定を切り替えた状態も確認対象です。ただし段階 4 のマージまでは、Deffica を有効にしたまま DUET を開かないでください（例外は [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) の「実機での確認」を参照）。

## Pull Request

1. `main` から作業用のブランチを切る（例：`spec/eclass-files`、`fix/menu-resync`、`feat/open-in-new-tab`）
2. 変更は1つの目的にしぼる。関係のない整形や修正は別の Pull Request に分ける
3. テンプレートに沿って、変更内容、対応する要件 ID、確認した内容を日本語で書く
4. 見た目が変わる場合は、変更前と変更後のスクリーンショットを付ける（個人情報は隠す）

Pull Request をマージするのはメンテナーです。

マージした（または閉じた）Pull Request のブランチは、ローカルとリモートの両方から削除します。削除する前に、`git branch --merged main` と `gh pr list` で、マージされていないブランチと、開いている Pull Request のブランチが含まれていないことを確かめます。残すのは `main` と、作業中のブランチだけです。

コミットメッセージは英語の現在形で、`[gitmoji] メッセージ` の形式にそろえています（例：`[🐛] Fix menu resync on the grades page`）。1行目は72文字以内にします。絵文字の意味は [gitmoji.dev](https://gitmoji.dev/) を参照してください。形式が違っていても、マージするときにメンテナーが整えるので気にしなくてかまいません。

## リリース

リリースはメンテナーが行います。Deffica は Chrome ウェブストアで公開する予定です。リリースの手順は [docs/store/release.md](docs/store/release.md) に、ストアの審査に出す文書（プライバシーポリシー、権限ごとの使用理由、掲載情報）は同じフォルダーにあります。
