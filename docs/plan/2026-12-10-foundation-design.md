# Deffica の土台の設計

- 状態: 承認済み（2026-12-10）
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
| AGENTS.md | エージェント向けの規約を、作業に合わせて整える |
| Git の使い方 | ブランチ、Issue、Pull Request を使って進める。作業の区切りごとに、サブエージェントに監査させる |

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
| 1. 土台を作り、サービスを1つずつ載せる（採用） | 全体と土台の仕様を書いて `Accepted` にし、土台を実装する。その上に DUET、e-class を移植する | 仕様を先に書く流儀を守れる。既存のコードとテスト（BetterE-class 126件、BetterDuet 123件）を生かせる | e-class の仕様を、約23の機能について新しく書き起こす手間がかかる |
| 2. 丸ごと合体させ、仕様はあとから書く | 2つの `extension/` をサブフォルダに入れ、メッセージの振り分けだけ足して動かす | 動くものが一番早くできる | 仕様が正本という流儀と順番が逆になる。「念入りに設計してから作る」方針に合わない |
| 3. 仕様から全部作り直す | 既存のコードを使わず、仕様だけをもとに書き直す | コードの設計は一番きれいになる | 約11,000行のコード（BetterDuet は全体、BetterE-class は一部にテストがある）と、DUET の挙動に合わせた調整を捨てることになり、危険が大きい |

DUET を先に載せるのは、仕様がすでにそろっていて、コードが小さく（約2,500行）、Service Worker への制約が一番厳しいからです。DUET が載る振り分けの仕組みなら、e-class も載せられます。

## 作業の段階

| 段階 | 内容 | 終わりの条件 |
|---|---|---|
| 0. 土台づくり（この文書の範囲） | 規約、仕様書のひな形、DUET の仕様の取り込み、e-class の機能の一覧、仕様の形を確かめるテストと CI | 次の節の成果物がそろい、CI が通る |
| 1. 仕様を固める | 全体と土台の要件を書く。DUET の仕様を Deffica に合わせて直す。e-class の仕様を書き起こす | 移植の対象になる要件がすべて `Accepted` になる |
| 2. 実装計画 | `docs/plan/implementation-plan.md` に、ファイルの構成、メッセージの形、作業の分け方を書く | メンテナーが承認する |
| 3. 土台の実装 | Service Worker の振り分け、設定、設定画面、二重動作の検知 | [実装計画](implementation-plan.md)が段階 3 に割り当てた要件が `Implemented` になる（土台の要件の一部は、移植後の段階で確かめる） |
| 4. DUET の移植 | BetterDuet のコードを土台の上に載せる | DUET の要件が `Implemented` になる |
| 5. e-class の移植 | BetterE-class のコードを土台の上に載せる | e-class の要件が `Implemented` になる |
| 6. ストアへの申請 | 掲載情報と審査用の文書を仕上げ、メンテナーが提出する | 公開される |

段階 1 と 2 は文書だけを書きます。拡張機能のコードは段階 3 から書きます。

## 段階 0 で作るもの

### リポジトリの構成

段階 0 が終わった時点の構成です。`extension/` は段階 3 で作るので、ここには含めません。

```
AGENTS.md                      # エージェント向けの規約の本体
.claude/CLAUDE.md              # "@../AGENTS.md" の1行
.github/workflows/test.yml
.github/pull_request_template.md
.github/ISSUE_TEMPLATE/        # bug_report.yml、feature_request.yml、config.yml
.gitattributes                 # テキストファイルの改行を LF にそろえる
.gitignore
.prettierrc                    # printWidth 120、tabWidth 4（BetterDuet と同じ）
LICENSE                        # MIT（元の2つと同じ）
SECURITY.md
CONTRIBUTING.md
README.md
docs/spec/README.md
docs/spec/product.md
docs/spec/architecture.md
docs/spec/services/duet/       # BetterDuet の docs/spec を取り込んだもの
docs/spec/services/eclass/README.md
docs/plan/2026-12-10-foundation-design.md   # この文書
tests/spec.test.js
tools/spec-lint.js             # 仕様の形を確かめる処理。tests/spec.test.js と CI から使う
```

`SECURITY.md` と `CONTRIBUTING.md` は、BetterDuet のものを Deffica に合わせて書き直します。Issue テンプレートの `config.yml` が、脆弱性の報告先として `SECURITY.md` を案内するためです。

### `AGENTS.md`

