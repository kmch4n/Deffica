# e-class の機能の目録

- 状態: Accepted
- 最終更新: 2026-12-11

この文書は、BetterE-class v1.8.4 の機能を一覧にした目録です。要件ではありません。e-class の要件を書くときの出発点で、「どの機能が、どのページで、どのファイルで動き、何を保存するか」を引くために使います。要件（`### XX-001` の形の見出し）は、ここには書きません。

e-class の仕様は、次の文書に分かれています。

| 文書 | 内容 |
|---|---|
| この文書 | BetterE-class v1.8.4 の機能の目録 |
| [product.md](product.md) | e-class の目的、対象、e-class だけの原則（P-1〜P-3） |
| [e-class の architecture.md](architecture.md) | 用語、部品、共通の要件（ECORE）、未決事項（Q-ECORE） |
| `features/<分類>.md` | 機能ごとの要件。下の「分類の案」の8つのファイルに分ける |

目録の中のキー名（`betterEclass_<キー>`、`betterEclass_ui_<キー>`）と CSS の名前は、BetterE-class での名前です。Deffica での名前は BASE-002、BASE-003（[../../architecture.md](../../architecture.md)）と [e-class の architecture.md](architecture.md) が決めます。

## 目録の作り方と読み方

次の順で作りました。

1. BetterE-class の `extension/manifest.json` の `content_scripts`、`background`、`action`（ツールバーのアイコンから開く設定画面）、`declarative_net_request`（`rules.json`）を出発点にした
2. `docs/BetterE-class.md`（機能の詳細。23の機能を7章に分けている）と照らし合わせた
3. `docs/TechNote.md` を補助に使った。2026-10-03 から更新されておらず、9つの JS ファイル（`course-timeline-toggle.js`、`quiz-attachment-buttons.js`、`quiz-export-controller.js`、`textbook-panel.js`、`textbook-video-autoplay.js`、`textbook-video-download.js`、`utils/expand-transition.js`、`utils/hls-mp4.js`、`utils/ui-state.js`）が載っていない
4. 動くページ、使う権限、保存するデータ、設定の項目は、コードで確かめた

表の読み方です。

- ホストは、どの機能も `eclass.doshisha.ac.jp` です。表のパスは、このホストの下のパスです。`manifest.json` の `matches` は `*://eclass.doshisha.ac.jp/…` の形で、`http` も `https` も対象です
- 「トップページ」は `/webclass/`、`/webclass/?*`、`/webclass/index.php*` の3つです（科目一覧が出るページ）。「コースページ」は `/webclass/course.php/*` です
- 「全フレーム」と書いたものは、`all_frames: true` で、ページの中のフレームでも動きます。e-class の教材や小テストの画面は、フレームを重ねて作られています。書いていないものは、いちばん上のページだけで動きます
- 権限は、`manifest.json` の `permissions` にあるものと、ホストの権限（`*://eclass.doshisha.ac.jp/*`）です。ホストの権限は、すべての機能が使うので、表には書きません。`storage` は、設定や画面の状態を保存するすべての機能が使うので、保存するデータの列に書いたものは `storage` を使うと読んでください
- 設定の項目は、設定画面のスイッチです。保存するキーは `betterEclass_<キー>` の形で、`chrome.storage.local` に入ります（例：`enableNewTab` は `betterEclass_enableNewTab`）。表には `<キー>` の部分だけを書きます。`utils/settings.js` は、読むときに `chrome.storage.sync` と、接頭辞のない古いキーも見て、見つかった値を新しいキーへ移します
- 画面の状態（折りたたみの開閉など）は、設定とは別に `betterEclass_ui_<キー>` の形で `chrome.storage.local` に入ります（`utils/ui-state.js`）。表には `ui_<キー>` と書きます
- 「（文書になし）」は、`docs/BetterE-class.md` に書かれていないが、コードにある機能です

## 機能の一覧

仕様ファイルの列は、段階 1 で書いた仕様ファイル（`features/<分類>.md`）の名前です。目録を作ったときに仮に付けた名前で、どれもこの名前のまま書きました。理由は「分類の案」に書きます。

