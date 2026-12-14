# システム構造

ブラウザで完結する静的アプリです。GitHub Pages が HTML・CSS・JavaScript を HTTPS で配信します。Web版の背景地図は OpenStreetMap に接続し、次の地点への案内は Apple マップへの外部リンクで開きます。

## ファイル構成

```text
gomi-route/
├── index.html             画面と読み込み順
├── styles.css             レイアウトと地図の見た目
├── assets/                アプリ内のイラスト
├── app.js                 曜日切替・地図描画・進捗保存
├── route-tools.js         測位・手描き線の編集と保存・次の地点へのナビ
├── routes.js              拠点・曜日別ルート・地点と経路の座標
├── vendor/leaflet/        Leaflet 1.9.4、画像、ライセンス
├── ios/                   SwiftUI・MapKit の iPhone アプリと Xcode プロジェクト
├── .nojekyll              GitHub Pages で静的ファイルを配信する設定
├── .gitignore             ローカル作業ファイルの除外
├── AGENTS.md              共通開発ルール
├── README.md              概要と使い方
├── SPEC.md                最新の仕様
├── ARCHITECTURE.md        構造・データ形式・公開方法
├── CHANGELOG.md           変更履歴
├── PROGRESS.md            進捗・検証結果
├── TEST_PLAN.md           自動テストと実機検証表
├── tests/browser_checks.py ブラウザでの回帰テスト
└── HANDOVER.md            引き継ぎ
```

## ルートデータの形式

`index.html` は Leaflet、`routes.js`、`route-tools.js`、`app.js` の順に読み込みます。`routes.js` は設定データ `ROUTE_DATA` を宣言し、`app.js` が読み取ります。

| 項目 | 内容 |
| --- | --- |
| `depot` | 出発・帰着地点の `name` と `position` |
| `tileUrl` | 背景地図のタイル URL |
| `routes[]` | 曜日 ID `id`、表示曜日 `day`、エリア `area`、種別 `kind`、描画色 `color`、地点一覧 `stops`、任意の帰路 `returnVia` |
| `stops[]` | 地点 ID `id`、名称 `name`、座標 `position`、任意の途中座標 `via`。配列の順番が回収順です。 |
| `position`、`via`、`returnVia` | 座標は `[緯度, 経度]`。`position` は 1 組、`via` と `returnVia` は走行順の座標の配列です。 |

`via` は直前の地点からその地点へ、`returnVia` は最終地点から拠点への途中座標を指定します。地点の始点・終点は描画時に補うため、途中座標だけを記入します。任意の項目を省くと、区間の始点と終点を直線で結びます。

たとえば、ある曜日の 2 番目の地点に `via: [[35.0100, 135.7620]]` を加えると、1 番目の地点から 2 番目の地点への線がその座標を通ります。帰路を変更する場合は、同じ曜日の `stops` と同じ階層に `returnVia` を置きます。

## 進捗の保存

保存キー `gomi-route:progress:v2` の `localStorage` 値に、曜日 ID をキーとし回収済み地点 ID の配列を値とする JSON を格納します。曜日 ID は全体、地点 ID は同じ曜日の中で一意にし、同じ回収地点の進捗を維持する場合は ID を保ちます。旧添付版の保存データが同じオリジンにある場合は、現行の保存値がない時に旧形式を読み取ります。

## 手描き線と測位

手描き線は `gomi-route:drawn-paths:v2` に曜日 ID ごとの点の列を保存します。各点は `id`、`position`、回収地点かどうかを示す `collect` を持ちます。地図・回収一覧・ナビは同じ座標を参照し、通過点は描画にだけ使います。旧キー `gomi-route:drawn-paths:v1` の座標は、現行値がなければ手描き回収地点として読み取ります。

GPS追従はブラウザの `watchPosition` を使い、停止時は `clearWatch` で解除します。取得した座標と精度は実行中の画面で使用します。次地点へのナビリンクは、目的地の座標を Apple マップに渡します。

iPhone版は Core Location で現在地を取得し、経路検索を押した時に Apple MapKit に出発地と目的地を渡します。回収進捗と手描き座標の保存先は UserDefaults です。共通の仮データは `node ios/sync-routes.mjs` で `routes.js` から同梱 JSON に反映します。

## イラスト素材

`assets/collection-truck.webp` は組み込みの ImageGen で制作し、ヘッダー表示用に透過 WebP へ縮小しています。

```text
Use case: productivity-visual. Asset: compact header illustration for a Japanese waste collection route planner. One small Japanese rear-loading municipal garbage collection truck, three-quarter rear side view, with a realistic recognizable compactor silhouette and one tied recycling bag beside the back. Style: polished, slightly playful editorial illustration with clean solid shapes and subtle shading. Palette: cobalt and sky blue, indigo outlines, off-white cab, a small citrus-yellow safety accent. Centered compact composition with modest transparent margins. Genuine transparent background. No lettering, logos, watermark, people, vehicles in the background, or surroundings.
```

## 公開環境

`98rcsk-creator/gomi-route` の `main` ブランチ直下を GitHub Pages の公開元にしています。`main` 更新後は GitHub の Pages ワークフロー結果と公開 URL を確認します。[GitHub Actions](https://github.com/98rcsk-creator/gomi-route/actions)