規約の本体はリポジトリ直下の `AGENTS.md` に置きます。BetterDuet は `.codex/AGENTS.md` に置いていますが、Codex が自動で読むのはリポジトリ直下の `AGENTS.md` だからです。Claude Code 向けには、`.claude/CLAUDE.md` に `@../AGENTS.md` の1行を書きます。

BetterDuet の AGENTS.md をもとに、次の点を Deffica に合わせて書き直します。

- 対象を「e-class と DUET（将来は testable）」にする
- 仕様駆動の規則は、BetterDuet のものをそのまま使う
- 安全の規則を、全サービス共通のものとサービスごとのものに分ける。DUET の「画面 URL に GET を送らない」「古い画面から POST を送らない」は DUET の節に置く
- Git の進め方を書く。作業ごとにブランチを切り、Pull Request で `main` に入れる。段階や作業の単位を Issue で管理する。`main` に直接 push しない
- 元のリポジトリ（BetterE-class、BetterDuet）は読むだけで、変更しないと書く。移植のときに参照する場所として、各リポジトリの URL を書く
- 実機の DUET での確認手順（BetterDuet の `docs/DEVELOPMENT.md`、`tools/chrome-ext.ps1`、`experiments/probe/`）は、段階 0 では写さず、BetterDuet のリポジトリを参照するよう書く。段階 1 の実験で必要になったら Deffica に写す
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

要件 ID のほかに、仕様書には原則（`P-1`）、未決事項（`Q-BACK-1`）、観察の記録（`E-001`）、お知らせの文言（`NOTICE-TAB-1`）の番号があります。これらはサービスの中で付ける番号として扱い、一覧表とリポジトリ全体での重複の確認の対象にはしません。Deffica 全体の原則には、DUET の `P-` と重ならないよう `G-1` からの番号を付けます。

### `docs/spec/product.md`（`Draft`）

BetterDuet の `product.md` の形（目的、対象、含める機能、原則、やらないこと）に合わせて書きます。

- **目的**: 冒頭の「目的」の節の内容
- **対象**: サイトは `eclass.doshisha.ac.jp` と `duet.doshisha.ac.jp`。DUET では、学生向け画面（`/gakusei/` 以下）と、拡張機能の着地ページ（`/gakusei/` の外にある）を扱い、SSO ポータル（`doshisha.ex-tic.com`）からの遷移も扱う。ブラウザは Chrome 111 以降
- **含める機能**: サービスごとの機能の表。詳しくは各サービスのフォルダを指す
- **全サービス共通の原則**: BetterDuet の P-3（データを外に出さない）と P-5（前提が崩れたら DUET 本来の動作に戻す）を、全サービスに広げて `G-` の番号で書く。P-5 は「サービス本来の動作に戻す」と書き直す
- **サービスごとの原則**: DUET の P-1（セッションを壊さない）、P-2（利用者の操作にひも付いたリクエストだけ送る）、P-4（送ったら壊れる操作は止める）は、`services/duet/product.md` に置く。e-class の締切一覧が e-class へ裏でリクエストを送ることは、DUET の P-2 には当たらない
- **ウェブストアでの用途**: 「同志社大学の学習用 Web サービスを使いやすくする」を1つの用途として書く
- **やらないこと**: 前の節「目標と、やらないこと」の内容と、BetterDuet の「やらないこと」のうち DUET に関するもの

### `docs/spec/architecture.md`（`Draft`）

用語、部品、`BASE`・`UI`・`COEX` の要件を書く場所です。段階 0 では、部品の表と、次の「土台の設計の方向」を未決事項（`Q-BASE-…` など）として書いておき、要件の本文は段階 1 で書きます。

### `docs/spec/services/duet/`

BetterDuet の `docs/spec/` を、次のように取り込みます。