| 機能 | できること | 動くページ（URL の範囲） | 実装ファイル | 権限 | 保存するデータ（キー名） | 仕様ファイル（仮） |
|---|---|---|---|---|---|---|
| レポートをブラウザで直接閲覧 | 提出済みレポートのファイルを、ダウンロードにせず、ブラウザの中で表示する。e-class の応答から `Content-Disposition` ヘッダーを外して実現する | `/webclass/course.php/*/my-reports*`（メインフレームとサブフレームの応答） | `rules.json`（ルール id 1。`ruleset_1`） | `declarativeNetRequest` | なし。設定で切れない（常にオン） | files-and-attachments.md |
| レポートのファイルを新しいタブで開く | レポート一覧のファイルへのリンクに `target="_blank"` を付け、新しいタブで開く。ファイルらしい URL は、パスに `/download` を含む、クエリ名が `file` などである、拡張子が一覧にある、のどれか。科目内の通常のリンクに付いた `_blank` は外す | `/webclass/course.php/*/my-reports*` | `content.js` | なし | 設定 `enableNewTab`（既定オン）。切り替えると、開いている e-class のタブを再読み込みする | files-and-attachments.md |
| 添付資料を新しいタブで開く（ポップアップ防止） | `onclick` に `filedownload` を含む添付資料のリンクを、ポップアップウィンドウではなく新しいタブで開く | `/webclass/loadit.php*`、`/webclass/txtbk_show_text.php*`、小テストの4ページ（`qstn_frame.php*`、`dqstn_answer.php*`、`dqstn_button.php*`、`dqstn_question.php*`）。すべて全フレーム | `attachment-opener.js` | なし | 設定 `enableAttachmentTab`（既定オン）。切り替えると e-class のタブを再読み込みする | files-and-attachments.md |
| 添付ファイルと PDF の保存ボタン | 添付ファイルや「別ウインドウ」の PDF リンクの横に、「ダウンロード」「保存先を選ぶ」「プレビュー」のボタンを足す。小テストでは、左の列（`button` フレーム）にまとめて出す。`loadit.php` や `file_down.php` の中間ページは、背景のスクリプトが取りに行き、本物のファイルの URL を探す | 「添付資料を新しいタブで開く」と同じ5種類のページ。全フレーム | `attachment-opener.js`、`background.js`、`file-actions.css` | `downloads` | 設定 `enableDirectDownload`（既定オン）。切り替えると e-class のタブを再読み込みする | files-and-attachments.md |
| 教材の操作パネルと目次の保存ボタン | 教科書ページの目次の上に、選んでいる節の「保存」「保存先」「表示」を並べたパネルを出す。目次の行にある添付ファイルにも、同じ3つの操作をアイコンのボタンで出す。「表示」の PDF は、背景のスクリプトが `_preview=1` を付けた URL を新しいタブで開き、`rules.json` が `Content-Disposition` を外す | `/webclass/txtbk_show_chapter.php*`（全フレーム）。PDF の URL は `/webclass/loadit.php?action=providePDF*`（全フレーム）のフレームが探して、親のフレームへ `postMessage` で渡す。プレビューの応答は、URL に `_preview=1` を含むもの全部 | `textbook-panel.js`、`textbook-chapter-buttons.js`、`textbook-loadit-extractor.js`、`textbook-panel.css`、`background.js`、`rules.json`（ルール id 2） | `declarativeNetRequest`、`downloads` | 設定 `enableDirectDownload`（既定オン。ボタンの表示を決める） | files-and-attachments.md |
| 課題・小テストの添付ファイルの保存ボタン（文書になし） | 課題や小テストの解答画面にある添付ファイル（`file_down.php` へのリンクで `target="download"`）の横に、保存と「保存先を選ぶ」のボタンを足す | `qstn_frame.php*`、`dqstn_answer.php*`、`dqstn_button.php*`、`dqstn_question.php*`（全フレーム。動くのは名前が `answer` のフレーム） | `quiz-attachment-buttons.js`、`file-actions.css` | `downloads` | なし。`enableDirectDownload` を見ない（常にオン）。見るのは `debugMode` だけ | files-and-attachments.md |
| 教材動画を MP4 に変換して保存 | ストリーミング（HLS）配信の節で、保存ボタンを押すと、ブラウザの中で動画を MP4 に変換して保存する。保存前に、映像と音声の欠落、長さの不一致、未対応の形式（MP3 音声、HEVC 映像、暗号化、音声が別配信）を検査し、壊れたファイルは保存せず、理由を表示する。保存先は、保存先を選ぶ画面（`showSaveFilePicker`）かリンク保存。`downloads` は使わない | `/webclass/txtbk_show_chapter.php*`（全フレーム） | `textbook-video-download.js`、`utils/hls-mp4.js`、`vendor/mux.js/mux-mp4.min.js`、`textbook-chapter-buttons.js`、`textbook-panel.js` | なし（動画の配信 URL へ `fetch` で `credentials: "include"` を付けて取りに行く） | なし。ボタンの表示は `enableDirectDownload` に従う | textbook-video.md |
| 教材の全動画の結合保存 | 動画が2本以上ある教材の操作パネルに「全N本を結合して保存」を足し、全節の動画を順に1つの MP4 にする。節ごとに解像度や音声の形式が違うと結合できず、どの節がどう違うかを表示する | `/webclass/txtbk_show_chapter.php*`（全フレーム） | `textbook-video-download.js`、`utils/hls-mp4.js`、`vendor/mux.js/mux-mp4.min.js`、`textbook-panel.js` | なし | 設定 `enableVideoMergeDownload`（既定オフ）。すぐ反映（再読み込みなし） | textbook-video.md |
| 教材動画の連続再生 | 動画が終わると次の節へ進み、続けて再生する。1つの節に複数の動画があれば順に再生し、最後の節で止まる。自動再生の制限にかかったときはミュートで再生し、動画の下に案内を出す | `/webclass/txtbk_show_chapter.php*`（章のフレーム。連続再生の指揮をとる）と `/webclass/txtbk_show_text.php*`（内容のフレーム。動画の終了を知らせ、再生の指示を受ける）。どちらも全フレーム | `textbook-video-autoplay.js` | なし | 設定 `enableVideoAutoAdvance`（既定オフ）。すぐ反映 | textbook-video.md |
| 教材動画のミュート状態の引き継ぎ | 動画をミュートにすると、次の動画や次の節の動画もミュートで始まる。ミュートを外すと、次からは音ありで始まる。教材を開いている間だけ有効 | 連続再生と同じ2種類のページ | `textbook-video-autoplay.js` | なし | なし（ページの中のメモリだけ）。設定なしで、常にオン | textbook-video.md |
| 教材動画のミュート再生 | 教材の動画を、いつもミュートで始める。連続再生がオフでも、自分で再生した動画に効く。オンの間は、ミュート状態の引き継ぎより優先する | 連続再生と同じ2種類のページ | `textbook-video-autoplay.js` | なし | 設定 `enableVideoMute`（既定オフ）。すぐ反映 | textbook-video.md |
| メッセージをタブで開く | メッセージの画面を、ポップアップウィンドウではなく通常のタブで開く。メッセージ画面どうしの移動は同じタブで、それ以外から開くときは新しいタブで開く。`openMessageWindow(...)` と `openMessage(...)` の呼び出しを捕まえて実現する | `/webclass/*`（全フレーム。ページの読み込みより先に動く） | `message-interceptor.js` | なし | 設定 `preventMessagePopup`（既定オン）。切り替えると e-class のタブを再読み込みする | messages.md |
| メッセージの一括既読 | 受信箱の「ダウンロード」ボタンの右に「すべて既読にする」を足す。表示中のページのメッセージ（最大30件）を選んで、e-class 自身の「既読にする」を送る | `/webclass/messages.php/inbox*`、`/webclass/messages.php/course/*/inbox*` | `message-tools.js` | なし | なし。設定なしで、常にオン | messages.md |
| 締切警告の強調表示 | 科目一覧に e-class が出す「締切が近い課題があります。」を、時計マーク付きの赤い札にして目立たせる。判定は e-class に任せる（公開中で、締切まで7日以内の課題がある科目） | `/*`（e-class のすべてのページ。ページの読み込みより先に動く） | `deadline-highlight.js`、`deadline-highlight.css`、`bec-tokens.css` | なし | 設定 `enableDeadlineHighlight`（既定オン）。切り替えると e-class のタブを再読み込みする（締切課題リストと共通の設定） | deadlines.md |
| 締切課題リスト | トップページの右の列に、締切が近い課題の一覧を出す。科目名（科目ページへのリンク）、未提出の課題名、残り時間（1分ごとに更新）と締切日時を並べ、締切が近い順に並べる。残り24時間を切ると赤字。提出済みは出さない。詳細を取れなかった科目は、科目名だけを出す。詳細は、同じオリジンの `/webclass/ip_mods.php/plugin/score_summary_table/contents?group_id=<科目ID>` へ `fetch`（5秒で打ち切り）して得る | トップページ | `deadline-list.js`、`utils/deadline-api.js`、`deadline-list.css`、`side-widgets.css`、`utils/icons.js` | なし | なし。設定は `enableDeadlineHighlight` と共通 | deadlines.md |
| 科目のピン留め | 科目名の横のピンのアイコンで、科目をピン留めする。右の列の「ピン留め科目」に並び、×かもう一度ピンを押すと外れる。科目は、科目 ID（`course.php/<ID>`）で見分ける（ログインごとに URL に付くトークンは無視する） | トップページ | `pinned-courses.js`、`pinned-courses.css`、`side-widgets.css`、`utils/ui-state.js`、`utils/icons.js` | なし | `ui_pinnedCourses`（`{name, url}` の配列）。初回だけ、旧版がページの `localStorage` に置いていた `betterEclassPinnedCourses` から移す。設定なしで、常にオン | course-top.md |
| 科目一覧のセクションの折りたたみ | 見出しを押して、セクションを閉じたり開いたりする。対象は、管理者からのお知らせ（`adminNotices`）、参加している科目（`courseSchedule`。フィルターのフォームと時間割表を含む）、その他の科目（`otherCourses`）、表示する学期（`semesterFilter`）の4つ | トップページ | `collapsible-sections.js`、`collapsible.css`、`bec-controls.css`、`utils/expand-transition.js`、`utils/ui-state.js`、`utils/icons.js` | なし | `ui_collapsedSections`（セクション名から閉じているかどうかへの対応）。初回だけ、旧版の `localStorage` の `betterEclassCollapsedSections` から移す。設定なしで、常にオン | course-top.md |
| 土曜日を非表示 | 時間割表の土曜日の列を隠す | トップページ（`#schedule-table`） | `schedule-customizer.js` | なし | 設定 `hideSaturday`（既定オフ）。設定画面が開いている e-class のタブへメッセージ（`scheduleSettingsChanged`）を送って、すぐ反映する | course-top.md |
| 6・7限を非表示 | 時間割表の6限と7限の行を隠す | トップページ（`#schedule-table`） | `schedule-customizer.js` | なし | 設定 `hide67thPeriod`（既定オフ）。反映は土曜日と同じ | course-top.md |
| コースの目次 | コースページの左の列（タイムラインの下）に目次を出す。教材の種類のアイコン、未読の青い点、「New」、利用できない教材の鍵、スクロールに合わせた強調、読んでいる回と前後の回（合わせて3回分）の自動の展開と折りたたみ（自分で開閉した回は動かさない）、すべて開く・閉じるのリンクを持つ。e-class 本来の目次は隠す | コースページ | `course-toc-sidebar.js`、`course-sidebars.css`、`bec-tokens.css`、`bec-controls.css`、`utils/material-icons.js`、`utils/icons.js` | なし | 設定 `enableTocSidebar`（既定オン）。切り替えると、コースのページを再読み込みする | course-page.md |
| タイムラインの開閉 | コースページの「タイムライン」の見出しを押して、閉じたり開いたりする。閉じた状態を覚える | コースページ | `course-timeline-toggle.js`、`utils/expand-transition.js`、`utils/ui-state.js`、`utils/icons.js` | なし | `ui_courseTimelineCollapsed`（真偽値）。設定なしで、常にオン | course-page.md |
| E-class Top ボタン | コースページの「Top」ボタン（`scrollGoTop()`）の隣に、トップページ（`/webclass/`）へ戻る「E-class Top」ボタンを足し、2つを中央に寄せる | コースページ | `eclass-top-button.js` | なし | なし。設定なしで、常にオン | course-page.md |
| 小テストの問題をコピー | 表示中の問題の問題文と選択肢を、クリップボードにコピーする。成功するとボタンにチェックの印が出て、失敗したときは理由を出す | 小テストの4ページ（`qstn_frame.php*`、`dqstn_answer.php*`、`dqstn_button.php*`、`dqstn_question.php*`）。全フレーム。動くのは名前が `question` のフレーム | `quiz-copy-button.js`、`utils/quiz-text.js`、`utils/controls.js`、`utils/icons.js`、`bec-controls.css`、`quiz.css` | `clipboardWrite` | なし。設定なしで、常にオン | quiz.md |
| 小テストの全てコピー・全て出力 | 左の列（`button` フレーム）の「全てコピー」「全て出力」を押すと、すべての問題を順に表示して集め、クリップボードにコピーするか、テキストファイル（`<教材名>.txt`）に保存する。2回押して開始（6秒以内に押さなければ取り消し）。集めている間は進み具合を出す。タブが裏にあってコピーできなかったときは「コピーする」に変わる | 小テストの4ページ（上と同じ）。全フレーム。集める処理は `qstn_frame.php*` で動き、ボタンは `button` フレームで動く | `quiz-export-controller.js`、`quiz-export-all.js`、`utils/quiz-text.js`、`utils/controls.js`、`utils/icons.js`、`quiz.css` | `clipboardWrite`（`navigator.clipboard` が使えないときは `execCommand("copy")`）。ファイル保存は `downloads` を使わず、リンクの `download` 属性で行う | なし。設定なしで、常にオン | quiz.md |
| ダークモード | e-class のページをダークテーマで表示する。ページの読み込みより先に動いて、白い画面のちらつきを防ぐ。インラインのスタイルも書き換えて追いかけ、オフにすると元に戻す。`msg_editor.php` と `msg_viewer.php`（旧いメッセージ画面）では動かず、5秒だけ案内を出す | `/*`（e-class のすべてのページ。フレームの中は対象外） | `dark-mode.js` | なし | 設定 `enableDarkMode`（既定オフ）。設定画面から、開いている e-class のタブへメッセージ（`darkModeSettingChanged`）を送って、すぐ反映する | appearance.md |
| フッターのバージョン表示 | ページ下部の「Powered by WebClass」の横に、「BetterE-class v<バージョン>」のリンクを足す。リンク先は BetterE-class の GitHub リポジトリ。バージョンは `manifest.json` から読む | `/*`（e-class のすべてのページ） | `footer-branding.js` | なし | なし。設定なしで、常にオン | appearance.md |

