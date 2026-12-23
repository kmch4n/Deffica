<p align="center">
  <img src="docs/assets/banner.webp" alt="Deffica（DOSHISHA × EFFICIENCY）のロゴ" width="720">
</p>

# Deffica

同志社大学の学習を、もっと効率的に。Deffica は、学内の学習サービスを使いやすくする Chrome 拡張機能です。いまは e-class（WebClass）と DUET に対応しています。以前に別々に配布していた [BetterE-class](https://github.com/kmch4n/BetterE-class) と [BetterDuet](https://github.com/kmch4n/BetterDuet) の機能を1つにまとめ、両方を置き換えます。

個人が作った非公式のプロジェクトで、同志社大学とは関係ありません。

<table>
  <tr>
    <td><img src="docs/assets/store/screenshot-1.png" alt="トップページの設定：締切の強調表示、土曜日と6・7限の非表示"></td>
    <td><img src="docs/assets/store/screenshot-2.png" alt="動画の設定：連続再生、ミュート、結合保存"></td>
  </tr>
  <tr>
    <td><img src="docs/assets/store/screenshot-3.png" alt="DUET の設定：タブとセッションの保護、ブラウザの「戻る」"></td>
    <td><img src="docs/assets/store/screenshot-4.png" alt="ファイル・リンクの設定：ダウンロードボタン、新しいタブで開く"></td>
  </tr>
</table>

上の画像は、設定画面です。機能は、ここで1つずつオン、オフできます。

## 機能

### e-class

- 教材、添付資料、動画の保存。保存先を選んだ保存と、複数の動画を1つの MP4 にまとめた保存
- 添付ファイルやレポートを、新しいタブで開く。メッセージのポップアップを、通常のタブで開く
- 締切が近い課題の強調表示と、一覧、残り時間
- 科目のピン留め、コースの目次、見出しの折りたたみ、時間割表（土曜日、6・7限）の調整
- 教材の動画の連続再生と、ミュートでの再生
- 小テストの問題と選択肢のコピー、書き出し
- ダークモード（ベータ版。崩れる画面があります）

### DUET

- 複数のタブ、再読み込み、休止したタブへの切り替え、ブラウザの「戻る」で、ログアウトされにくくする
- 外部リンクを新しいタブで開く

機能は、設定画面（ツールバーの Deffica のアイコン）で、1つずつオン、オフできます。画面が変わって動かなくなったときは、画面を変えずに、サービス本来の動きに戻ります。

## 導入

Chrome 111 以降が必要です。

- **Chrome ウェブストア**（おすすめ）：[Deffica のページ](https://chromewebstore.google.com/detail/deffica/knfonnfpahoicaeigiijlnfiododannf) を開き、「Chrome に追加」を押します。更新は Chrome が自動で行います
- **GitHub から**：ストアを使わない場合の方法です。（下の図のとおり）[Releases](https://github.com/kmch4n/Deffica/releases) の zip を展開し、`chrome://extensions/` でデベロッパー モードをオンにして、「パッケージ化されていない拡張機能を読み込む」から展開したフォルダーを選びます。このリポジトリの `extension` フォルダーを、そのまま読み込んでも動きます。更新は自動では行われないので、新しいリリースが出たら、同じ手順で入れ替えてください

<p align="center">
  <img src="docs/assets/install-steps.png" alt="GitHub からの導入の3つの手順：zip を展開、デベロッパー モードをオン、フォルダーを読み込む" width="860">
</p>

BetterE-class と BetterDuet は、無効にするか、削除してください。有効なままだと、Deffica はそのサービスの機能を止めて、お知らせを出します（DUET では、両方が動くとログアウトされることがあるためです）。元の拡張機能の設定は引き継がれないので、Deffica の設定画面で選び直してください。

## プライバシー

画面の内容は、利用者のブラウザの中だけで処理します。開発者のサーバーはなく、画面の内容や設定を第三者へ送ることもありません。通信するのは、利用者が開いている e-class と DUET です。くわしくは [プライバシーポリシー](docs/store/privacy-policy.md) を読んでください。

## 開発に参加する

e-class と DUET を使う学生の参加を歓迎します。不具合の報告、要望、仕様やコード、ドキュメントの修正など、どんな形でも構いません。ビルドの工程も、依存パッケージもなく、素の JavaScript で書いています。

- **不具合や要望**：[Issues](https://github.com/kmch4n/Deffica/issues/new/choose) のテンプレートから投稿します。氏名、学生番号、成績、履修科目、メッセージなどの個人情報が写らないようにしてください
- **手元で動かす**：リポジトリをフォークしてクローンし、`extension` フォルダーを Chrome に読み込みます。ファイルを変えたら、`chrome://extensions/` の再読み込みボタンを押します
- **テスト**：Node.js 22 以上で、`node --test tests/*.test.js` を実行します（仕様の形の確認を含みます）
- **Pull Request**：`main` から作業用のブランチを切り、1つの目的に絞って、[テンプレート](.github/pull_request_template.md) に沿って書きます。マージはメンテナーが行います
- **仕様駆動**：拡張機能の動作は [仕様書](docs/spec/README.md) が決めていて、コードはそれに従います。動作を変えるときは、先に仕様を変えます

流れ、コードの決まり、構成、実際の e-class と DUET での確認の手順は、[CONTRIBUTING.md](CONTRIBUTING.md) と [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) にあります。脆弱性は、Issue に書かず、[SECURITY.md](SECURITY.md) の手順で報告してください。

## ドキュメント

- [仕様書](docs/spec/README.md)
- [基本設計](docs/plan/2026-12-10-foundation-design.md)
- [プライバシーポリシー](docs/store/privacy-policy.md)
- [リリースの手順とストア審査用の文書](docs/store/release.md)

## ライセンス

[MIT License](LICENSE)
