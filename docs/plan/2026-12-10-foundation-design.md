# Deffica の土台の設計

- 状態: 承認待ち
- 作成: 2026-12-10

Deffica は、BetterE-class（e-class 用）と BetterDuet（DUET 用）を1つにまとめ、両方を置き換える Chrome 拡張機能です。コードより先に仕様を固め、共通の土台を作ってから DUET、e-class の順に載せます。この文書は、そのために決めたことと、最初に用意する土台（規約と仕様書のひな形）の中身を定めます。承認されたら、この文書をもとに土台を作る作業の実装計画を書きます。

この文書は仕様書ではありません。拡張機能の動作は `docs/spec/` が決め、この文書と食い違ったときは `docs/spec/` に従います。

## 目的

同志社大学の学習用 Web サービスを、1つの拡張機能で便利に使えるようにします。今は e-class と DUET で別々の拡張機能を入れる必要があり、配布も GitHub Releases の zip を手で読み込む形です。Deffica は、両方の機能を減らさずに1つにまとめ、Chrome ウェブストアから入れて自動で更新される形にします。

将来は testable への対応も考えていますが、今回の範囲には入れません。testable に対応するときに作り直しにならないよう、サービスを追加できる形にしておきます。

## 決まったこと

2026-12-10 にメンテナーと決めたことです。

| 項目 | 決定 |
|---|---|
| 開発の流儀 | BetterDuet 式。`docs/spec/` が正本で、`Accepted` の要件だけを実装する。要件 ID をテストと Pull Request に書く。CI で確認する。Prettier は幅 120 |
| 機能の範囲 | 元の2つの機能を1つも減らさない。必要な権限は確保する |
| 原則と機能が衝突したとき | 機能を残す。原則を「全サービス共通」と「サービスごと」に分けて、衝突を解く |
| 元の拡張機能 | Deffica に置き換える |
| 設定の引き継ぎ | しない。Deffica は初期設定から始まり、ピン留め科目などはやり直してもらう |
| 配布 | Chrome ウェブストアで公開する |
| 進め方 | 共通の土台を作り、DUET、e-class の順に1つずつ載せる（次の節の案 1） |
| testable | 今回は対象外。サービスを足せる形だけ用意し、testable 用の部品は作らない |
| AGENTS.md | `.codex/AGENTS.md` を作業に合わせて整える |

## 目標と、やらないこと

目標は次のとおりです。

- BetterE-class v1.8.4 と BetterDuet v0.4.0 のすべての機能が、Deffica で同じように使える
- DUET の保護（複数タブ、再読み込み、「戻る」でログアウトされない）が、BetterDuet と同じ水準で保たれる
- すべての要件に ID と状態があり、`Implemented` の要件には確認の方法が書いてある
- ウェブストアの審査に出せる文書（プライバシーポリシー、権限ごとの使用理由）がそろっている

今回やらないことは次のとおりです。

- testable への対応
- 元の拡張機能からの設定の引き継ぎ
- 元のリポジトリの後始末（README での終了告知、アーカイブ）。Deffica の公開に合わせて、別の作業として行う
- 元の拡張機能にない新機能。移植が終わってから、仕様を書いて検討する

次の状態になったら、動いていても失敗とみなします。

- DUET でログアウトされる場面が、BetterDuet より増える
- 元の拡張機能にあった機能が、どれか1つでも使えなくなる
- 設定画面で、どのスイッチがどのサービスのものか分からなくなる
- 仕様とコードが食い違ったまま、どちらが正しいか分からなくなる

## 制約

- Manifest V3。対応する Chrome は 111 以降（BetterDuet が `world: "MAIN"` のコンテンツスクリプトに使っているため）
- ビルド工程と npm の依存は持たない。素の JavaScript で書き、テストは `node --test` で動かす。元の2つと同じです
- ウェブストアの規約に従う。用途を1つに絞る、外部から読み込んだコードを実行しない、権限ごとに使用理由を説明する、プライバシーポリシーを示す
- DUET のサーバーはセッションごとに「現在の画面」を1つだけ持ち、合わない GET や古い画面からの POST を1回受けると全タブがログアウトされる。DUET へのリクエストは、1本の列を通して順に送る
- 拡張機能 ID が元の2つと違うので、元の拡張機能の保存データは読めない