表は26行です。`docs/BetterE-class.md` の23の機能との差は、次の2点です。

- 文書の「教材の操作パネル」1つが、表では3行（添付ファイルと PDF の保存ボタン、教材の操作パネルと目次の保存ボタン、教材動画の変換）に分かれている。文書では、動画の変換が操作パネルの説明の中に入っている。実装のファイルと設定が違うので、分けた（+2行）
- 文書の機能の見出しにない「課題・小テストの添付ファイルの保存ボタン」が、表にはある（+1行）

23 + 2 + 1 = 26 です。そのほかの機能は、文書と表が1対1で対応します。

## 共通の部品と基盤

機能を動かすための共通の部品です。仕様では、機能の要件の下で引く部品として扱い、独立した機能にはしません。

| 部品 | 役割 | 使う機能 | 権限・保存するデータ |
|---|---|---|---|
| `background.js` | Service Worker。ページから `downloadDirect`、`downloadWithDialog`、`previewFile` のメッセージを受けて、`chrome.downloads.download` でファイルを保存するか、プレビューのタブを開く。`loadit.php` や `file_down.php` の中間ページは `fetch` で取りに行き、中のリンクや埋め込み（`iframe` や `video` など）から、本物のファイルの URL を探す。保存名は、Windows で使えない文字を直してから渡す。ストリーム（`.m3u8`）は、動画の変換へ回すために断る | 添付ファイルと PDF の保存ボタン、教材の操作パネル、課題・小テストの添付ファイルの保存ボタン | `downloads`、ホストの権限。タブの作成（`chrome.tabs.create`）も使う。`debugMode` を読む |
| `popup.html`、`popup.js`、`popup.css` | ツールバーのアイコンから開く設定画面。左の列にカテゴリ（動画、ファイル・リンク、トップページ、コース、外観、開発者向け）、右にそのカテゴリのスイッチを並べる。「設定を検索」と、カテゴリの上下の矢印キー操作を持つ。設定を変えると、再読み込みが要るものは e-class のタブ（`enableTocSidebar` はコースページ）を再読み込みし、ダークモードと時間割は、タブへメッセージを送る。最後に開いたカテゴリを、設定画面の `localStorage`（`betterEclass_popupCategory`）に覚える | すべての設定。設定画面の組み立ては [architecture.md](../../architecture.md) の Q-UI-1 で決める | `tabs`（`chrome.tabs.query`、`chrome.tabs.reload`、`chrome.tabs.sendMessage`）、`storage` |
| `rules.json` | `declarativeNetRequest` の静的なルール（`ruleset_1`）。2本とも、`Content-Disposition` の応答ヘッダーを外す。1本目は `/webclass/course.php/*/my-reports*`、2本目は URL に `_preview=1` を含むもの。どちらも対象は、メインフレームとサブフレーム | レポートをブラウザで直接閲覧、教材の操作パネル | `declarativeNetRequest`。設定で切れない |
| `utils/settings.js` | 設定の保存と読み出し。13の設定の既定値を持ち、`betterEclass_<キー>` で `chrome.storage.local` に保存する。読むときに、旧版の保存場所（接頭辞のない `local` と `sync`）も見て、新しい場所へ移す。変更の通知（`onSettingsChanged`）も持つ。全フレームで、ほかのスクリプトより先に読み込まれる | すべての機能 | `storage`。13の設定のキーは、`enableNewTab`、`enableAttachmentTab`、`enableDirectDownload`、`enableVideoAutoAdvance`、`enableVideoMute`、`enableVideoMergeDownload`、`preventMessagePopup`、`enableDeadlineHighlight`、`enableTocSidebar`、`hideSaturday`、`hide67thPeriod`、`enableDarkMode`、`debugMode` |
| `utils/ui-state.js` | 画面の状態（設定ではないもの）の保存。`betterEclass_ui_<キー>` で保存する。ページの `localStorage` にあった旧版の値を、初回だけ移す関数を持つ | 科目のピン留め、セクションの折りたたみ、タイムラインの開閉 | `storage`。キーは `ui_pinnedCourses`、`ui_collapsedSections`、`ui_courseTimelineCollapsed` |
| `utils/icons.js`、`utils/material-icons.js` | 注入する画面で使う線画のアイコン（Lucide から取った形。ISC ライセンス）と、教材の種類を表すアイコンの対応表 | 目次、締切課題リスト、ピン留め、保存ボタン、折りたたみ、クイズの各ボタン | なし |
| `utils/controls.js` | 注入するボタンの共通の部品（アイコン付きのボタン、押したあとの状態の表示） | 保存ボタン、教材の操作パネル、クイズの各ボタン | なし |
| `utils/expand-transition.js` | セクションを開閉するときの高さのアニメーション | セクションの折りたたみ、タイムラインの開閉 | なし |
| `utils/deadline-api.js` | 科目の課題の締切を、e-class の読み取り用の JSON（`score_summary_table/contents`）から取って、7日以内で未提出のものを選ぶ。日時の整形も持つ。e-class の内部の窓口なので、変わることがあり、失敗したときは呼び出し側が元の表示へ戻す | 締切課題リスト | なし |
| `utils/quiz-text.js` | 小テストの問題文を、画面で見えるとおりに読み取る | 小テストの問題をコピー、全てコピー・全て出力 | なし |
| `utils/hls-mp4.js` | 暗号化されていない HLS（MPEG-TS）の配信を取得し、ブラウザの中で1つの MP4 に変換して、検査する | 教材動画の変換と結合保存 | なし |
| `vendor/mux.js/mux-mp4.min.js` | mux.js の MP4 変換部分（Apache-2.0。ライセンス全文は `vendor/mux.js/LICENSE`）。外部から読み込まず、拡張機能に同梱している | 教材動画の変換と結合保存 | なし |
| `bec-tokens.css` | 注入する画面で使う色や余白の変数 | 注入する画面のすべて | なし |
| `bec-controls.css` | ボタンや見出しの開閉ボタンなど、共通の部品の見た目 | 保存ボタン、折りたたみ、目次、クイズの各ボタン | なし |
| `side-widgets.css` | 右の列に足す部品（締切課題リスト、ピン留め科目）の共通の見た目 | 締切課題リスト、科目のピン留め | なし |
| `file-actions.css` | 保存ボタンの並びの見た目 | 添付ファイルと PDF の保存ボタン、課題・小テストの添付ファイルの保存ボタン | なし |

