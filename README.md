# Street View KP Viewer

Googleマップのストリートビューを見ながら、撮影地点付近の収録路線・方向・キロポストを確認するTampermonkeyユーザースクリプトです。

Highway KP Viewerの既存APIを使います。本体とは独立したリポジトリで、線形データは含みません。初期試作版：**0.1.0-beta.1**。

## インストール

1. PCのブラウザに[公式Tampermonkey](https://www.tampermonkey.net/)をインストールします。
2. **[ユーザースクリプトをインストール](https://raw.githubusercontent.com/shoxtechlab/highway-kp-streetview/main/highway-kp-streetview.user.js)** を開きます。
3. Tampermonkeyのインストール画面で追加します。コードが表示されるだけなら、Tampermonkeyの「新規スクリプト」に内容を貼り付けて保存します。
4. 開いているGoogleマップを再読み込みし、ストリートビューを表示します。
5. Tampermonkeyから接続確認が出た場合、`highway-kp-viewer.pages.dev`への通信を許可します。

Chromium系ブラウザでは、Tampermonkeyの案内に従ってユーザースクリプト実行を許可してください。これはGoogleマップのアプリでは動きません。対応URLは`www.google.com/maps`と`www.google.co.jp/maps`です。

**[E28・津名一宮IC付近で試す](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=34.44291354582657,134.8736134764167&heading=201.24&pitch=0)**

このリンクは44.4KPの線形座標付近を開きます。Googleが実際に選ぶパノラマ地点は数mずれることがあるため、表示が厳密に44.4KPになるとは限りません。

## 表示と操作

ストリートビュー表示中、右上付近に緑色のパネルを表示します。

| 項目・操作 | 内容 |
| --- | --- |
| 路線 | 原則は自動判定。APIが路線名を返さない場合は路線IDを表示 |
| 方向 | 上り・下り・内回り・外回り・東行など、APIの方向表示名 |
| KP | 現地の路線KP。複合路線の通算値は表示しない。小数第3位まで四捨五入し末尾の0を省略 |
| 距離 | URL座標から採用した本線線形までの距離 |
| 判定が曖昧 | APIが路線・方向候補の曖昧性を示す場合に表示 |
| 一時停止／再開 | API問い合わせを停止／再開。設定は保存される |
| 更新 | 現地点のキャッシュを無視して再検索。最低問い合わせ間隔やAPI制限の待機は維持 |
| 路線ID＋適用 | 例：`e28`、`c3`。空欄で自動判定。複数道路が近接する場所で利用 |
| 路線図 | 採用した地点のHighway KP Viewerを別タブで開く |
| −／＋ | パネルの折りたたみ／展開。折りたたんでも検索は継続 |

通常の地図に戻るとパネルを隠して問い合わせを止めます。Tampermonkeyのメニューからも一時停止／再開できます。

## 判定の限界

- 表示は**URL座標から求めた参考値**です。実際のKP標を読み取るものではありません。道路データの補正状況にも精度が依存します。
- カメラの向きは走行方向ではないため、APIへ方位・速度を渡しません。上下線は主に座標から判定され、中央分離帯付近・JCT・ランプ等では誤ることがあります。
- 最寄りの採用線形から**100m超**ならKPを隠し「収録本線外」と表示します。100m以内でも本線上と保証するものではなく、並行道路・ランプ・施設内からも値が出る場合があります。
- `@緯度,経度,...`があるパノラマURLを優先します。起動用URLでは`viewpoint`を利用します。場所ピンの座標や画像内部の非公開データにはアクセスしません。
- 座標を含まないパノラマURL、GoogleマップのURL仕様変更、埋め込みストビューには対応しない場合があります。
- Googleの画像・撮影日・道路名はAPIへ送信しません。Google MapsやTampermonkeyの公式製品ではありません。

## 通信と保存

API：`GET https://highway-kp-viewer.pages.dev/api/nearest?lat=...&lon=...`。路線指定時のみ`route=...`を追加します。APIキーの入力は不要です。

| パラメータ | 値 |
| --- | --- |
| URL確認間隔 | 500ms。確認自体は通信しない |
| 座標変更後の待ち合わせ | 900ms |
| API問い合わせの最短間隔 | 3秒／タブ。継続移動しても最大約20回／分 |
| 同一地点キャッシュ | 3分、最大128件、メモリ内のみ |
| タイムアウト | 15秒 |
| HTTP 429 | 60秒以上待機。Retry-Afterが長ければそれに従う |
| HTTP 503 | 30秒以上待機。Retry-Afterが長ければそれに従う |
| 非表示タブ・一時停止・通常地図 | 新規問い合わせなし。処理中の要求も中止 |

カメラの回転やズームで座標が変わらなければ再検索しません。表示中の地点を移動すると古いKPを消し、旧地点への応答も無視します。APIエラー時に以前のKPを残しません。

送信先には表示地点の緯度経度と指定路線IDのほか、通信に伴うIPアドレス等が伝わります。全Google URL・認証キー・Google Cookie・GPS位置は送信しません。移動履歴は永続保存せず、Tampermonkeyへ保存するのは路線指定・一時停止・折りたたみ設定のみです。API側の可用性・利用上限・ログ方針はHighway KP Viewerの運用に従います。複数タブはそれぞれ問い合わせるため、不要なタブは一時停止してください。

## 開発・確認

実行時の追加ライブラリやビルドは不要です。テストはNode.js 22以上で実行します。

```sh
npm run check
npm test
```

URL解析、カメラ回転時の重複抑制、路線KP、本線外表示、応答の順序逆転、停止・非表示タブ、Retry-Afterをテストします。

2026-12-16の確認：本番APIでE28の44.4KP座標を逆変換し、44.4KPが返ることを確認。Googleストビュー上で1地点移動し、URL内のパノラマ座標が更新されることを確認しました。Tampermonkey拡張へ実際にインストールした状態での操作確認は、利用ブラウザで行ってください。

## 参考

- [Highway KP Viewer](https://highway-kp-viewer.pages.dev/)
- [Tampermonkey API](https://www.tampermonkey.net/documentation.php#api:GM_xmlhttpRequest)
- [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)

Copyright © 2026 shoxtechlab. All Rights Reserved. 利用条件は[LICENSE](LICENSE)を参照してください。