## 進め方の比較

3つの案を比べ、案 1 を選びました。

| 案 | 内容 | 長所 | 短所 |
|---|---|---|---|
| 1. 土台を作り、サービスを1つずつ載せる（採用） | 全体と土台の仕様を書いて `Accepted` にし、土台を実装する。その上に DUET、e-class を移植する | 仕様を先に書く流儀を守れる。既存のコードとテスト（BetterE-class 126件、BetterDuet 123件）を生かせる | e-class の仕様を、約30の機能について新しく書き起こす手間がかかる |
| 2. 丸ごと合体させ、仕様はあとから書く | 2つの `extension/` をサブフォルダに入れ、メッセージの振り分けだけ足して動かす | 動くものが一番早くできる | 仕様が正本という流儀と順番が逆になる。「念入りに設計してから作る」方針に合わない |
| 3. 仕様から全部作り直す | 既存のコードを使わず、仕様だけをもとに書き直す | コードの設計は一番きれいになる | テスト済みの約11,000行と、DUET の挙動に合わせた調整を捨てることになり、危険が大きい |

DUET を先に載せるのは、仕様がすでにそろっていて、コードが小さく（約2,500行）、Service Worker への制約が一番厳しいからです。DUET が載る振り分けの仕組みなら、e-class も載せられます。

## 作業の段階

| 段階 | 内容 | 終わりの条件 |
|---|---|---|
| 0. 土台づくり（この文書の範囲） | 規約、仕様書のひな形、DUET の仕様の取り込み、e-class の機能の一覧、仕様の形を確かめるテストと CI | 次の節の成果物がそろい、CI が通る |
| 1. 仕様を固める | 全体と土台の要件を書く。DUET の仕様を Deffica に合わせて直す。e-class の仕様を書き起こす | 移植の対象になる要件がすべて `Accepted` になる |
| 2. 実装計画 | `docs/plan/implementation-plan.md` に、ファイルの構成、メッセージの形、作業の分け方を書く | メンテナーが承認する |
| 3. 土台の実装 | Service Worker の振り分け、設定、設定画面、二重動作の検知 | 土台の要件が `Implemented` になる |
| 4. DUET の移植 | BetterDuet のコードを土台の上に載せる | DUET の要件が `Implemented` になる |
| 5. e-class の移植 | BetterE-class のコードを土台の上に載せる | e-class の要件が `Implemented` になる |
| 6. ストアへの申請 | 掲載情報と審査用の文書を仕上げ、メンテナーが提出する | 公開される |

段階 1 と 2 は文書だけを書きます。拡張機能のコードは段階 3 から書きます。

## 段階 0 で作るもの

### リポジトリの構成

段階 0 が終わった時点の構成です。`extension/` は段階 3 で作るので、ここには含めません。

```
.codex/AGENTS.md
.claude/CLAUDE.md              # "@../.codex/AGENTS.md" の1行
.github/workflows/test.yml
.github/pull_request_template.md
.github/ISSUE_TEMPLATE/        # bug_report.yml、feature_request.yml、config.yml
.gitignore
.prettierrc                    # printWidth 120、tabWidth 4（BetterDuet と同じ）
README.md
docs/spec/README.md
docs/spec/product.md
docs/spec/architecture.md
docs/spec/services/duet/       # BetterDuet の docs/spec を取り込んだもの
docs/spec/services/eclass/README.md
docs/plan/2026-12-10-foundation-design.md   # この文書
tests/spec.test.js
```

### `.codex/AGENTS.md`

BetterDuet の AGENTS.md をもとに、次の点を Deffica に合わせて書き直します。

- 対象を「e-class と DUET（将来は testable）」にする
- 仕様駆動の規則は、BetterDuet のものをそのまま使う
- 安全の規則を、全サービス共通のものとサービスごとのものに分ける。DUET の「画面 URL に GET を送らない」「古い画面から POST を送らない」は DUET の節に置く
- 元のリポジトリ（BetterE-class、BetterDuet）は読むだけで、変更しないと書く。移植のときに参照する場所として、各リポジトリの URL を書く
- 段階 3 より前は `extension/` がないので、確認の手順は「ある場合は」の条件つきで書く

