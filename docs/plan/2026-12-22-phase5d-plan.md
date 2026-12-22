# Phase 5d (stopped notices and coexistence finish) Implementation Plan

**Goal:** BetterE-class が有効な間、Deffica の e-class の機能を止めていることを e-class のページと設定画面で知らせます。あわせて、両サービスがそろって初めて確かめられる要件のテストをそろえます。

**Spec:** `docs/spec/architecture.md`（BASE-002、BASE-003、COEX-003〜COEX-005）、`docs/spec/services/eclass/architecture.md`（ECORE-007）、`docs/plan/implementation-plan.md`（単位 5d）。ブランチ：`phase5d/finish`。追跡：Issue #33。

帯は BetterE-class にも BetterDuet にもない部品なので、移植元はありません。仕様から新しく書きます。権限とホストの権限は足しません。

## Scope

6件とも受け入れ条件に実際の Chrome での確認があるので、テストが通っても `Accepted` のままにし、テストで確かめた分だけを記録します。`Implemented` に変えるのは、下の R1〜R9 が終わったあとです。

| 要件 | この単位で作るもの | テストで確かめること | 実際の Chrome に残ること |
| --- | --- | --- | --- |
| ECORE-007 | 帯の CSS | 色の指定、表の値、コントラスト比 | 並び方、計算済みの値、フォーカスの輪郭線（R1、R2） |
| COEX-003 | 帯のスクリプト | 出す条件と文、止めている間に帯のほかに何も足さないこと | R1〜R5 |
| COEX-004 | なし（DUET の側は段階 4 で実装済み） | 戻したときのルールセット、再読み込みしないこと、次の読み込みで機能が動くこと | R6、R8 |
| COEX-005 | 設定画面の e-class の6つのカテゴリの文 | 文言、出し分け、検索に当たらないこと | R7 |
| BASE-002 | なし | キーの名前、元の拡張機能の保存データを使わないこと | R9 |
| BASE-003 | なし | 名前の接頭辞 | R1、R9 |

## こちらで決めたこと

| 決めたこと | 違っていたときに直すもの |
| --- | --- |
| NOTICE-COEX-2 の文は `eclass/utils/notices.js` の1か所に置き、帯と設定画面の両方が読む。DUET の文を `duet/core.js` に置いているのと同じ分け方にした | ファイルを1つ動かし、`manifest.json` と `popup.html` の行を直す |
| 帯のスクリプトは `manifest.json` の最後の行に、`document_end`、`all_frames` なしで足す | 行の位置を変えると、順番を見る `tests/manifest.test.js` も直す |
| スクリプトの中でも、いちばん上のページかどうかを確かめる。`manifest.json` の行だけでもフレームには入らないが、行を直したときに帯がフレームに出るのを防ぐ | 1行を消す |
| `document.body` が `<body>` 要素のときだけ帯を出す。フレームセットのページでは、`document.body` が `<frameset>` を返すためである | なし（COEX-003 の条件そのもの） |
| 色と余白は、新しく定義せず、既存の `dfe-tokens.css` を `dfe-scope` クラスで使う。ECORE-007 の表と同じ値がすでにある | 帯だけの変数を `notice.css` に定義し直す |
| 「×」の「背景なし」は、変数 `--dfe-notice-close-paper: transparent` を定義して参照する。色の指定をすべて `var(--dfe-` で始める条件と両立させるためである | `notice.css` の2行 |
| ECORE-007 にない値は小さく決めた。帯の外側の余白は 0、「×」は 24px 四方で文字は 14px、行の高さは 1.5 | `notice.css` の値だけ |
| 設定画面の e-class の文は、DUET と同じ `.coex-note` の見た目（注意の色）で出す。COEX-005 は e-class の種類を「情報」とするが、設定画面での見た目は決めていない | `popup.css` に色を1つ足す |

最後の2行は仕様が決めていないので、Q-ECORE-16 と Q-COEX-7 として仕様の「未決事項」に書きました。どちらも受け入れ条件には関わらず、メンテナーが決めます。

## Files

- 新規：`extension/eclass/notice.js`、`extension/eclass/notice.css`、`extension/eclass/utils/notices.js`、`tests/eclass-notice.test.js`、`tests/names.test.js`
- 変更：`extension/manifest.json`、`extension/popup/`（`popup.html`、`popup.js`、`popup.css` のコメント）、`tests/manifest.test.js`、`tests/popup.test.js`、`tests/service-worker.test.js`
- 文書：`docs/spec/architecture.md`、`docs/spec/services/eclass/architecture.md`、`docs/DEVELOPMENT.md`、`AGENTS.md`

## Tasks

