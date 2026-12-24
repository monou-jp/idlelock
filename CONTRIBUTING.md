# 開発に参加する

不具合の報告、改善の提案、プルリクエストを歓迎します。

## 不具合の報告・提案

[Issues](https://github.com/monou-jp/idlelock/issues) に書いてください。不具合の場合は、次があると早く直せます。

- ブラウザと版（例: Chrome 131、Safari 18）
- IdleLock の版（`IdleLock.version`）
- 再現の手順と、できれば最小の HTML

セキュリティに関わる問題は、Issue ではなく [SECURITY.md](SECURITY.md) の方法で知らせてください。

## 開発の準備

Node.js 18 以降が必要です。

```sh
git clone https://github.com/monou-jp/idlelock.git
cd idlelock
npm install
npm start          # 見本: http://localhost:8080/examples/
```

## ファイルの配置

```
idlelock.js         本体（編集するのはこのファイル）
idlelock.min.js     圧縮版（npm run build で作る。手で編集しない）
idlelock.d.ts       TypeScript の型定義
docs/               GitHub Pages（説明とデモ）。docs/idlelock*.js は build で写す
examples/           手元で試す見本と、見本のサーバ
scripts/            build（圧縮・写し）と、スクリーンショットの作成
test/unit/          Node で動く単体テスト
test/e2e/           実際のブラウザで動かすテスト（Playwright）
```

## 変更したら

```sh
npm run build      # idlelock.min.js と docs/ の写しを作り直す
npm test           # 単体テスト
npm run test:e2e   # ブラウザのテスト（Google Chrome を使う）
```

Chrome がない環境では、次のように Chromium を使えます。

```sh
npx playwright install chromium
IDLELOCK_BROWSER=chromium npm run test:e2e
```

画面が変わったときは、`npm run screenshots` で `docs/img/` の画像を撮り直してください。

## 書き方の約束

- 依存ライブラリは追加しません。1ファイルで動くことを保ちます
- 古い書き方（`var`・`function`）のまま、ビルドなしで読み込めるようにします
- 画面に出す文字は `textContent` で入れ、`innerHTML` は使いません
- 利用者の関数（`onLock` など）は `call()` を通して呼び、例外で処理を止めません
- 動きを変えたら、テストと README・docs の説明もあわせて直します
- 版を上げるときは `package.json`・`idlelock.js`（冒頭のコメントと `VERSION`）・`idlelock.d.ts`・`CHANGELOG.md` をそろえます

## リリースの手順（管理者向け）

1. 上の各ファイルの版をそろえ、`npm run build` と全テストを通す
2. `main` に入れて、`vX.Y.Z` のタグを付けて push する
3. GitHub の Releases に CHANGELOG の内容を書く
4. 必要なら `npm publish`
