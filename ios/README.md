# ごみ収集ルート管理 iPhone試作

SwiftUI、MapKit、Core Location で作った iOS 17 以降向けのアプリです。京都市内の公開施設を使った仮ルートを表示します。

- 上段で曜日を選び、登録ルートと現在地を確認できます。
- 「通る道を描く」で地図をタップします。曲がり角は「通過点として打つ」を選び、保存すると回収地点が一覧に出ます。
- 下段の「現在地から経路を検索」で次の回収地点までの Apple マップの参考経路を表示します。「曲がり角の案内を見る」で指示をまとめて確認できます。
- チェックと手描きルートは iPhone に保存します。Web 版の保存データはブラウザ側にあります。

現在地の取得は前面表示中だけ行い、時刻と推定精度を表示します。古い位置が経路検索に使われないようにしています。地図の線と曲がり角の一覧は経路確認用です。走行に合わせた自動音声案内、固定ルートへの復帰案内、収集車の通行検証は実機で確認する次の段階です。

## 開く

Mac の Xcode で `ios/CollectionRoute.xcodeproj` を開き、CollectionRoute スキームを選びます。シミュレーターを選ぶと署名設定なしで起動できます。実機の場合は Xcode の Signing & Capabilities で自分のチームを選び、接続した iPhone を選んで実行します。[Apple の実機実行手順](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices)

## ルートデータ

仮データの編集元はリポジトリ直下の `routes.js` です。編集後、リポジトリのルートで `node ios/sync-routes.mjs` を実行すると iPhone 版の同梱データも更新されます。
