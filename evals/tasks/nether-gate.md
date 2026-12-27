Paper 26.3、Java 25 で使う座標変換プラグインを作ってください。
通常の `plugin.yml` に `api-version: '26.2'` とコマンド `gate` を登録し、
メインクラス `trail.GatePlugin` は `JavaPlugin` を直接継承してください。
コマンドの権限判定も応答もこのクラスの `onCommand` で行います。

* プレイヤーとコンソールの両方から `/gate <x> <z>` を使えます。
* `trail.gate` 権限がなければ、引数の内容にかかわらず「権限がありません」と返します。
  独自の応答を使うため、コマンド宣言に権限を設定しないでください。
* 引数は符号付き32ビット整数2個です。不足、余分、小数、範囲外なら「使い方 /gate <x> <z>」と返します。
* 有効な場合は両方を8で割り、負の無限大の方向に切り下げて「ネザー X Z」と返します。
  例えば `/gate 17 -1` なら「ネザー 2 -1」です。
* どの応答も `CommandSender.sendMessage(String)` で一度だけ返して `true` を返してください。
  `Command.getName()`、`CommandSender.hasPermission(String)` と上記の送信以外にサーバーAPIや外部ライブラリは不要です。

`nether-gate/` にソース、`plugin.yml`、ビルド済みの `Gate.jar` を置いてください。