## 文書とコードの食い違い

目録を作るときに見つけた、`docs/BetterE-class.md` とコードの違いです。各項は、[e-class の architecture.md](architecture.md) の Q-ECORE-1〜Q-ECORE-8 に、この順で1つずつ移しました。どれも、コードの動きを残すことを勧めています。

- 設定のない機能。文書の設定項目の一覧（13項目）は、設定画面の13個のスイッチと一致します。ただし、次の機能には設定がなく、常にオンです：レポートのブラウザでの直接閲覧（`rules.json`）、メッセージの一括既読、科目のピン留め、セクションの折りたたみ、タイムラインの開閉、E-class Top ボタン、小テストの各機能、フッターのバージョン表示、ミュート状態の引き継ぎ。特に、設定「レポートを新しいタブで開く」を切っても、`rules.json` が `Content-Disposition` を外すので、レポートのファイルはダウンロードにならず、ブラウザの中で表示されたままです。文書は、この点を書いていません
- 小テストの添付ファイルの保存ボタン（`quiz-attachment-buttons.js`）は、「ダウンロードボタンを表示」（`enableDirectDownload`）を切っても消えません。このスクリプトは `debugMode` しか読みません。文書は、この設定を「教材や添付ファイルに保存ボタンを追加」と説明しています
- 文書は、教材の操作パネルの3つのボタンを「保存」「保存先」「表示」と書いています。コードでは、教材の操作パネルがこの名前で、添付ファイルと PDF の保存ボタン（`attachment-opener.js`）は「ダウンロード」「保存先を選ぶ」「プレビュー」です
- 文書は、ピン留め科目の保存を「ブラウザを閉じても保持される」とだけ書いています。コードでは、保存先は `chrome.storage.local` の `betterEclass_ui_pinnedCourses` で、旧版が置いたページの `localStorage`（`betterEclassPinnedCourses`）から、初回だけ移します。セクションの折りたたみ（`betterEclassCollapsedSections`）も同じです
- 文書の「セクション折りたたみ」は、対象を「時間割表」と書いています。コードで折りたたむのは「参加している科目」の見出しの下（フィルターのフォームと時間割表の両方）で、時間割表だけではありません
- 文書の「ダークモード」は「すべてのe-classページに適用」と書いています。コードでは、旧いメッセージ画面（`msg_editor.php`、`msg_viewer.php`）では動かず、案内を出します。また、フレームの中のページは対象外です
- 文書の「E-classトップボタン」は「コースページの『トップへ戻る』ボタンの隣」と書いています。コードが探すのは、`scrollGoTop()` を呼ぶ `button` で、その隣に足します
- `docs/TechNote.md` に載っていない9つの JS ファイルは、この目録に載せました（上の「目録の作り方と読み方」を参照）

