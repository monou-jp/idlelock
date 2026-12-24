# IdleLock

**Hide the screen when nobody is using it — a tiny library for shared terminals.**

IdleLock covers a web app's screen after a period of inactivity. It shows a countdown warning first, syncs across all open tabs, can ask for a password (verified on your server) before revealing the screen, or can sign the user out automatically. Built for business apps running on shared PCs in hospitals, front desks, schools and similar places.

[日本語](README.md) ・ **[Demo & docs (Japanese)](https://monou-jp.github.io/idlelock/)**

![Warning before hiding](docs/img/warn.png)

## Features

- Works with one attribute: `<body data-idlelock="300">` plus a script tag
- Countdown warning; any activity cancels it
- All tabs of the same app lock and unlock together
- Counts time spent in sleep, so the old screen can't be touched right after wake-up
- Stays locked across reloads and new tabs
- Masks the tab title and blocks printing while locked
- Password check on your server (`verifyUrl`), sign-out after too many failures (`maxAttempts`)
- Auto sign-out (navigate to a URL or POST a form)
- Keeps the server session alive while the user is active (`pingUrl`)
- "Lock now" button and keyboard shortcut (`hotkey`)
- `pause()` / `resume()` for video playback or long uploads
- Auto-scrolling and synthetic events don't count as activity
- No dependencies, single file (~14 KB minified, ~6 KB gzip), TypeScript types included

## Quick start

```html
<body data-idlelock="300" data-idlelock-warn="30" data-idlelock-lang="en">
  <button data-idlelock-now>Lock now</button>
  ...
  <script src="https://cdn.jsdelivr.net/gh/monou-jp/idlelock@1.1.0/idlelock.min.js" defer></script>
</body>
```

Call `IdleLock.reset()` right after a user signs in to clear the previous user's state.

Try the examples locally (Node.js 18+, no install needed):

```sh
git clone https://github.com/monou-jp/idlelock.git
cd idlelock
npm start   # → http://localhost:8080/examples/  (demo password: demo)
```

## Options

| Attribute | JS option | Default | Description |
|---|---|---|---|
| `data-idlelock` | `timeout` | `300` | Seconds until the screen is hidden (≥ 5) |
| `data-idlelock-warn` | `warn` | `30` | Seconds of warning before hiding. `0` disables |
| `data-idlelock-mode` | `mode` | `cover` | `cover` or `logout` |
| `data-idlelock-logout-url` | `logoutUrl` | – | URL to navigate to on sign-out |
| `data-idlelock-logout-form` | `logoutForm` | – | Selector of a form to POST on sign-out |
| `data-idlelock-verify-url` | `verifyUrl` | – | Same-origin URL; the password is POSTed, 2xx unlocks |
| `data-idlelock-verify-field` | `verifyField` | `password` | Field name for `verifyUrl` |
| – | `verify` | – | `password => boolean \| Promise<boolean>` |
| `data-idlelock-max-attempts` | `maxAttempts` | `0` | Sign out after N wrong passwords (needs `logoutUrl`/`logoutForm`) |
| `data-idlelock-ping-url` | `pingUrl` | – | POSTed at most once a minute while active |
| `data-idlelock-hotkey` | `hotkey` | – | e.g. `Ctrl+Alt+L` |
| `data-idlelock-count-closed` | `countClosed` | `false` | Also count time while all tabs were closed |
| `data-idlelock-scope` | `scope` | `default` | Tabs with the same scope are linked |
| `data-idlelock-lang` | `lang` | `ja` | `ja` or `en` |
| – | `onLock` `onUnlock` `onWarn` `onActivity` | – | Callbacks |

API: `start()`, `stop()`, `lock()`, `unlock()`, `pause()`, `resume()`, `touch()`, `reset()`, `remaining()`, `isLocked()`, `isPaused()`.
Events on `document`: `idlelock:warn`, `idlelock:lock`, `idlelock:unlock`.

## Security notes

IdleLock is a **privacy screen, not a security boundary** — anyone at the keyboard can remove it with developer tools. Always combine it with server-side session expiry and OS screen locking. Verify passwords on the server and rate-limit attempts there. See [SECURITY.md](SECURITY.md).

## License

[BSD 3-Clause](LICENSE) — by [monou.jp](https://monou.jp)