- `product.md` は `services/duet/product.md` に、`architecture.md` は `services/duet/architecture.md` に、`duet-platform.md` は `services/duet/platform.md` に、`features/*.md` は `services/duet/features/` に置く。`README.md` は Deffica の `docs/spec/README.md` に統合するので写さない
- `services/duet/product.md` では、P-1〜P-5 の番号を変えない。DUET の仕様のほかの文書が `P-n` で参照しているためです。P-3 と P-5 には、全体の原則（`G-`）に引き継いだことを書き添える
- 文書どうしのリンクを、新しい場所に合わせて直す。Deffica にない文書（BetterDuet の `docs/RELEASING.md`、`docs/plan/implementation-plan.md`）へのリンクは、BetterDuet のリポジトリの URL に置き換える
- 要件の状態は、`Implemented` を `Accepted` に戻す。BetterDuet で合意した内容なので実装してよいが、Deffica ではまだ実装していないためです。BetterDuet での確認の記録は、「BetterDuet での確認の記録」という見出しで残す
- `features/settings.md`（`SET`）は、設定画面が Deffica 全体で1つになる。そのため、設定画面と保存と遮断ルールの同期を決めた SET-001、SET-002、SET-006、SET-007 は `Draft` に戻し、未決事項に書く。スイッチごとの動作を決めた SET-003〜SET-005 は `Accepted` にする
- 元の BetterDuet と同時に入っていても重ならないよう、次の名前を変える必要がある。名前は段階 1 で決め、段階 0 では未決事項として書く
  - 着地ページのパス（`/betterduet-landing`）と、要素の ID（`betterduet-landing`、`betterduet-notice`）
  - 保存のキー（`betterduet:…`）
  - ページの中で使うイベント名（`betterduet:init`、`betterduet:hook-ready`）と、`postMessage` の印（`__betterduet`）。早期フックは最初に受け取った `betterduet:init` を使うので、名前が同じだと、2つの拡張機能が互いのメッセージを受け取ってしまう
  - CSS の接頭辞（`bd-`）と属性（`data-bd-link`）
  - SSO の入り直しの URL に付ける印（`?betterduet=sso`）と、それに合わせた許可ルール
  - ルールセットの ID（`guard`）
- 観察の記録（E-001〜）は番号も内容も変えない

### `docs/spec/services/eclass/README.md`

段階 1 で e-class の仕様を書くための目録です。BetterE-class の `extension/manifest.json` に並ぶコンテンツスクリプトを出発点にし、`docs/BetterE-class.md`（機能の詳細。23の機能を7章に分けている）と照らし合わせて作ります。`docs/TechNote.md` は 2026-10-03 から更新されておらず、9つの JS ファイル（教材動画の保存、`utils/hls-mp4.js` など）が載っていないので、補助として使います。機能ごとに次を一覧にします。

- 機能の名前と、何ができるか
- 動くページ（URL の範囲）
- BetterE-class での実装ファイル
- 使う権限と、保存するデータ
- 段階 1 で書く仕様ファイルの名前（`features/<分類>.md`）

分類は、`docs/BetterE-class.md` の章立てをそのまま使わず、目録を作ってから決めます。今の章立てでは、ピン留め科目が「締切・課題管理」に、セクションの折りたたみが「時間割カスタマイズ」に入っていて、「その他の機能」の章もあるためです。

e-class の挙動の記録（DUET の `platform.md` に当たるもの）は、段階 1 で必要になったら作ります。

### `tests/spec.test.js` と CI

仕様の形を機械で確かめるテストを、段階 0 から CI で動かします。仕様が正本なので、壊れた仕様をコードより先に見つけるためです。確かめるのは次の点です。

- 要件の見出し（`### 接頭辞-3桁の番号`）の ID が、リポジトリ全体で重複していない
- 要件 ID の接頭辞が、`docs/spec/README.md` の一覧表にある
- 要件と文書の「状態」の行が、決められた4つのどれかで始まる。BetterDuet の仕様には `Implemented（2026-12-02 に差し戻し…）` のように後ろに説明が付いた行があるので、先頭の語だけを見る
- `Implemented` の要件に、確認の方法が書いてある。要件の中の「確認方法:」の行か、同じファイルの「確認の記録」の表にその ID の行があればよい
- 仕様書の中の相対リンクのリンク先が存在する

`P-1`、`Q-BACK-1`、`E-001`、`NOTICE-TAB-1` のような要件 ID 以外の番号は、要件の見出しとして扱いません。

CI の設定は BetterDuet の `test.yml` をもとにします。`extension/` ができるまでは、構文と書式の確認のうちファイルがあるものだけを対象にします。

### README.md

開発中であることと、e-class と DUET の両方を置き換える予定であることを短く書きます。利用者向けの手順は、公開が近づいたら書きます。

## 土台の設計の方向

段階 1 で `BASE`・`UI`・`COEX` の要件として書くときの出発点です。段階 0 では、`architecture.md` に未決事項として書きます。