- [x] 帯のスクリプト、CSS、`manifest.json` の行とテスト（COEX-003、ECORE-007）
- [x] 設定画面の文とテスト（COEX-005、COEX-004）
- [x] 戻したときのテスト（COEX-004）と、名前とキーのテスト（BASE-002、BASE-003）
- [x] 仕様の記録と未決事項、`AGENTS.md`、`docs/DEVELOPMENT.md`
- [ ] 監査
- [x] 実際の Chrome での確認 R1、R2、R4、R5、R6、R7、R8（2026-12-22）。同日、メンテナーが開いた Service Worker の DevTools で R3 と R9 の(2)(3)も確認（残りは R9 の(1)のページの記憶領域とネットワークの出どころ）
- [x] 確認の記録と、状態の変更（ECORE-007、COEX-004、COEX-005 を `Implemented` にした。COEX-003、BASE-002、BASE-003 は `Accepted` のまま）

## Real-Chrome checks

[5a の計画](2026-12-18-phase5a-plan.md)の「Real-Chrome checks」の Rules に従います。始める前に3つの拡張機能のオン・オフと設定を記録し、終わったら戻します。R1〜R5 は BetterE-class と Deffica を両方有効にして行います。

| # | What | Requirements |
| --- | --- | --- |
| R1 | e-class のトップページを開く。`body` の最初の要素が `#dfe-notice` で、1つだけある。`dfe-` の名前を持つ要素は帯とその中だけである。計算済みの `position` は `static`、背景色は `oklch(97% 0.004 253)`（`oklch(0.97 0.004 253)` と表示されても同じ値）、本文の文字は 13px。左の青い線、太字の見出し、右端の「×」が並び、帯は e-class のヘッダーと重ならない | COEX-003、ECORE-007、BASE-003 |
| R2 | Tab キーで「×」に移ると輪郭線が見え、Enter キーで帯が消える（キーはメンテナーが押す） | COEX-003、ECORE-007 |
| R3 | Deffica の Service Worker の DevTools で、`chrome.declarativeNetRequest.getEnabledRulesets()` に `eclass_headers` が入らない | COEX-003 |
| R4 | 設定画面でダークモードをオンにする。e-class のタブは再読み込みされない。トップページを開き直しても Deffica の `dfe-dark` は付かず、DevTools のネットワークに Deffica のスクリプトが始めたリクエストがない。設定は元に戻す | COEX-003 |
| R5 | 教材を開く。いちばん上のフレームセットにも、どのフレームにも `#dfe-notice` がない。教材を開くと学習の記録に残ることがある | COEX-003 |
| R6 | トップページに帯が出ている状態で BetterE-class を無効にする。タブは再読み込みされず、帯は残る。自分で再読み込みすると帯は出ず、締切課題の一覧などが出る。前後で `deffica:eclass:settings` と `deffica:duet:settings` が同じである | COEX-004 |
| R7 | DUET のタブを閉じてから、BetterDuet と BetterE-class を両方有効にする。設定画面を、タブで `chrome-extension://<Deffica の ID>/popup/popup.html` として開く（ツールバーから開いた画面は、`chrome://extensions` に移ると閉じる）。DUET のカテゴリに NOTICE-COEX-1、e-class のカテゴリに NOTICE-COEX-2 が出る。開いたまま BetterE-class を無効にすると、e-class の文がその場で消える | COEX-005、COEX-004 |
| R8 | BetterDuet と Deffica を両方有効にして、SSO ポータルから DUET の「お知らせ」を開き、`#dfd-notice` に NOTICE-COEX-1 が出ている状態で BetterDuet を無効にする。DUET のタブは再読み込みされず、`#dfd-notice` が残る。DUET のタブは手で再読み込みしない | COEX-004 |
| R9 | (1) Deffica だけを有効にして DUET と e-class の画面を開き、設定を1つ切り替えて戻す。`chrome.storage` の `local` と `session`、両方のページの `sessionStorage` と `localStorage`、設定画面の `localStorage` のうち、Deffica が書いたキーの名前だけを一覧し、どれも `deffica:duet:`、`deffica:eclass:`、`deffica:base:` で始まる。足した要素の名前と CSS 変数が `dfd-` か `dfe-` で始まることも見る。(2) Deffica の Service Worker の DevTools で `chrome.storage.onChanged` に届くキーの名前を表示し、設定画面で e-class のスイッチを1つ切り替える。届くのは `deffica:eclass:settings` だけである。(3) ピン留めを空、ダークモードをオフにしてから、e-class のページの `localStorage` に見本の `betterEclassPinnedCourses` を、`chrome.storage.local` に `enableDarkMode: true` を置いてトップページを開く。ピン留めは空、ダークモードはオフのままで、置いた値も変わらない。元からある値は先に控え、終わったら戻す | BASE-002、BASE-003 |

R1 のついでに、BetterE-class のダークモードがオンのときの「×」の色と、e-class の PDF や画像をタブに直接開いたときの帯の出方も見ます。どちらも受け入れ条件ではありません。帯の行は e-class のすべての URL に当たるので、`<body>` を持つページならこれらにも出ます。
