# リリースの手順

最終更新: 2026-12-22

リリースはメンテナーが行います。エージェントは、タグを打つこと、GitHub のリリースを公開すること、ストアへ提出することをしません。

## 1. リリースの前に

- [ ] `main` で `node --test tests/*.test.js` が通り、CI が通っている
- [ ] 実機で未確認の点（Issue #27、#30、仕様書の各要件の「確認方法」の「未確認」）のうち、公開前に確かめるものを決めた
- [ ] [privacy-policy.md](privacy-policy.md)、[permissions.md](permissions.md)、[listing.md](listing.md) を読み、変わった権限や機能がないか `extension/manifest.json` と突き合わせた
- [ ] スクリーンショットに個人の情報が写っていない

## 2. バージョンを上げる

1. 作業のブランチで `extension/manifest.json` の `version` を書き換える（初回の `1.0.0` は、2026-12-22 に済んだ）
2. `tests/manifest.test.js` と `tests/popup.test.js` に書かれたバージョン（現在は `1.0.0` と `v1.0.0`）を、同じ値に直す。`node --test tests/*.test.js` を実行して通ることを確かめる
3. pull request を出し、CI が通ったらマージする

## 3. zip を作る

```powershell
node tools/build-zip.js
```

`release/deffica-<version>.zip` ができます。zip は作業フォルダーの内容から作られるので、マージ後の `main` を取得し、未コミットの変更がない状態で実行します。中身の決まりは BASE-007 のとおりです（`_metadata/` を含まない、mux.js のライセンスを含む）。同じ入力から同じバイト列ができます。

## 4. GitHub のリリース

1. 下書き（draft）のリリース `v<version>` を作り、zip を添える。リリースノートは [release-notes/](release-notes/) に置いたものを使う。変わった点と、実機で未確認の点を書き、個人の情報は書かない。下書きは、エージェントが作ってよい
2. 提出する zip と、下書きに添えた zip が同じか確かめる（`node tools/build-zip.js` は、同じ入力から同じバイト列を作る）
3. 公開するのはメンテナーで、リリースを公開すると、`main` の先頭に `v<version>` のタグができる。ストアの提出が済んでから公開する

## 5. ストアへ提出する

Chrome ウェブストアの開発者ダッシュボードで、次のとおりに進めます。初めて登録するときは、開発者の登録料がかかります。

1. 新しいアイテムを追加し、zip をアップロードする
2. ストアの掲載情報: [listing.md](listing.md) の内容を入力する
3. プライバシーへの取り組み: [permissions.md](permissions.md) の唯一の用途、権限ごとの使用理由、リモートコード、データの扱いの申告を入力する。プライバシーポリシーの URL は <https://github.com/kmch4n/Deffica/blob/main/docs/store/privacy-policy.md>
4. 配布: 公開範囲と対象の地域を選ぶ
5. 審査に提出する

## 6. 公開のあと

- [x] README の導入の手順に、ストアの URL を書いた（2026-12-23）。紹介サイト（`website/`、#52）の導入のボタンも、ストアに向けた
- [x] GitHub のリポジトリの About（説明、トピック、ウェブサイト欄）を設定した。ウェブサイト欄はストアの URL
- [x] `SECURITY.md` の「対象のバージョン」を、公開したバージョンに合わせた
- [ ] 審査で差し戻されたら、指摘を Issue に書き、直してからバージョンを上げて出し直す

## 公開の記録

| バージョン | 審査へ提出 | ストアのページ |
|---|---|---|
| 1.0.0 | 2026-12-23 | <https://chromewebstore.google.com/detail/deffica/knfonnfpahoicaeigiijlnfiododannf> |
