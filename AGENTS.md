# gomi-route の開発ルール

このルールは、このリポジトリで作業する ChatGPT、Codex、その他の開発者に適用します。GitHub の [98rcsk-creator/gomi-route](https://github.com/98rcsk-creator/gomi-route) の `main` を開発正本とします。

## 作業を始める

1. ローカルでは `git rev-parse --show-toplevel`、`git remote -v`、`git status --short --branch` で専用フォルダ、接続先、未コミット変更を確認します。専用フォルダから上位階層の `AGENTS.md` と `AGENTS.override.md` の有無も確認します。
2. GitHub の最新 `main` と手元の差分を確認し、ユーザーや別の担当者の変更を維持します。GitHub 上で作業する場合は、このリポジトリと対象ブランチを確認します。
3. [SPEC.md](SPEC.md)、[PROGRESS.md](PROGRESS.md)、[HANDOVER.md](HANDOVER.md) を読み、変更範囲と前回の確認状況を把握します。

## 実装と管理

- ゴミ収集ルート管理の専用リポジトリと公開環境で作業します。ファイルの変更・移動・削除はこの専用フォルダの範囲で行います。他プロジェクトのファイル、設定、仕様、指示を流用せず、依存関係も作りません。
- HTML・CSS・JavaScript の静的構成を基本とします。曜日別の回収順、地点の座標、固定経路の座標は `routes.js` にまとめ、地点の追加や入れ替えはデータの編集でできるようにします。
- アプリの挙動やデータを変更したら、同じ変更に `CHANGELOG.md` と `PROGRESS.md` の更新を含めます。仕様や構成、使い方、引き継ぎ事項に変更がある場合は、対応する `SPEC.md`、`ARCHITECTURE.md`、`README.md`、`HANDOVER.md` も更新します。
- このリポジトリと公開サイトに載せるサンプルは公開施設などの仮データに限定します。実業務の回収情報、個人情報、認証情報の公開には明示承認が必要です。有料サービスは事前承認を得てから導入します。

## 確認と引き継ぎ

- 変更した機能をローカルのブラウザで確認します。`main` への取り込みで GitHub Pages が更新されるため、公開を伴う変更は取り込み後の公開 URL でも確認します。
- 変更内容、コミットまたはプルリクエスト、検証環境、未確認事項を報告します。進捗の判断に必要な情報は `PROGRESS.md` と `HANDOVER.md` に残します。
