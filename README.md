# IdleLock

[![CI](https://github.com/monou-jp/idlelock/actions/workflows/ci.yml/badge.svg)](https://github.com/monou-jp/idlelock/actions/workflows/ci.yml)
[![License: BSD-3-Clause](https://img.shields.io/badge/license-BSD--3--Clause-blue.svg)](LICENSE)

**操作がないときに画面を隠す、共有端末向けライブラリ**

席を離れた端末の画面を、指定した時間で隠します。予告、複数タブの連動、パスワード確認、自動ログアウトに対応します。病院・窓口・学校など、何人もで使う端末で動く業務システム向けです。

[English](README.en.md) ・ **[説明とデモ（GitHub Pages）](https://monou-jp.github.io/idlelock/)**

![隠す前の予告](docs/img/warn.png)

## こんなときに

- ナースステーションや窓口の端末で、画面を開いたまま席を離れる
- 複数のタブを開いていても、まとめて隠したい
- 放置された画面を、自動でログアウトさせたい
- 自作の業務システムに、離席対策を後付けしたい

## 特徴

- `<body data-idlelock="300">` と script の読み込みだけで動く
- 隠す前に残り秒数を予告し、続けて操作すれば取り消せる
- 同じシステムを開いている全タブで連動する
- スリープ中の時間も数えるので、復帰直後に前の画面を触れない
- 再読み込みや新しいタブを開いても、隠した状態が続く
- タブの題名も差し替え、印刷もできなくする
- サーバでパスワードを確かめてから戻す。続けて間違えたらログアウト
- 自動でログアウト（URL へ移る / POST のフォームを送る）
- 操作中はサーバのセッションを延ばす（`pingUrl`）
- 「席を離れる」ボタン、ショートカットキーですぐに隠す
- 動画の再生中などは一時停止できる
- 自動スクロールや、スクリプトから送った操作では延長しない
- 依存ライブラリなし、1ファイル（圧縮版 約14KB、gzip 約6KB）、TypeScript の型定義つき

## すぐに試す

Node.js 18 以降があれば、見本を手元で動かせます（依存ライブラリのインストールは不要です）。

```sh
git clone https://github.com/monou-jp/idlelock.git
cd idlelock
npm start
```

`http://localhost:8080/examples/` を開いてください。見本では 20 秒で隠れます。パスワードの見本は `demo` です。

| 見本 | 内容 |
|---|---|
| [basic.html](examples/basic.html) | 基本。予告、すぐに隠すボタン、ショートカットキー |
| [verify.html](examples/verify.html) | サーバでパスワードを確かめる。3回間違えるとログアウト |
| [logout.html](examples/logout.html) | POST のフォームで自動ログアウト |
| [api.html](examples/api.html) | JavaScript から使う。一時停止、残り時間、イベント |

## 導入のしかた

### 1. ファイルを用意する

どれか1つを選んでください。業務システムや、外部に接続できない環境では、ファイルを置く方法をおすすめします。

- **ファイルを置く**: [idlelock.min.js](idlelock.min.js) をダウンロードして、サイトの中に置く
- **npm**: `npm install github:monou-jp/idlelock`
- **CDN**:
  ```html
  <script src="https://cdn.jsdelivr.net/gh/monou-jp/idlelock@1.1.0/idlelock.min.js" defer></script>
  ```

### 2. HTML に書く

```html
<body data-idlelock="300" data-idlelock-warn="30">
  <button data-idlelock-now>席を離れる</button>  <!-- 任意: 押すとすぐに隠す -->
  ...
  <script src="idlelock.min.js" defer></script>
</body>
```

これで、5分（300秒）操作がなければ、30秒前に予告を出して画面を隠します。

### 3. 必要に応じて、パスワードやログアウトを足す

```html
<!-- 戻すときにパスワードを確かめ、3回間違えたらログアウト。操作中はセッションを延ばす -->
<body data-idlelock="300"
      data-idlelock-verify-url="/api/verify"
      data-idlelock-max-attempts="3"
      data-idlelock-logout-url="/logout"
      data-idlelock-ping-url="/api/ping">

<!-- 隠すかわりに、POST のフォームでログアウト -->
<body data-idlelock="600" data-idlelock-mode="logout" data-idlelock-logout-form="#logout">
  <form id="logout" method="post" action="/logout">...</form>
```

サーバ側で用意するものは、[サーバ側の準備](#サーバ側の準備) を見てください。

### 4. ログインした直後に、前の利用者の状態を消す

```js
IdleLock.reset();
```

## 使い方の流れ

![使い方の流れ](docs/img/flow.svg)

![時間の流れ](docs/img/timeline.svg)

## 画面の例

| 隠したときの画面 | パスワードを確かめる場合 |
|---|---|
| ![隠したときの画面](docs/img/lock.png) | ![パスワードを確かめる場合](docs/img/verify.png) |

## 指定できる項目

HTML の `data-*` 属性（`body` に書く）か、`IdleLock.start({...})` の項目で指定します。

| data 属性 | JavaScript | 既定値 | 内容 |
|---|---|---|---|
| `data-idlelock` | `timeout` | `300` | 隠すまでの秒数（5以上） |
| `data-idlelock-warn` | `warn` | `30` | 何秒前から予告するか。`0` で予告なし |
| `data-idlelock-mode` | `mode` | `cover` | `cover`: 画面を隠す / `logout`: ログアウトする |
| `data-idlelock-logout-url` | `logoutUrl` | なし | ログアウトで移るURL |
| `data-idlelock-logout-form` | `logoutForm` | なし | POST でログアウトするフォームのセレクタ |
| `data-idlelock-verify-url` | `verifyUrl` | なし | パスワードを POST して確かめるURL（同じオリジンのみ）。2xx で戻す |
| `data-idlelock-verify-field` | `verifyField` | `password` | `verifyUrl` に送る項目名 |
| — | `verify` | なし | `password => true / Promise`。自分で確かめる関数 |
| `data-idlelock-max-attempts` | `maxAttempts` | `0` | 続けて何回間違えたらログアウトするか（`logoutUrl` か `logoutForm` が必要） |
| `data-idlelock-ping-url` | `pingUrl` | なし | 操作中、最短60秒おきに POST するURL |
| `data-idlelock-hotkey` | `hotkey` | なし | すぐに隠すキー（例: `Ctrl+Alt+L`） |
| `data-idlelock-count-closed` | `countClosed` | `false` | 全タブを閉じていた時間も数える |
| `data-idlelock-scope` | `scope` | `default` | 同じ名前のタブどうしで連動する |
| `data-idlelock-lang` | `lang` | `ja` | 文言の言語（`ja` / `en`） |
| `data-idlelock-now`（button） | — | — | 押すとすぐに隠す |
| — | `onLock` `onUnlock` `onWarn` | なし | それぞれの時点で呼ぶ |
| — | `onActivity` | なし | 操作があったときに最短60秒おきに呼ぶ |

文言は `title` `message` `verifyMessage` `logoutMessage` `resume` `maskTitle` `warnText`（`{sec}` が秒数） `stay` `passwordLabel` `wrong` `empty` `sinceText`（`{time}` が時刻。空文字で出さない）で変えられます。色は CSS 変数 `--idlelock-bg` `--idlelock-fg` で変えられます。

`window.IDLELOCK_CONFIG` に項目を入れておくと、自動で始めるときにも使われます。`autoInit: false` で自動で始めず、`autoInit: true` で `data-idlelock` がなくても始めます。

## JavaScript から使う

```js
IdleLock.start({
  timeout: 300,
  verify: async pw => (await fetch('/relogin', { method: 'POST', body: new URLSearchParams({ pw }) })).ok,
  onActivity: () => fetch('/ping', { method: 'POST' })
});

IdleLock.lock();       // すぐに隠す
IdleLock.unlock();     // 戻す
IdleLock.pause();      // 一時停止（動画の再生中や長い処理の間に）
IdleLock.resume();     // 再開
IdleLock.touch();      // 操作があったことにする
IdleLock.remaining();  // 隠すまでの残り秒数
IdleLock.isLocked(); IdleLock.isPaused();
IdleLock.stop();
IdleLock.reset();      // ログイン直後に呼び、前の利用者の状態を消す

document.addEventListener('idlelock:lock', e => console.log(e.detail));  // idlelock:warn / idlelock:unlock も
```

TypeScript では、型定義 [idlelock.d.ts](idlelock.d.ts) が使えます。

## サーバ側の準備

`verifyUrl`・`pingUrl` を使う場合は、サーバに次の窓口を用意します。見本は [examples/server.js](examples/server.js) にあります。

| 窓口 | 受け取るもの | 返すもの |
|---|---|---|
| `POST verifyUrl` | フォーム形式の `password`、Cookie。`<meta name="csrf-token">` があれば `X-CSRF-Token` ヘッダ | 正しければ 2xx、違えば 401 など。**試行回数の制限もここで行う** |
| `POST pingUrl` | Cookie と `X-CSRF-Token` | セッションの期限を延ばし、204 など |
| `logoutUrl` / `logoutForm` | — | セッションを破棄して、ログイン画面へ |

## セキュリティの考え方

- **画面を隠すための道具で、セキュリティの境界にはなりません。** 開発者ツールを使えば外せます。サーバ側のセッション期限と、OS の画面ロックを必ず併用してください。
- `verify` なしの `cover` は、押すだけで戻せます。のぞき見の防止が目的です。
- `verifyUrl` は同じオリジンのURLしか指定できません。パスワードは必ずサーバで確かめ、試行回数もサーバ側で制限してください（`maxAttempts` は画面側の補助です）。
- 同じ `scope` のタブは連動します。パスワードなしのページと、パスワードありのページで `scope` を分けてください。
- 全タブを閉じて開き直したときは、開いた時点から数え直します（`countClosed` で変えられます）。長時間の放置はサーバ側の期限で止めてください。
- 入力中の内容は残ります。`logout` を使う場合は [DraftKeep](https://github.com/monou-jp/draftkeep) との併用が便利です。
- 保存領域（localStorage）には、時刻と状態だけを書きます。パスワードや画面の内容は保存しません。

脆弱性を見つけた場合は [SECURITY.md](SECURITY.md) を見てください。

## 動作環境

Chrome・Edge・Firefox・Safari の最近の版を想定しています。Internet Explorer では動きません。
自動テストは Chromium で行っています。ほかのブラウザで使う場合は、公開前に確認してください。

## ファイルの配置

```
idlelock.js         本体
idlelock.min.js     圧縮版
idlelock.d.ts       TypeScript の型定義
docs/               説明とデモ（GitHub Pages）
examples/           手元で試す見本と、見本のサーバ
scripts/            build・スクリーンショットの作成
test/               単体テスト（unit）と、ブラウザのテスト（e2e）
```

## 開発

```sh
npm install
npm run build      # 圧縮版と docs/ の写しを作る
npm test           # 単体テスト
npm run test:e2e   # ブラウザのテスト（Google Chrome を使う）
```

詳しくは [CONTRIBUTING.md](CONTRIBUTING.md) を見てください。変更履歴は [CHANGELOG.md](CHANGELOG.md) にあります。

## ライセンス

[BSD 3-Clause License](LICENSE)

制作: [門王](https://monou.jp)

docs の写真: [Jon Tyson](https://unsplash.com/photos/an-empty-office-desk-in-front-of-a-window-HsMVmGngmWM)、[Irshad Pathan](https://unsplash.com/photos/modern-office-with-desk-chairs-and-computer-bdeLBIPYUrE)（[Unsplash License](https://unsplash.com/license)）