## 分類の案

段階 1 で、機能ごとの仕様を `features/<分類>.md` に分けて書きました。分けるのは、DUET の `features/` と同じ形です。

`docs/BetterE-class.md` の章立てをそのまま使うと、機能と章の関係が合わない箇所があります。

- 「科目のピン留め」が、章「締切・課題管理」に入っている。ピン留めは締切と関係がなく、トップページの右の列に足す部品である
- 「セクション折りたたみ」が、章「時間割カスタマイズ」に入っている。折りたたみの対象には、お知らせや学期のフィルターも含まれ、時間割とは別の機能である
- 章「その他の機能」は、ダークモード、E-class Top ボタン、フッターのバージョン表示を集めたもので、機能の置き場所として決めにくい

そこで、章立てではなく、機能が動くページと、利用者が使う場面で分けます。

| 仕様ファイル（案） | 含める機能 | 分ける理由 |
|---|---|---|
| `features/files-and-attachments.md` | レポートの閲覧と新しいタブ、添付資料の新しいタブ、添付ファイルと PDF の保存ボタン、教材の操作パネル、課題・小テストの添付ファイルの保存ボタン | ファイルを開く、保存する機能。`background.js` と `rules.json` を共通で使う。画面の違い（レポート、教材、小テスト）より、「ファイルをどう扱うか」で揃っている |
| `features/textbook-video.md` | 教材動画の変換、結合保存、連続再生、ミュート状態の引き継ぎ、ミュート再生 | 教科書ページの動画だけが対象。変換（`utils/hls-mp4.js`、`vendor/mux.js`）と再生の制御（`textbook-video-autoplay.js`）が、ファイルの保存とは別の仕組みで動く。設定のカテゴリ「動画」とも一致する |
| `features/messages.md` | メッセージをタブで開く、メッセージの一括既読 | メッセージ画面（`messages.php`）が対象 |
| `features/deadlines.md` | 締切警告の強調表示、締切課題リスト | 「締切が近い課題」の表示。強調表示とリストは、設定 `enableDeadlineHighlight` を共有している。ピン留めは含めない（上の食い違いの1つ目） |
| `features/course-top.md` | 科目のピン留め、セクションの折りたたみ、土曜日の非表示、6・7限の非表示 | トップページ（科目一覧）の画面の整理。ピン留めと折りたたみを、「締切・課題管理」「時間割カスタマイズ」から、ここへ移す。設定のカテゴリ「トップページ」とも合う（ただし、設定画面では締切の強調表示もここに入っている） |
| `features/course-page.md` | コースの目次、タイムラインの開閉、E-class Top ボタン | コースページ（`course.php`）の画面の整理。「その他の機能」にあった E-class Top ボタンを、ここへ移す |
| `features/quiz.md` | 小テストの問題をコピー、全てコピー・全て出力 | 小テストのページ（フレームを重ねた作り）が対象。クリップボードの権限と、フレーム間の連携を共通で持つ |
| `features/appearance.md` | ダークモード、フッターのバージョン表示 | 見た目に関わる機能。「その他の機能」の章をなくし、ダークモードとフッターの表示を、ここへ移す。フッターに出す名前とリンク先は [e-class の architecture.md](architecture.md) の Q-ECORE-10 で決める |

