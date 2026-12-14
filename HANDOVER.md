# ChatGPT・Codex 間の引き継ぎ

正本は GitHub の `98rcsk-creator/gomi-route` の `main` です。前のチャットの履歴がなくても、このリポジトリから再開できます。[GitHub リポジトリ](https://github.com/98rcsk-creator/gomi-route)

## 再開手順

1. GitHub 上で作業する場合は正本の `main` を開きます。ローカルで作業する場合は、このリポジトリの専用クローンを開き、ルートと接続先を確認します。
2. [AGENTS.md](AGENTS.md)、[SPEC.md](SPEC.md)、[PROGRESS.md](PROGRESS.md) を読み、変更指示・最新仕様・未確認項目を把握します。ファイル構成とデータ形式は [ARCHITECTURE.md](ARCHITECTURE.md) にあります。
3. 曜日、回収地点、走行座標の変更は `routes.js` から始めます。機能を変更した場合は、関連資料と変更履歴を同じコミットかプルリクエストに含めます。
4. 引き継ぎ時は変更内容、対象コミットかプルリクエスト、動作確認結果、残作業を伝えます。GitHub の変更を起点にして次の担当者が再開できる状態にします。

GitHub を直接編集できないチャットでは、対象コミットの URL と変更案を Codex に渡してください。

## サンプル確認

公開アプリの「はじめて使う方へ」から案内を始めます。回収一覧の下に次の目的地と Google マップ・Apple マップの選択肢があります。

## GPS検証の引き継ぎ

実機で屋外の既知の目印から歩いて、青い点のずれ、精度表示、更新時刻を確認します。開けた道と建物の多い道をそれぞれ試し、端末・ブラウザ・目視でのずれ・更新の途切れを比較します。共有する記録は公開できる検証場所と測位結果の概要に限定します。採用する案内方法は測位結果を見たうえで決めます。

## 再開用の短い指示

```text
ゴミ収集ルート管理アプリの作業を再開してください。
開発正本は https://github.com/98rcsk-creator/gomi-route の main です。
AGENTS.md・SPEC.md・PROGRESS.md・HANDOVER.md を確認してから進めてください。
```

公開版はこちらです。[試作版を開く](https://98rcsk-creator.github.io/gomi-route/)
