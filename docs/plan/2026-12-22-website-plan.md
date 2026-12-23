# PR サイト 実装計画

**目標：** Deffica の PR サイトを `website/` に作り、`dist` を置くだけで公開できる状態にする。

**構造：** Astro で静的な2ページ（`/` と `/privacy/`）を出力する。デモの状態は表示から切り離した純関数で計算し、ブラウザ側の小さなスクリプトが状態を画面に描く。Deffica の部品の見た目は `extension/` の CSS をビルドのときに読み込む。

**使うもの：** Astro 7、TypeScript strict、pnpm、Node.js 組み込みのテスト

**設計：** [2026-12-22-website-design.md](2026-12-22-website-design.md)

## 全体の決まり

- npm の依存とビルドは `website/` の中だけに置く。`extension/`、`tools/`、`tests/` は変えない
- サイト以外への通信をしない。フォントは同梱し、解析や外部スクリプトを入れない
- 氏名、科目名、教材名はすべて架空のものにする。残り時間は固定の文字にし、日付を出さない
- お知らせの文言は `extension/duet/core.js` の `NOTICES` と同じにし、テストで比べる
- 効果は「ログアウトされにくくする」と書き、必ず防げるとは書かない
- ブラウザのウィンドウの絵は描かない。タブと「戻る」「再読み込み」は、文字の付いたデモの操作部品にする
- 公開の作業はしない

## ファイル

| パス | 役割 |
|---|---|
| `website/package.json`、`astro.config.mjs`、`tsconfig.json` | プロジェクトの設定 |
| `website/src/config.ts` | 導入ボタンの URL と文言、リポジトリの URL、バージョン（`extension/manifest.json` から読む） |
| `website/src/demo/duet-model.ts` | DUET のデモの状態と遷移（純関数） |
| `website/src/demo/duet-view.ts` | 状態を描き、操作を受け取る |
| `website/src/demo/eclass-model.ts` | 架空の科目、締切、時間割、教材と、ピン留めの切り替え（純関数） |
| `website/src/demo/eclass-view.ts` | e-class のトップページ、科目ページ、教材の画面を描く |
| `website/src/demo/dom.ts` | 要素とアイコンを作る補助 |
| `website/src/lib/links.ts` | Markdown の相対リンクを GitHub の URL に変える |
| `website/src/components/`、`layouts/`、`pages/`、`styles/` | ページの部品と見た目 |
| `website/tests/*.test.ts` | テスト |

## 作業

### 1. 土台

- [ ] `website/` に設定を置き、`pnpm install`、`pnpm check`、`pnpm build` が通ることを確かめる
- [ ] `.gitignore` に `website/node_modules/`、`website/dist/`、`website/.astro/`、`.hallmark/` を加える

### 2. DUET のデモの状態

`duet-model.ts` が出すもの：

- `createSession(deffica: boolean): DuetState`
- `openMenu(state, tab, screen)`、`openCourse(state, tab)`、`reload(state, tab)`、`goBack(state, tab)`、`reopen(state, tab)`、`restart(state)`、`dismiss(state, tab)`。どれも新しい `DuetState` を返す
- `NOTICES`：`TAB-1`、`BACK-1`、`GUARD-1`

先に `duet-model.test.ts` を書き、失敗を見てから実装する。確かめること：

- [ ] オフ：タブ2で移ったあとタブ1でメニューを押すと `move-error`、続けてタブ2でメニューを押すと `auth-error`
- [ ] オフ：古いタブで科目の行を押しても同じ `move-error` になる
- [ ] オフ：再読み込みで `auth-error`。「戻る」は警告だけで、画面は変わらない
- [ ] オン：交互にメニューを押しても、どのタブもエラーにならない（TAB-001）
- [ ] オン：古いタブで科目の行を押すと画面はそのままで NOTICE-TAB-1、`reopen` のあとは科目の画面へ進める（TAB-002）
- [ ] オン：再読み込みで同じ画面。科目の画面からは一覧に戻り NOTICE-GUARD-1（GUARD-002）
- [ ] オン：ホーム → お知らせ → よくある質問 で「戻る」を2回押すとホーム、3回目は NOTICE-BACK-1（BACK-002、BACK-003）
- [ ] オン：科目の画面の「戻る」は登録科目一覧
- [ ] エラーの画面では、「最初からやり直す」以外の操作で状態が変わらない
- [ ] `NOTICES` の文言が拡張機能と一致する

### 3. DUET のデモの画面と冒頭

- [ ] 見出し、1文、導入ボタン、デモを置く。1280×800 で見出しからデモのタブまで見える
- [ ] 手順の表示と完了の印、`role="alert"` と `role="status"` での読み上げ、タブの矢印キー

### 4. e-class のデモ

`eclass-model.ts` が出すもの：`COURSES`、`DEADLINES`、`TIMETABLE`、`SECTIONS`、`togglePin(pins, courseId): string[]`、`visibleDays(hideSaturday)`、`visiblePeriods(hideLate)`

- [ ] ピンは押すと末尾に加わり、もう一度押すと外れる。土曜日、6・7限の非表示が時間割に反映される（テストする）
- [ ] 目次は開閉と、教材の行への移動ができる。移動ではデモの中だけをスクロールする
- [ ] 教材の画面の「保存」は「デモのため、ファイルは保存されません」と表示する

### 5. ページの残りとプライバシーポリシー

- [ ] そのほかの機能、安心して使うために、導入の手順と移行、よくある質問、フッター
- [ ] `/privacy/` は `docs/store/privacy-policy.md` を読む。`../../SECURITY.md` が GitHub の URL になることをテストする
- [ ] スクリプトが動かないときは、日付の写っていない画像を出す

### 6. 規約と CI

- [ ] `AGENTS.md` と `CONTRIBUTING.md` に、`website/` だけの例外を書く
- [ ] CI に `website` のジョブを加える。既存のジョブは変えない

### 7. 確認

- [ ] `dist` を静的なサーバーで開き、オンとオフの全操作、キーボード操作、スクリプトなし、動きを減らす設定、幅 320px と 1280×800 を確かめる
- [ ] サイト以外への通信と 404 が 0 件であることを確かめる
- [ ] 新しいサブエージェントが監査し、指摘を直す

## 特に確かめる点

- 操作の途中で Deffica のスイッチを切り替えたとき：古い状態を持ち越さず、最初の画面から始まる
- 「戻る」を続けて押したとき：先頭で止まり、お知らせが出る
- 3件以上のピン留めを外して0件になったとき：空の枠を残さない
- 狭い画面：ページ全体が横に動かず、デモの枠の中だけが動く
- 科目の画面で再読み込みしたとき：一覧に戻った理由が分かる
