# e-class の目的と原則

- 状態: Accepted
- 最終更新: 2026-12-11

## 目的

e-class（WebClass）は、同志社大学の授業で使う学習管理システムです。教材や添付ファイルを開くたびにポップアップやダウンロードが起きる、締切が近い課題を科目ごとに開いて確かめる必要がある、教材の動画を節ごとに手で再生し直す、といった手間があります。

Deffica は、BetterE-class v1.8.4 が e-class に足していた機能を、1つも減らさずに引き継ぎます。ファイルをブラウザの中で開いて保存しやすくし、締切や科目を見つけやすくし、教材の動画や小テストを扱いやすくします。e-class のサーバーの動きは変えず、ページに部品を足し、ページの動きを差し替えることで実現します。

## 対象

- 対象のサイト：`eclass.doshisha.ac.jp` 以下。`http` と `https` の両方を対象にする（BetterE-class の `manifest.json` の `matches` が `*://eclass.doshisha.ac.jp/…` の形であるため）。ページの中のフレーム（同じホストのページ）も対象にする
- 対象のブラウザ：Google Chrome 111 以降（Manifest V3。理由は [../../architecture.md](../../architecture.md) の BASE-005）
- 対象の利用者：e-class を使う同志社大学の学生

## 含める機能

機能の一覧と、どのページで動くかは、[README.md](README.md)（機能の目録）にあります。要件は、次の仕様ファイルに分けて書きます。共通の部品と要件は [architecture.md](architecture.md) に置きます。

| 機能の分類 | 仕様ファイル | 要件 ID の接頭辞 | できるようになること |
|---|---|---|---|
| ファイルと添付資料 | `features/files-and-attachments.md` | `FILE` | レポートや添付資料を、ダウンロードやポップアップにせず新しいタブで開く。添付ファイルや教材の資料を、ボタン1つで保存する、保存先を選んで保存する、プレビューする |
| 教材の動画 | `features/textbook-video.md` | `VIDEO` | ストリーミング配信の教材動画を MP4 で保存する、全節をつないで保存する。動画を次の節へ続けて再生する、ミュートで再生する |
| メッセージ | `features/messages.md` | `MSG` | メッセージをポップアップではなく通常のタブで開く。受信箱のメッセージをまとめて既読にする |
| 締切 | `features/deadlines.md` | `DUE` | 締切が近い課題の警告を目立たせる。トップページに締切が近い課題の一覧を出す |
| トップページ | `features/course-top.md` | `TOP` | 科目をピン留めする。科目一覧のセクションを折りたたむ。時間割表の土曜日と6・7限を隠す |
| コースページ | `features/course-page.md` | `PAGE` | コースページに目次を出す。タイムラインを折りたたむ。トップページへ戻るボタンを足す |
| 小テスト | `features/quiz.md` | `QUIZ` | 小テストの問題をクリップボードにコピーする。全問題をまとめてコピーするか、テキストファイルに保存する |
| 見た目 | `features/appearance.md` | `LOOK` | e-class をダークテーマで表示する。ページ下部に Deffica のバージョンを表示する |

仕様ファイルの分け方の理由は、[README.md](README.md) の「分類の案」にあります。機能のオン・オフを切り替えるスイッチは、Deffica の設定画面（[../../architecture.md](../../architecture.md) の UI-001）の「e-class」の見出しの下に並べます。並べ方は [architecture.md](architecture.md) の ECORE-002 が決めます。

## 原則

### 全サービス共通の原則

e-class の機能も、Deffica 全体の原則に従います（[../../product.md](../../product.md)）。

- G-1 データを外に出さない：e-class の画面から読んだ情報（科目名、課題、メッセージ、教材のファイルなど）を、e-class の外へ送りません。DUET へ送ることもしません。保存するのは、設定と、ピン留め科目のように利用者が選んだ画面の状態だけで、`chrome.storage.local` の `deffica:eclass:` で始まるキーに置きます（BASE-002）
- G-2 前提が崩れたらサービス本来の動作に戻す：e-class の HTML が変わって、拡張機能が前提にしている要素やフレームが見つからない場合、その機能は何もせず、e-class 本来の表示と動きに任せます

### e-class だけの原則

e-class だけに当てはまる原則です。番号は e-class の中で振り、DUET の P-1〜P-5 とは別のものです。ほかの文書から引くときは、「e-class の P-1」のようにサービス名を添えます。

#### P-1 e-class への裏のリクエストは、ページの読み込みか利用者の操作にひも付ける

拡張機能が e-class へ裏でリクエストを送るのは、e-class のページを読み込んだときか、利用者がボタンを押したときだけにします。決まった間隔での取得、ページを開いていない間の巡回、セッションを延ばすための通信はしません。

