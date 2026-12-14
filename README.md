# ゴミ収集ルート管理アプリ

京都市内の公開施設などを使った試作品です。曜日別の収集ルートを地図で見ながら回収済みをチェックできます。GitHub Pages で配信する静的サイトで、ログイン、API キー、ビルドは不要です。

- [公開アプリを開く](https://98rcsk-creator.github.io/gomi-route/)
- [GitHub の開発正本](https://github.com/98rcsk-creator/gomi-route)

## 使い方

1. 公開アプリを開き、上部の月〜金のボタンから曜日を選びます。起動時は日本時間の当日、土日は月曜日を表示します。
2. 地図で番号と進行方向を確認します。「現在地を表示」にはブラウザの位置情報許可が必要です。
3. 地点を回収したら、一覧でチェックします。進捗は同じブラウザに曜日別で保存され、選択した曜日の「進捗をリセット」で消せます。

## ローカルで開く

独立した作業フォルダにリポジトリをクローンします。Python 3 がある場合はルートフォルダで次を実行し、ブラウザで [ローカルプレビュー](http://127.0.0.1:8000/) を開きます。

```sh
git clone https://github.com/98rcsk-creator/gomi-route.git
cd gomi-route
python -m http.server 8000 --bind 127.0.0.1
```

## ルートを変更する

`routes.js` の `routes` に月曜から金曜までの設定があります。`stops` を回収順に並べ、`name` と `position`（`[緯度, 経度]`）を編集します。回収状態を引き継ぐ地点では `id` を維持し、別の地点に交換するときは新しい `id` を使います。出発・帰着地点は `depot` で設定します。

走行経路を固定するには、各地点の `via` に直前の地点からの経由座標を走行順に記入します。最後の回収地点から拠点に戻る区間は、曜日の `returnVia` に記入します。現在の仮ルートは地点同士を直線で結びます。座標の入れ方は構造設計書にあります。[ARCHITECTURE.md](ARCHITECTURE.md#ルートデータの形式)

## 開発資料

| ファイル | 内容 |
| --- | --- |
| [AGENTS.md](AGENTS.md) | ChatGPT・Codex 共通の開発ルール |
| [SPEC.md](SPEC.md) | 機能・画面・動作仕様 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | ファイル構成、データ形式、公開方法 |
| [CHANGELOG.md](CHANGELOG.md) | バージョン別の変更履歴 |
| [PROGRESS.md](PROGRESS.md) | 検証結果と残作業 |
| [HANDOVER.md](HANDOVER.md) | 別のチャットや担当者から再開する方法 |
| [.gitignore](.gitignore) | 認証情報やローカル作業ファイルの除外設定 |
