# Deffica の仕様書

Deffica は仕様駆動開発（Spec-Driven Development）で作ります。このフォルダの文書が、拡張機能がどう動くべきかを決める唯一の正本です。コードはこの仕様に従って書き、仕様にない動作はコードの側で勝手に決めません。

初めて読む人は、この README、[product.md](product.md)、[architecture.md](architecture.md) を通読してください。そのあと、作業するサービスのフォルダ（[`services/duet/`](services/duet/product.md) または [`services/eclass/`](services/eclass/README.md)）にある文書を、該当する作業をするときに引けば十分です。

## 文書の構成

仕様書は2層です。全体に共通する文書をこのフォルダ直下に置き、サービスごとの文書を `services/<サービス>/` に置きます。

| 場所 | 内容 |
|---|---|
| [product.md](product.md) | 目的、対象範囲、やらないこと、全サービスに共通する原則 |
| [architecture.md](architecture.md) | 用語、拡張機能の部品、全サービスに共通する要件（BASE、UI、COEX） |
| [`services/duet/`](services/duet/product.md) | DUET の仕様。目的と原則、用語と共通要件（CORE、NOTICE）、DUET の挙動の記録、機能ごとの要件 |
| [`services/eclass/`](services/eclass/README.md) | e-class の仕様。機能の目録、目的と原則、用語と共通要件（ECORE）、機能ごとの要件 |

## 開発の流れ

変更は必ず仕様から始めます。

1. **仕様を書く**：該当する文書に要件を追加するか、既存の要件を書き換える。状態は `Draft` にする
2. **合意する**：メンテナーが内容を確認し、`Accepted` に変える。未決事項が残っている要件は `Accepted` にしない。ただし、BetterDuet から取り込んだ DUET の要件は例外で、取り込んだ時点の `Accepted` を引き継いでいる。それらに残る未決事項は [services/duet/architecture.md](services/duet/architecture.md) の「未決事項」にまとめている
3. **実装する**：`Accepted` の要件だけを実装する。テスト名やコメント、Pull Request に要件 ID を書く
4. **完了を記録する**：実装と同じ変更の中で、状態を `Implemented` に変え、確認の方法（テスト名や手動確認の手順）を書く

実装の途中で仕様の穴や矛盾が見つかったら、コードで埋めずに作業を止め、仕様の「未決事項」に追記してから相談します。コードと仕様が食い違っている場合は、仕様が正しいものとして扱います。

## 要件の書き方

要件には、機能ごとの接頭辞と3桁の番号で ID を付けます（例：`TAB-001`）。一度振った ID は、要件を削除しても再利用しません。

```markdown
### TAB-001 古いタブからメニューを押しても遷移できる

- 状態: Draft
- 優先度: 必須

別のタブで画面を進めたあとに、古いタブのサイドメニューを押しても、エラーにならず目的の画面が開く。

受け入れ条件:
- タブ A でホームを開いたまま、タブ B で「お知らせ」を開く。その後タブ A で「よくある質問」を押すと、タブ A に「よくある質問」が表示される
- どちらのタブもログアウトされない

確認方法: （Implemented にするときに書く）
```

- **状態**：`Draft`（検討中）、`Accepted`（実装してよい）、`Implemented`（実装と確認が済んだ）、`Deprecated`（廃止。理由を書いて残す）
- **優先度**：`必須`（これがないと機能として成り立たない）、`推奨`（あるべきだが、後回しにできる）
- **受け入れ条件**：誰が試しても同じ判定になるよう、操作と結果で書く。「快適に」「適切に」のような判定できない言葉は使わない

## 要件 ID の接頭辞

接頭辞は、リポジトリ全体で重ならないようにします。新しい接頭辞は、この表に書いてから使います。一度振った ID は再利用しません。

