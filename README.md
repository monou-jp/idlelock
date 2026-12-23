# IdleLock

**操作がないときに画面を隠す、共有端末向けライブラリ**

席を離れた端末の画面を、指定した時間で隠します。予告、複数タブの連動、パスワード確認、自動ログアウトに対応します。院内や窓口の端末で動かす業務システム向けです。

![隠す前の予告](docs/img/warn.png)

## こんなときに

- ナースステーションや窓口の端末で、画面を開いたまま席を離れる
- 複数のタブを開いていても、まとめて隠したい
- 放置された画面を、自動でログアウトさせたい
- 自作の業務システムに、離席対策を後付けしたい

## デモ・マニュアル

[https://monou-jp.github.io/idlelock/](https://monou-jp.github.io/idlelock/)

手元で確認する場合は、`docs/index.html` をブラウザで開いてください。

## 特徴

- `<body data-idlelock="300">` だけで動く
- 隠す前に残り秒数を予告し、続けて操作すれば取り消せる
- 同じシステムを開いている全タブで連動する
- スリープ中の時間も数えるので、復帰直後に前の画面を触れない
- 再読み込みや新しいタブを開いても、隠した状態が続く
- タブの題名も差し替え、印刷もできなくする
- サーバでパスワードを確認してから戻す、ログアウトする、も選べる
- 依存ライブラリなし、1ファイル（圧縮版は約9KB）

## 使い方の流れ

![使い方の流れ](docs/img/flow.svg)

## 使い方

```html
<body data-idlelock="300" data-idlelock-warn="30">
  <button data-idlelock-now>席を離れる</button>
  <script src="idlelock.js" defer></script>
</body>
```

圧縮版を使う場合は、`idlelock.min.js` に読み替えてください。

CDN から読み込む場合:

```html
<script src="https://cdn.jsdelivr.net/gh/monou-jp/idlelock@1.0.0/idlelock.min.js" defer></script>
```

## 画面の例

### 隠したときの画面

![隠したときの画面](docs/img/lock.png)

### パスワードを確認する場合

![パスワードを確認する場合](docs/img/verify.png)

## 指定できる項目

| 指定 | 既定値 | 内容 |
|---|---|---|
| `data-idlelock` / `timeout` | `300` | 隠すまでの秒数（5以上） |
| `data-idlelock-warn` / `warn` | `30` | 何秒前から予告するか。`0` で予告なし |
| `data-idlelock-mode` / `mode` | `cover` | `logout`: ログアウトする |
| `data-idlelock-logout-url` / `logoutUrl` | なし | ログアウト後に移るURL |
| `data-idlelock-logout-form` / `logoutForm` | なし | POSTでログアウトするフォームのセレクタ |
| `data-idlelock-scope` / `scope` | `default` | 同じ名前のタブどうしで連動する |
| `data-idlelock-now`（button） | なし | 押すとすぐに隠す |
| `verify` | なし | `password => true / Promise`。指定するとパスワードを求める |
| `onActivity` | なし | 操作があったときに最短60秒おきに呼ぶ。サーバのセッション延長に |
| `onLock` `onUnlock` `onWarn` | なし | それぞれの時点で呼ぶ |

## JavaScript から使う

```js
IdleLock.start({
  timeout: 300,
  verify: async pw => (await fetch('/relogin', { method: 'POST', body: new URLSearchParams({ pw }) })).ok,
  onActivity: () => fetch('/ping')
});

IdleLock.lock(); IdleLock.unlock(); IdleLock.isLocked(); IdleLock.stop();
IdleLock.reset();     // ログイン直後に呼び、前の利用者の状態を消す
```

## 注意点

- **画面を隠すための道具で、セキュリティの境界にはなりません。** 開発者ツールを使えば外せます。サーバ側のセッション期限と、OSの画面ロックを必ず併用してください。
- `verify` なしの `cover` は、押すだけで戻せます。のぞき見の防止が目的です。
- `verify` は必ずサーバで確認し、試行回数もサーバ側で制限してください。
- 全タブを閉じて開き直したときは、開いた時点から数え直します。長時間の放置はサーバ側の期限で止めてください。
- 入力中の内容は残ります。`logout` を使う場合は DraftKeep との併用が便利です。

## 動作環境

Chrome・Edge・Firefox・Safari の最近の版を想定しています。Internet Explorer では動きません。
動作確認は Chromium で行っています。ほかのブラウザで使う場合は、公開前に確認してください。

## テスト

```
npm test
```

Node.js 18 以降で動きます。

## ライセンス

[BSD 3-Clause License](LICENSE)

制作: [門王](https://monou.jp)