### `docs/spec/README.md`

BetterDuet の `docs/spec/README.md` をもとにします。開発の流れ、状態（`Draft`、`Accepted`、`Implemented`、`Deprecated`）、要件の書き方、未決事項の書き方はそのまま使います。次の2点を足します。

- 文書の構成を、全体（`product.md`、`architecture.md`）とサービスごとのフォルダ（`services/<サービス>/`）の2層にする
- 要件 ID の接頭辞の一覧表を置き、リポジトリ全体で接頭辞が重ならないようにする。新しい接頭辞は、この表に書いてから使う

### 要件 ID の決め方

BetterDuet の要件 ID（`CORE`、`NOTICE`、`TAB`、`GUARD`、`BACK`、`LINK`、`SET`）は、番号もそのまま引き継ぎます。BetterDuet でのテスト名や確認の記録と照らし合わせられるようにするためです。そのため、Deffica 全体の要件には、これと重ならない接頭辞を使います。

| 接頭辞 | 範囲 | 置き場所 |
|---|---|---|
| `BASE` | 共通の土台（Service Worker の振り分け、保存の場所と名前、manifest の組み立て） | `architecture.md` |
| `UI` | 設定画面（ツールバーのアイコンから開く画面） | `architecture.md` |
| `COEX` | 元の拡張機能と同時に有効になったときの扱い | `architecture.md` |
| `CORE` ほか BetterDuet の接頭辞 | DUET の機能 | `services/duet/` |
| e-class の接頭辞 | e-class の機能。段階 1 で決めて一覧表に足す | `services/eclass/` |

DUET の `CORE-001` のように、別のサービスの要件をほかの文書から参照するときは、「DUET の CORE-001」とサービス名を添えます。

### `docs/spec/product.md`（`Draft`）

BetterDuet の `product.md` の形（目的、対象、含める機能、原則、やらないこと）に合わせて書きます。

- **目的**: 冒頭の「目的」の節の内容
- **対象**: サイトは `eclass.doshisha.ac.jp` と `duet.doshisha.ac.jp/gakusei/`。ブラウザは Chrome 111 以降
- **含める機能**: サービスごとの機能の表。詳しくは各サービスのフォルダを指す
- **全サービス共通の原則**: BetterDuet の P-3（個人データを外に出さない）と P-5（前提が崩れたら何もしない）を、全サービスに広げて書く
- **サービスごとの原則**: DUET の P-1（セッションを壊さない）、P-2（利用者の操作にひも付いたリクエストだけ送る）、P-4（送ったら壊れる操作は止める）は、`services/duet/` に置く。e-class の締切一覧が e-class へ裏でリクエストを送ることは、DUET の P-2 には当たらない
- **ウェブストアでの用途**: 「同志社大学の学習用 Web サービスを使いやすくする」を1つの用途として書く
- **やらないこと**: 前の節「目標と、やらないこと」の内容と、BetterDuet の「やらないこと」のうち DUET に関するもの

### `docs/spec/architecture.md`（`Draft`）

用語、部品、`BASE`・`UI`・`COEX` の要件を書く場所です。段階 0 では、部品の表と、次の「土台の設計の方向」を未決事項（`Q-BASE-…` など）として書いておき、要件の本文は段階 1 で書きます。

### `docs/spec/services/duet/`

BetterDuet の `docs/spec/` を、次のように取り込みます。

- `architecture.md` は `services/duet/architecture.md` に、`duet-platform.md` は `services/duet/platform.md` に、`features/*.md` は `services/duet/features/` に置く
- 文書どうしのリンクを、新しい場所に合わせて直す
- 要件の状態は、`Implemented` を `Accepted` に戻す。BetterDuet で合意した内容なので実装してよいが、Deffica ではまだ実装していないためです。BetterDuet での確認の記録は、「BetterDuet での確認の記録」という見出しで残す
- `features/settings.md`（`SET`）は、設定画面が Deffica 全体で1つになるので、影響する要件を `Draft` に戻し、未決事項に書く
- 着地ページのパス（`/betterduet-landing`）、保存のキー（`betterduet:…`）、CSS の接頭辞（`bd-`）は、元の BetterDuet と同時に入っていても重ならない名前に変える必要がある。名前は段階 1 で決め、段階 0 では未決事項として書く
- 観察の記録（E-001〜）は番号も内容も変えない