| 接頭辞 | 範囲 | 置き場所 |
|---|---|---|
| `BASE` | 共通の土台（Service Worker の振り分け、保存の場所と名前、ページに追加する UI の名前、ルールセット、manifest の組み立て、設定の変更の伝え方、配布用の zip） | `architecture.md` |
| `UI` | 設定画面（ツールバーのアイコンから開く画面） | `architecture.md` |
| `COEX` | 元の拡張機能と同時に有効になったときの扱い | `architecture.md` |
| `CORE`、`NOTICE`、`TAB`、`GUARD`、`BACK`、`LINK`、`SET` | DUET の機能。BetterDuet の ID と番号をそのまま引き継ぐ | `services/duet/` |
| `ECORE` | e-class の共通の要件（設定の項目、メッセージ、フレームと `postMessage`、保存名、お知らせ帯） | `services/eclass/architecture.md` |
| `FILE` | e-class のファイルと添付資料の閲覧と保存 | `services/eclass/features/files-and-attachments.md` |
| `VIDEO` | e-class の教材動画の保存と再生 | `services/eclass/features/textbook-video.md` |
| `MSG` | e-class のメッセージ | `services/eclass/features/messages.md` |
| `DUE` | e-class の締切の表示 | `services/eclass/features/deadlines.md` |
| `TOP` | e-class のトップページ（科目一覧）の整理 | `services/eclass/features/course-top.md` |
| `PAGE` | e-class のコースページの整理 | `services/eclass/features/course-page.md` |
| `QUIZ` | e-class の小テスト | `services/eclass/features/quiz.md` |
| `LOOK` | e-class の見た目（ダークモード、フッター） | `services/eclass/features/appearance.md` |

別のサービスの要件をほかの文書から参照するときは、「DUET の CORE-001」のようにサービス名を添えます。

## 要件 ID 以外の番号

仕様書には、要件 ID のほかに次の番号があります。これらはサービスの中で付ける番号で、リポジトリ全体での重複は確認しません。

| 番号 | 意味 |
|---|---|
| `G-1` | Deffica 全体の原則。DUET の `P-` と重ならないよう、`G-1` から振る |
| `P-1` | サービスごとの原則。DUET の P-1〜P-5 は番号を変えない |
| `Q-<機能>-<番号>` | 未決事項（例：`Q-BACK-1`） |
| `E-001` | 観察の記録 |
| `NOTICE-<機能>-<番号>` | お知らせの文言（例：`NOTICE-TAB-1`）。要件の NOTICE-001 と NOTICE-002 とは別 |

## 未決事項の扱い

決まっていないことは、各ファイルの「未決事項」の節に `Q-<機能>-<番号>` の形で書き、選択肢と、それぞれを選んだ場合の影響を添えます。決まったら答えを書き込み、関係する要件に反映します。決定の理由は消さずに残します。

## 仕様の形の確認

仕様書の形は、次のコマンドで確認します。

```
node tools/spec-lint.js docs/spec
```

問題がなければ何も出力せず、終了コード 0 で終わります。確認する内容は次のとおりです。

- 要件の見出し（`### CORE-001` のような `### ` で始まる ID つきの見出し）の接頭辞が、この README の「要件 ID の接頭辞」の表にある
- 要件 ID が、リポジトリ全体で重複していない
- すべてのファイルの `- 状態:` の行（文書全体の状態を示す行も含む）が、`Draft`、`Accepted`、`Implemented`、`Deprecated` のどれかで始まる
- 要件の見出しの下に `- 状態:` の行がある
- `Implemented` の要件に、`確認方法:` の行があるか、「確認の記録」の見出しの下の表に行がある。表は要件と同じファイルにあり、見出しの文字はちょうど「確認の記録」である必要がある（「BetterDuet での確認の記録」は数えない）
- 本文の `[文字](パス)` の形の相対リンクが、実在するファイルを指している

コードブロックとインラインコードの中は確認の対象外です。見出しの行にあるリンクと、`[文字][参照]` の形の参照リンクも確認しません。同じ確認は `node --test tests/*.test.js` の中でも実行されるので、仕様の形が崩れるとテストが失敗します。