BetterE-class v1.8.4 が裏で送るリクエストは、次の4種類です。どれもこの原則に収まり、Deffica でもそのまま残します。どれも、DUET の URL には送りません（P-3、[architecture.md](architecture.md) の ECORE-008）。

- トップページを読み込んだときに、締切課題リストが、科目ごとに課題の締切を取りに行く（`DUE`）
- 保存やプレビューのボタンを押したときに、Service Worker が `loadit.php` や `file_down.php` の中間ページ（[architecture.md](architecture.md) の用語）を取りに行き、本物のファイルの URL を探す（`FILE`）
- 添付ファイルの「ダウンロード」を押したときに、リンク先が中間ページでなければ、コンテンツスクリプトがファイルを資格情報（Cookie）付きで取りに行き、リンクの `download` 属性で保存する（`FILE`。BetterE-class の `attachment-opener.js:412-432`）
- 教材動画の保存ボタンを押したときに、動画の配信のファイルを取りに行く（`VIDEO`）

締切課題リストは、残り時間の表示を1分ごとに更新しますが、更新のたびに e-class へは送りません。e-class にはセッションを1つに保つ制約がないため、DUET の P-1、P-2、P-4（送信を1つの経路に集める、利用者の操作にひも付いたリクエストだけを送る、送ったら壊れる操作は送らない）は e-class には当てはめません（[../../product.md](../../product.md) の「サービスごとの原則」）。

#### P-2 フレームと `postMessage` では、送り元を確かめる

e-class の教材と小テストのページは、フレームを重ねて作られています。拡張機能の部品は、フレームをまたいで `postMessage` でやり取りします。受け取る側は、届いたメッセージの送り元のオリジンが e-class であることを確かめてから扱います。また、フレームの重なりの深さを1段と決めつけず、名前で探します。見つからないときは何もしません（G-2）。決まりの詳細は [architecture.md](architecture.md) の ECORE-005 にあります。

#### P-3 DUET のタブに触れない

e-class の機能は、DUET のタブを再読み込みせず、DUET のタブにメッセージを送らず、DUET へリクエストを送りません。DUET は、再読み込み（DUET への GET）や、DUET の現在の画面に合わない送信を1回でも受けると、すべてのタブでログアウトするためです（DUET の [platform.md](../duet/platform.md)）。

- 設定を変えたときに再読み込みし、メッセージを送るのは、e-class のタブだけにする（[../../architecture.md](../../architecture.md) の UI-003）
- タブを探すときは、URL の指定を `*://eclass.doshisha.ac.jp/*` の中に収める
- e-class の機能が自分から始めるリクエスト（Service Worker の保存とプレビュー、コンテンツスクリプトのファイルの取得、教材動画の取得、締切課題リストの締切の取得（DUE-004）、受信箱の「すべて既読にする」のフォームの送信（MSG-003、MSG-004））は、DUET の URL に向けない。Deffica は DUET のホストの権限も持つので、e-class の教材に DUET へのリンクがあると、DUET のセッションの Cookie が付いた GET が DUET に届くためである。BetterE-class はホストを確かめていなかったので、Deffica で確かめを足す（[architecture.md](architecture.md) の ECORE-008）
- e-class 自身のボタンを押させる移動（教材の連続再生で次の節へ移る VIDEO-005、小テストの問題を集めるときの問題の切り替え QUIZ-003）は、送り先を e-class のページが決め、Deffica は URL を渡さない。ECORE-008 の確かめの対象にせず、残りの危険は、BetterE-class と同じく受け入れる（[architecture.md](architecture.md) の Q-ECORE-14 の末尾）

## やらないこと

- 元の拡張機能にない新機能（[../../product.md](../../product.md) の「やらないこと」）。移植が終わってから、仕様を書いて検討する
- 元の拡張機能からの設定と画面の状態の引き継ぎ。BetterE-class の `betterEclass_` で始まるキーも、古い版が置いていたページの `localStorage` の値も読まない（BASE-002）
- e-class 側のデータを変える操作の自動化。課題や小テストの解答の提出、メッセージの送信は、利用者が e-class の画面で行う。一括既読（`MSG`）は、利用者がボタンを押したときに e-class 自身の「既読にする」を送るだけである。小テストの問題を集める機能（QUIZ-003）は、e-class の問題の切り替えボタンを押すので、e-class が表示中の問題の解答を保存することがある。Deffica は解答の欄に入力せず、提出のボタンも押さない
- e-class の画面デザインの全面的な作り直し。ダークモード（`LOOK`）は、e-class の配色を暗く置き換えるだけで、配置は変えない