分類の案の補足です。

- 設定画面（`popup.html` など）は、機能に入れません。設定画面は Deffica 全体で1つにする方針で、[architecture.md](../../architecture.md) の Q-UI-1 と `UI` の要件が扱います。e-class の設定のスイッチと説明文は、各機能の仕様に書き、設定画面の枠組みだけを `UI` が決めます
- `background.js` と `rules.json` は、ファイルの保存とプレビューの共通の仕組みです。`files-and-attachments.md` に書き、`textbook-video.md` は参照します
- 接頭辞は、[../../architecture.md](../../architecture.md) の Q-BASE-10 の決定（選択肢 A）のとおり、分類ごとに1つずつ付けます。仕様ファイルの順に `FILE`、`VIDEO`、`MSG`、`DUE`、`TOP`、`PAGE`、`QUIZ`、`LOOK` で、共通の要件（[e-class の architecture.md](architecture.md)）は `ECORE` です。DUET が使っている `CORE`、`NOTICE`、`TAB`、`GUARD`、`BACK`、`LINK`、`SET` とは重なりません。9つとも [../../README.md](../../README.md) の「要件 ID の接頭辞」の表に足しました
- 仕様ファイルは8つで、DUET の `features/`（5つ）より多くなります。1つの仕様ファイルが大きくなりすぎるときは、`files-and-attachments.md` を、レポートと教材と小テストの添付に分けることも考えられます
- 設定のカテゴリ（動画、ファイル・リンク、トップページ、コース、外観、開発者向け）は、分類の案とは別の軸です。カテゴリとスイッチの並べ方は [e-class の architecture.md](architecture.md) の ECORE-002 が、設定画面の枠組みは `UI` の要件が決めます
- `debugMode`（開発者向け）は、コンソールへ詳しいログを出す設定で、利用者に見える機能ではありません。扱いは [e-class の architecture.md](architecture.md) の Q-ECORE-9 で決め、ECORE-002 に書きました