### `docs/spec/services/eclass/README.md`

段階 1 で e-class の仕様を書くための目録です。`docs/BetterE-class.md`（機能の詳細）と `docs/TechNote.md`（実装の地図）をもとに、機能ごとに次を一覧にします。

- 機能の名前と、何ができるか
- 動くページ（URL の範囲）
- BetterE-class での実装ファイル
- 使う権限と、保存するデータ
- 段階 1 で書く仕様ファイルの名前（`features/<分類>.md`。分類は `docs/BetterE-class.md` の章立てに合わせる）

e-class の挙動の記録（DUET の `platform.md` に当たるもの）は、段階 1 で必要になったら作ります。

### `tests/spec.test.js` と CI

仕様の形を機械で確かめるテストを、段階 0 から CI で動かします。仕様が正本なので、壊れた仕様をコードより先に見つけるためです。確かめるのは次の点です。

- 要件 ID がリポジトリ全体で重複していない
- 要件 ID の接頭辞が、`docs/spec/README.md` の一覧表にある
- 要件の「状態」が、決められた4つのどれかである
- `Implemented` の要件に、確認の方法が書いてある
- 仕様書の中の相対リンクのリンク先が存在する

CI の設定は BetterDuet の `test.yml` をもとにします。`extension/` ができるまでは、構文と書式の確認のうちファイルがあるものだけを対象にします。

### README.md

開発中であることと、e-class と DUET の両方を置き換える予定であることを短く書きます。利用者向けの手順は、公開が近づいたら書きます。

## 土台の設計の方向

段階 1 で `BASE`・`UI`・`COEX` の要件として書くときの出発点です。段階 0 では、`architecture.md` に未決事項として書きます。

- **Service Worker**: 1つの `background.js` が、共通の部品とサービスごとの部品を `importScripts` で読み込む。メッセージの `type` にサービス名の接頭辞（`duet:`、`eclass:`、`base:`）を付け、振り分けの係が該当するサービスの処理に渡す。知らない `type` には何も返さない。BetterDuet は知らない `type` にもエラーを返すので、そのまま移すと e-class のメッセージを壊す
- **保存**: キーに `deffica:` とサービス名を付ける（例：`deffica:duet:state`）。設定はサービスごとの項目を1つのキーにまとめるか、サービスごとに分けるかを段階 1 で決める
- **ページに追加する UI**: クラス名と CSS 変数に、元の拡張機能と重ならない接頭辞を付ける
- **設定画面**: 1つの設定画面に、サービスごとのまとまりを並べる。見た目は BetterE-class の設定画面に合わせる（BetterDuet もそれに合わせている）
- **declarativeNetRequest**: ルールセットはサービスごとに分け、ルールセットの ID にサービス名を入れる
- **元の拡張機能との二重動作**: 元の拡張機能がページに残す印を見て検知する。BetterDuet は DUET のページの `sessionStorage` に `betterduet:tab` などのキーを書き、BetterE-class は `bec-` や `betterEclass-` で始まるクラスの要素をページに追加する。検知したら、元の拡張機能を無効にするよう帯で知らせ、DUET では Deffica の DUET の機能を止める。拡張機能の一覧を読む `management` 権限は、インストール時に強い警告が出るので使わない。両方の遮断ルールが同時に有効なときにどちらのリダイレクトが使われるかは、実験で確かめてから決める

## 実装担当に任せること

段階 3 以降の次の点は、仕様と実装計画の範囲で実装担当が決めてよいことにします。

- サービスのフォルダの中のファイルの分け方
- テストのファイルの分け方
- 内部の関数や変数の名前

## まだ決まっていないこと

| 内容 | 決める段階 |
|---|---|
| 着地ページのパス、保存のキー、CSS の接頭辞の具体的な名前 | 1 |
| 設定の保存の形（1つのキーか、サービスごとか） | 1 |
| e-class の要件 ID の接頭辞と、仕様ファイルの分け方 | 1 |
| 両方の遮断ルールが同時に有効なときの Chrome の動き | 1（実験） |
| ストアの掲載情報に大学の名称を使ってよいか | 6（審査の結果による） |