- **Service Worker**: 1つの `background.js` が、共通の部品とサービスごとの部品を `importScripts` で読み込む。メッセージの `type` にサービス名の接頭辞（`duet:`、`eclass:`、`base:`）を付け、振り分けの係が該当するサービスの処理に渡す。知らない `type` には何も返さない。BetterDuet は知らない `type` にもエラーを返すので、そのまま移すと e-class のメッセージを壊す
- **保存**: キーに `deffica:` とサービス名を付ける（例：`deffica:duet:state`）。設定はサービスごとの項目を1つのキーにまとめるか、サービスごとに分けるかを段階 1 で決める
- **ページに追加する UI**: クラス名と CSS 変数に、元の拡張機能と重ならない接頭辞を付ける
- **設定画面**: 1つの設定画面に、サービスごとのまとまりを並べる。見た目は BetterE-class の設定画面に合わせる（BetterDuet もそれに合わせている）。BetterE-class の設定画面は、設定を変えると e-class のタブを再読み込みする。DUET のタブの再読み込みは GET になるので禁止されている（DUET の SET の仕様）。再読み込みは e-class のタブに限る
- **declarativeNetRequest**: ルールセットはサービスごとに分け、ルールセットの ID にサービス名を入れる。ルールの ID はルールセットごとに数えるので、元の2つのルールの ID はそのまま使える
- **e-class のメッセージ**: BetterE-class の Service Worker 宛てのメッセージ（`downloadDirect`、`downloadWithDialog`、`previewFile`）は接頭辞がなく、送る側が約8か所ある。設定画面から e-class のタブへ直接送るメッセージ（ダークモード、時間割の表示）もあり、こちらは Service Worker を通らない。どちらも振り分けの規則に合わせて名前を変える
- **設定の変更の通知**: BetterDuet の Service Worker は、`chrome.storage.onChanged` で自分の設定のキーを見張り、遮断ルールの有効・無効を合わせている。設定の保存の形を変えるときは、この見張りも合わせて変える
- **元の拡張機能との二重動作**: 検知は遅れることを前提にする。BetterDuet の遮断ルールと早期フックは、どのコンテンツスクリプトよりも先に動く。一方で、ページに残る印（`sessionStorage` の `betterduet:tab` など）は、BetterDuet が画面を1つ処理したあとにしか現れない。BetterE-class の印（`bec-`、`betterEclass-` で始まるクラスや ID）は、ページの種類と設定によっては現れない。そのため、印を見つけた時点で、すでに2つの送信の列が DUET に送っていることがある。検知の方法は次の2つから段階 1 で選ぶ
  - ページの印を見る。権限は増えないが、検知が遅れたり、検知できなかったりする
  - `management` 権限で拡張機能の一覧を読む。確実に検知できるが、インストール時の警告に「アプリ、拡張機能、テーマの管理」が増える。統合版には `tabs` や `downloads` などの警告がすでにあり、その上に1つ増える形になる

  検知したら、元の拡張機能を無効にするよう帯で知らせ、Deffica の DUET の遮断ルールを `updateEnabledRulesets` で止めて、DUET の機能を止める。同じ種類の遮断ルールが2つの拡張機能にあるときは、最後にインストールした拡張機能のルールを Chrome が使う（Chrome の declarativeNetRequest の説明に書いてある）。段階 1 で、実際の DUET でもそうなるかを実験で確かめる
- **配布用の zip**: `extension/_metadata/`（Chrome が作る、索引済みのルール）は zip に入れない。Chrome は `_` で始まる名前を予約していて、BetterE-class の過去の zip には入ってしまっていた。同梱する `vendor/mux.js` は Apache-2.0 なので、そのライセンス表示を zip に含める

## 実装担当に任せること

段階 3 以降の次の点は、仕様と実装計画の範囲で実装担当が決めてよいことにします。

- サービスのフォルダの中のファイルの分け方
- テストのファイルの分け方
- 内部の関数や変数の名前

## まだ決まっていないこと

| 内容 | 決める段階 |
|---|---|
| BetterDuet から引き継ぐ名前（着地ページのパス、保存のキー、イベント名、CSS の接頭辞など）を何に変えるか | 1 |
| 設定の保存の形（1つのキーか、サービスごとか） | 1 |
| e-class の要件 ID の接頭辞と、仕様ファイルの分け方 | 1 |
| 元の拡張機能を検知する方法（ページの印か、`management` 権限か） | 1 |
| 最後にインストールした拡張機能の遮断ルールが使われることを、実際の DUET で確かめる | 1（実験） |
| `tabs` 権限が要るか。BetterE-class では URL を指定したタブの検索、再読み込み、メッセージの送信にしか使っておらず、ホストの権限だけで足りる可能性がある | 1 |
| Prettier の幅を 1000 から 120 に変えるときに、元のコードと比べやすくする方法（整形だけのコミットを分けるなど） | 2（[実装計画](implementation-plan.md)の「移植の方法」で決定） |
| ストアの掲載情報に大学の名称を使ってよいか | 決定済み（2026-12-22、メンテナー。使ってよい。審査で指摘されたら書き換える） |
