# 変更履歴

この形式は [Keep a Changelog](https://keepachangelog.com/ja/1.1.0/) にもとづき、版は [Semantic Versioning](https://semver.org/lang/ja/) に従います。

## [1.1.0] - 2026-12-24

### 追加

- `verifyUrl` / `data-idlelock-verify-url`: パスワードをサーバに POST して確かめる（JavaScript を書かずに使える）。同じオリジンのURLだけ指定できる。`<meta name="csrf-token">` があれば `X-CSRF-Token` ヘッダで送る
- `maxAttempts` / `data-idlelock-max-attempts`: パスワードを続けて間違えたらログアウトする。回数はタブや再読み込みをまたいで数える
- `pingUrl` / `data-idlelock-ping-url`: 操作があったとき、最短60秒おきに POST する（サーバのセッション延長に）
- `hotkey` / `data-idlelock-hotkey`: キー操作ですぐに隠す（例: `Ctrl+Alt+L`）
- `countClosed` / `data-idlelock-count-closed`: 全タブを閉じていた時間も数える
- `lang` / `data-idlelock-lang`: 英語の文言（`en`）
- `IdleLock.pause()` / `resume()` / `isPaused()`: 動画の再生中や長い処理の間、一時停止する
- `IdleLock.remaining()`: 隠すまでの残り秒数
- `IdleLock.touch()`: 操作があったことにする
- `idlelock:warn` イベント
- 隠した画面に、隠した時刻を出す（`sinceText`）
- パスワードの入力が空のときの案内（`empty`）、`verify` を使うときの説明（`verifyMessage`）、ログアウトしたときの説明（`logoutMessage`）
- TypeScript の型定義 `idlelock.d.ts`
- 手元で試す見本 `examples/` と、見本のサーバ（`npm start`）
- ブラウザで動かすテスト（Playwright）と CI

### 修正

- `onLock` などの利用者の関数が例外を出すと、ログアウトが行われなかった
- 保存領域に数値でない値や未来の時刻が書かれると、二度と隠れなくなった
- 自動スクロールや、画面が動いただけで出る `pointermove`、スクリプトから送った操作で、時間が延びていた
- `mode` を書き間違えると、戻すボタンのない画面のまま戻せなくなった
- ログアウト用のフォームに `name="submit"` の部品があると、送れなかった
- `warn` に数値でない値を指定すると、予告が出なかった
- 予告を表示していたダイアログが閉じると、それ以降の予告が出なかった
- 隠している間にアプリが題名を変えると、タブに表示されていた
- パスワードが空のままでも、確認の処理を呼んでいた
- `data-idlelock` の指定が誤っていると、ページのほかのスクリプトまで止まることがあった（エラーはコンソールに出す）

## [1.0.0] - 2026-12-23

- 最初の公開

[1.1.0]: https://github.com/monou-jp/idlelock/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/monou-jp/idlelock/releases/tag/v1.0.0
