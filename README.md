# Street View KP Viewer

Googleマップのストリートビューを見ながら、撮影地点付近の収録路線・方向・キロポストを確認するツールです。Chrome／Edge向け拡張機能版とTampermonkey版を同じリポジトリで配布します。

Highway KP Viewerの既存APIを使います。本体とは独立したリポジトリで、線形データは含みません。試作版：**0.2.9-beta.1**。ストアへの公開は行っていません。

## 拡張機能版を導入する

1. [リリースから拡張機能ZIP](https://github.com/shoxtechlab/highway-kp-streetview/releases/tag/v0.2.9-beta.1)をダウンロードして展開します。
2. Chromeは`chrome://extensions/`、Edgeは`edge://extensions/`を開きます。
3. 「デベロッパーモード」をオンにして「パッケージ化されていない拡張機能を読み込む」（Edgeでは「展開して読み込み」）を選びます。
4. `manifest.json`が入っている展開フォルダを選びます。ソース一式を取得した場合は`extension/`フォルダです。
5. Googleマップを再読み込みしてストリートビューを開きます。ツールバーにピン留めすると検索のオン・オフと路線指定ができます。

更新時は展開先のファイルを新しいものへ置き換え、拡張機能一覧の再読み込みボタンを押し、Googleマップも再読み込みします。展開フォルダは使い続けるので削除しないでください。

### Tampermonkey版との併用

**Tampermonkey版も0.2.0-beta.1以上へ更新してください。旧0.1.0版は連携停止に非対応です。旧版を残す場合は手動で無効にしてください。**

両方が有効なページでは、拡張機能版を優先します。後から起動した場合もTampermonkey側のパネル・URL監視・通信を停止します。拡張機能側の検索をオフにしてもTampermonkey側へ自動で切り替わりません。拡張機能を無効・削除してTampermonkey版に戻す場合はGoogleマップを再読み込みしてください。両版の設定は独立しており、自動移行は行いません。

拡張機能の権限は設定保存とGoogleマップ上のスクリプト実行、およびKP API接続先に限定しています。全サイトへのアクセス、閲覧履歴、GPS、Google CookieやGoogleアカウントの情報を要求しません。

## Tampermonkey版を導入する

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
| 方向 | 上り・下り・内回り・外回り・東行など、APIの方向表示名。小表示は緑のバー、詳細表示は白い本文に表示 |
| KP | 現地の路線KP。複合路線の通算値は表示しない。小数第3位まで四捨五入し末尾の0を省略 |
| 距離 | URL座標から採用した本線線形までの距離 |
| 判定が曖昧 | APIが路線・方向候補の曖昧性を示す場合に表示 |
| 一時停止／再開 | 拡張機能のツールバーまたはTampermonkeyのメニューから切り替え |
| 路線ID＋適用 | Chrome拡張のツールバーから設定できます。空欄で自動判定。Tampermonkey版は自動判定です |
| 方向・KPを指定 | 表示中の方向またはKPを押して編集。Enterまたは「位置を表示」で同じ路線内の撮影地点へ移動 |
| △／▽ | 編集欄の△・▽を長押しすると連続調整。KP欄上のホイールと↑／↓で0.1 KP目盛り、Shiftを併用すると1 KP刻み。方向欄ではホイールで方向切替 |
| 路線図で見る | 採用した地点のHighway KP Viewerを別タブで開く |
| 位置とサイズ | ヘッダーや丸アイコンをドラッグして移動。詳細表示は左下で文字やボタンごと拡大・縮小できます。位置とサイズは保存されます |
| 表示サイズ | 丸いKPアイコン・横長の小表示・詳細表示。表示状態を保存し、どのサイズでも検索を続けます |

通常の地図に戻るとパネルを隠して問い合わせを止めます。Tampermonkeyのメニューからも一時停止／再開できます。

## 判定の限界

- 表示は**URL座標から求めた参考値**です。実際のKP標を読み取るものではありません。道路データの補正状況にも精度が依存します。
- カメラの向きは走行方向ではないため、APIへ方位・速度を渡しません。上下線は主に座標から判定され、中央分離帯付近・JCT・ランプ等では誤ることがあります。
- 最寄りの採用線形から**100m超**ならKPを隠し「収録本線外」と表示します。100m以内でも本線上と保証するものではなく、並行道路・ランプ・施設内からも値が出る場合があります。
- `@緯度,経度,...`があるパノラマURLを優先します。起動用URLでは`viewpoint`を利用します。場所ピンの座標や画像内部の非公開データにはアクセスしません。
- 座標を含まないパノラマURL、GoogleマップのURL仕様変更、埋め込みストビューには対応しない場合があります。
- Googleの画像・撮影日・道路名はAPIへ送信しません。Google MapsやTampermonkeyの公式製品ではありません。

## 通信と保存

API：`GET https://highway-kp-viewer.pages.dev/api/nearest?lat=...&lon=...`。路線指定時のみ`route=...`を追加します。APIキーの入力は不要です。拡張機能ではサービスワーカーが通信を担当し、送信元と入力値を検証して固定API URLを構築します。ページが任意のURLへ通信させる仕組みはありません。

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

送信先には表示地点の緯度経度と指定路線IDのほか、通信に伴うIPアドレス等が伝わります。全Google URL・認証キー・Google Cookie・GPS位置は送信しません。移動履歴は永続保存せず、保存するのは路線指定・一時停止・折りたたみ設定のみです。Tampermonkey版はGMストレージ、拡張機能版は`chrome.storage.local`に保存します。拡張機能版の設定変更は拡張機能版の全タブに適用されます。

拡張機能のバックグラウンドキャッシュはタブ間でも共有します。サービスワーカーの休止・ブラウザ終了でメモリ内キャッシュと待機時刻は消えます。通常の問い合わせ間隔は各タブで守り、APIからの429／503待機は動作中のサービスワーカーでも共有します。API側の可用性・利用上限・ログ方針はHighway KP Viewerの運用に従います。複数タブはそれぞれ問い合わせるため、不要なタブは閉じてください。

## 開発・確認

実行時の追加ライブラリは不要です。ソース変更・生成・テストはNode.js 22以上で実行します。

```sh
npm run build
npm run check
npm test
```

```text
src/                座標解析・変換結果の処理・共通KPパネル
userscript/         Tampermonkey向けメタデータ・通信／保存アダプター
extension/          Manifest V3・通信・ポップアップ・生成済み配布ファイル
scripts/            外部依存なしの生成／構文チェック
test/               共通処理・通信検証・重複起動抑止のテスト
highway-kp-streetview.user.js  生成済みスクリプト。既存配布URLを維持
```

共通コードは`src/`、環境ごとの処理はアダプターを修正し、`npm run build`で両方を生成してください。`extension/content.js`、`extension/service-worker.js`とルートの`.user.js`は直接編集しません。

URL解析、カメラ回転時の重複抑制、路線KP、本線外表示、応答の順序逆転、停止・非表示タブ、Retry-After、拡張機能からの要求検証、両版の起動順序による重複抑止をテストします。

2026-12-16：本番APIのE28・44.4KPの逆変換と、ストビュー移動時のURL更新を確認。2026-12-17：Chrome＋Tampermonkey版でE28・18.75KPの実表示を確認。拡張機能版は自動テスト済みの試作であり、Chrome／Edgeへ読み込んだ状態の実表示は利用ブラウザで確認してください。

## 参考

- [Highway KP Viewer](https://highway-kp-viewer.pages.dev/)
- [Tampermonkey API](https://www.tampermonkey.net/documentation.php#api:GM_xmlhttpRequest)
- [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)

Copyright © 2026 shoxtechlab. All Rights Reserved. 利用条件は[LICENSE](LICENSE)を参照してください。