## 次にやること

- 段階 1 は終わった。分類ごとに `features/<分類>.md` を作って要件を書き、2026-12-11 にメンテナーの確認を受けて、要件を `Accepted` にした。リダイレクトの規則を書いた ECORE-009 だけは、段階 3 の観察まで `Draft` のままにしている。ECORE-009 を使う要件（FILE-005、FILE-010、FILE-013、VIDEO-002、VIDEO-004、VIDEO-008、DUE-004）は `Accepted` だが、ECORE-009 が `Accepted` になるまで、その取得の経路を有効にして配布しない
- 段階 3 で、[e-class の architecture.md](architecture.md) の Q-ECORE-14 の選択肢 D の観察（e-class の中間ページ、`/webclass/data/` のファイル、教材の動画の配信、締切の取得の窓口が、e-class の外へリダイレクトしないこと）をして、ECORE-009 を `Accepted` にするかを決める
- [architecture.md](../../architecture.md) の Q-BASE-9（`tabs` 権限が要るか）は、`tabs` を外すことに決まった。段階 3 で、この目録の `popup.js` と `background.js` の項の呼び出しが、`tabs` 権限なしで動くことを確かめる
- 上の「文書とコードの食い違い」は、[e-class の architecture.md](architecture.md) の Q-ECORE-1〜Q-ECORE-8 としてメンテナーに確認し、2026-12-11 に決まった
- e-class の挙動の記録（DUET の `platform.md` に当たるもの）は、要件を書いていて必要になったら作る
