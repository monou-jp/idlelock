/*!
 * IdleLock v1.1.0 - 操作がないときに画面を隠す、共有端末向けライブラリ
 * Copyright (c) 2026 門王 (https://monou.jp)
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice, this
 *    list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its
 *    contributors may be used to endorse or promote products derived from
 *    this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
 * FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
 * DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
 * SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
 * CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
 * OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
 * OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */
(function (root, factory) {
    'use strict';
    var api = factory(root);
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.IdleLock = api;
})(typeof window !== 'undefined' ? window : this, function (window) {
    'use strict';

    var document = window && window.document;
    var VERSION = '1.1.0';
    var TEXTS = {
        ja: {
            title: '離席中', message: '内容を見られないよう、画面を隠しています。続けるには下のボタンを押してください。',
            verifyMessage: '内容を見られないよう、画面を隠しています。続けるには、パスワードを入力してください。',
            logoutMessage: '操作がなかったため、ログアウトしました。続けるには、もう一度ログインしてください。',
            resume: '画面を戻す', maskTitle: '画面を隠しています',
            warnText: '操作がないため、あと {sec} 秒で画面を隠します。', stay: '操作を続ける',
            passwordLabel: 'パスワード', wrong: '確認できませんでした。もう一度入力してください。',
            empty: 'パスワードを入力してください。', sinceText: '{time} から隠しています'
        },
        en: {
            title: 'Screen locked', message: 'The screen is hidden to protect its contents. Press the button below to continue.',
            verifyMessage: 'The screen is hidden to protect its contents. Enter your password to continue.',
            logoutMessage: 'You have been signed out because there was no activity. Please sign in again.',
            resume: 'Show screen', maskTitle: 'Screen hidden',
            warnText: 'No activity. The screen will be hidden in {sec} seconds.', stay: 'Keep working',
            passwordLabel: 'Password', wrong: 'Could not verify. Please try again.',
            empty: 'Please enter your password.', sinceText: 'Hidden since {time}'
        }
    };
    var DEFAULTS = {
        timeout: 300,            // 無操作とみなすまでの秒数
        warn: 30,                // 隠す何秒前から予告を出すか（0 = 予告なし）
        mode: 'cover',           // cover: 画面を隠す / logout: logoutUrl・logoutForm でログアウト
        scope: 'default',        // 同じ名前のタブどうしで連動する
        lang: 'ja',              // 文言の言語（ja / en）。各文言は個別にも差し替えられる
        logoutUrl: '', logoutForm: '',
        verify: null,            // function (password) → true / false / Promise。指定すると入力を求める
        verifyUrl: '',           // 同じオリジンのURL。パスワードを POST し、2xx なら戻す
        verifyField: 'password', // verifyUrl に送るときの項目名
        maxAttempts: 0,          // パスワードを続けて何回間違えたらログアウトするか（0 = 制限しない）
        pingUrl: '',             // 操作があったとき、最短60秒おきに POST する（サーバのセッション延長に）
        hotkey: '',              // すぐに隠すキー。例: 'Ctrl+Alt+L'
        countClosed: false,      // 全タブを閉じていた時間も数える（開いた時点で時間切れなら、すぐに隠す）
        onLock: null, onUnlock: null, onWarn: null,
        onActivity: null,        // サーバのセッションを延ばす通信などに（最短60秒おき）
        now: null
    };
    var EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'input'];

    function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    function extend(to, from) { for (var k in from) if (has(from, k) && from[k] != null) to[k] = from[k]; return to; }

    // 経過時間から状態を決める（タイマーが止まるスリープ中の時間も数えられる）
    function phase(elapsed, timeout, warn) {
        var left = timeout - elapsed;
        if (!(left > 0)) return { state: 'lock', left: 0 };      // NaN も時間切れとして扱う
        return left <= warn ? { state: 'warn', left: Math.ceil(left) } : { state: 'active', left: Math.ceil(left) };
    }
    // 'Ctrl+Alt+L' → { ctrl, alt, shift, meta, key }
    function parseHotkey(s) {
        if (!s) return null;
        var parts = String(s).toLowerCase().split('+').map(function (x) { return x.trim(); }).filter(Boolean), k = { ctrl: false, alt: false, shift: false, meta: false, key: '' };
        parts.forEach(function (p) {
            if (p === 'ctrl' || p === 'control') k.ctrl = true; else if (p === 'alt' || p === 'option') k.alt = true;
            else if (p === 'shift') k.shift = true; else if (p === 'meta' || p === 'cmd' || p === 'win') k.meta = true; else k.key = p;
        });
        return k.key ? k : null;
    }
    function matchHotkey(k, e) {
        if (!k || e.ctrlKey !== k.ctrl || e.altKey !== k.alt || e.shiftKey !== k.shift || e.metaKey !== k.meta) return false;
        var key = String(e.key || '').toLowerCase(), code = String(e.code || '').toLowerCase();
        return key === k.key || code === 'key' + k.key || code === 'digit' + k.key || code === k.key;
    }
    // 保存領域から読んだ時刻を検める（壊れた値や未来の値で、隠す処理を止められないようにする）
    function stamp(v, t) { var n = +v; return isFinite(n) && n > 0 && n <= t ? n : 0; }
    function isCover(v) { return v === 'cover' || (typeof v === 'string' && v.indexOf('cover:') === 0); }
    function isLogout(v) { return typeof v === 'string' && v.indexOf('logout:') === 0; }
    function fmtTime(t) { var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getHours()) + ':' + p(d.getMinutes()); }

    var util = { phase: phase, parseHotkey: parseHotkey, matchHotkey: matchHotkey, stamp: stamp };
    if (!document) return extend({ version: VERSION }, util);

    var CSS = '.idlelock{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:1.5rem;border:0;box-sizing:border-box;z-index:2147483647;' +
        'background:var(--idlelock-bg,#1d2b3a);color:var(--idlelock-fg,#fff);font:inherit;line-height:1.7}' +
        '.idlelock:not([open]){display:none}.idlelock[open]{display:grid;place-items:center}.idlelock::backdrop{background:var(--idlelock-bg,#1d2b3a)}' +
        '.idlelock form{max-width:26rem;width:100%;text-align:center}.idlelock h2{font-size:1.4rem;margin:0 0 .5rem}.idlelock h2:focus{outline:0}.idlelock p{margin:0 0 1.25rem}.idlelock .idlelock-since{font-size:.9em;opacity:.8}' +
        '.idlelock label{display:block;text-align:left;margin:0 0 1rem}.idlelock input{display:block;width:100%;box-sizing:border-box;font:inherit;padding:.6em .7em;border:1px solid #8a95a3;border-radius:.4em;margin-top:.25rem;background:#fff;color:#1c2733}' +
        '.idlelock button,.idlelock-warn button{font:inherit;font-weight:700;padding:.6em 1.4em;border:0;border-radius:.4em;background:var(--idlelock-fg,#fff);color:var(--idlelock-bg,#1d2b3a);cursor:pointer}' +
        '.idlelock button:disabled{opacity:.6}.idlelock [role=alert]{color:#ffd3cf;min-height:1.7em;margin:0 0 .5rem}' +
        '.idlelock-warn{position:fixed;left:50%;bottom:1.25rem;transform:translateX(-50%);z-index:2147483646;display:flex;flex-wrap:wrap;gap:.6em 1em;align-items:center;justify-content:center;' +
        'width:max-content;max-width:calc(100vw - 2rem);box-sizing:border-box;padding:.75em 1.1em;border-radius:.5em;background:var(--idlelock-bg,#1d2b3a);color:var(--idlelock-fg,#fff);box-shadow:0 4px 18px rgba(0,0,0,.35);margin:0;border:0;inset-block-start:auto}' +
        'html.idlelock-on body>*:not(.idlelock){visibility:hidden!important}html.idlelock-on{overflow:hidden}' +
        '@media print{html.idlelock-on body{display:none!important}}';

    var self = null;
    function start(opts) {
        if (self) stop();
        var user = extend(extend({}, window.IDLELOCK_CONFIG || {}), opts || {});
        var o = extend(extend(extend({}, DEFAULTS), TEXTS[user.lang] || TEXTS.ja), user);
        o.timeout = +o.timeout;
        if (!(o.timeout >= 5)) throw new Error('IdleLock: timeout は5秒以上で指定してください');
        o.warn = +o.warn; if (!isFinite(o.warn)) o.warn = DEFAULTS.warn;
        o.warn = Math.max(0, Math.min(o.warn, o.timeout - 1));
        o.maxAttempts = Math.max(0, Math.floor(+o.maxAttempts) || 0);
        if (o.mode !== 'cover' && o.mode !== 'logout') throw new Error('IdleLock: mode は cover か logout で指定してください');
        if ((o.mode === 'logout' || o.maxAttempts) && !o.logoutUrl && !o.logoutForm) throw new Error('IdleLock: logout と maxAttempts には logoutUrl か logoutForm が必要です');
        if (o.verifyUrl) {
            var u = new URL(o.verifyUrl, window.location.href);
            if (u.origin !== window.location.origin) throw new Error('IdleLock: verifyUrl は同じオリジンのURLで指定してください');
            if (!o.verify) o.verify = function (pw) { return send(u.href, o.verifyField, pw); };
        }
        if (!document.getElementById('idlelock-css')) {
            var st = document.createElement('style'); st.id = 'idlelock-css'; st.textContent = CSS; document.head.appendChild(st);
        }
        var t0 = now(o);
        self = { o: o, last: t0, locked: false, paused: false, wrote: 0, pinged: 0, off: [], hotkey: parseHotkey(o.hotkey) };
        self.kLast = 'idlelock:' + o.scope + ':last'; self.kLock = 'idlelock:' + o.scope + ':lock'; self.kFail = 'idlelock:' + o.scope + ':fails';

        EVENTS.forEach(function (t) { on(document, t, activity, { capture: true, passive: true }); });
        on(window, 'storage', function (e) {
            if (!self) return;
            if (e.key === self.kLast) { var v = stamp(e.newValue, now(self.o)); if (v > self.last) { self.last = v; tick(); } }
            else if (e.key === self.kLock) {
                if (isLogout(e.newValue)) lock(true, self.o.mode === 'logout' || !!self.o.logoutUrl || !!self.o.logoutForm);
                else if (isCover(e.newValue)) lock(true);
                else if (!e.newValue && self.locked) unlock(true);
            }
        });
        on(document, 'visibilitychange', function () { if (!document.hidden) tick(); });
        on(window, 'pageshow', tick); on(window, 'focus', tick);
        on(document, 'click', function (e) { if (e.target.closest && e.target.closest('[data-idlelock-now]')) { e.preventDefault(); lock(); } });
        if (self.hotkey) on(document, 'keydown', function (e) { if (self && !self.locked && matchHotkey(self.hotkey, e)) { e.preventDefault(); lock(); } }, true);
        self.timer = setInterval(loop, 1000);

        // 隠している間に再読み込みしたり新しいタブを開いても、隠したままにする
        var prev = stamp(get(self.kLast), t0);
        if (o.mode === 'cover' && isCover(get(self.kLock))) lock(true);
        else if (o.countClosed && prev && phase((t0 - prev) / 1000, o.timeout, o.warn).state === 'lock') { self.last = prev; lock(); }
        else activity();
        return api;
    }
    function on(t, n, f, opt) { t.addEventListener(n, f, opt); self.off.push(function () { t.removeEventListener(n, f, opt); }); }
    function now(o) { return o.now ? o.now() : Date.now(); }
    function get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function put(k, v) { try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* 保存領域が使えない環境ではこのタブだけで動く */ } }
    // 利用者の関数が例外を出しても、隠す・ログアウトする処理は止めない
    function call(fn, arg) {
        if (typeof fn !== 'function') return;
        try { var r = fn(arg); if (r && typeof r.then === 'function') r.then(null, report); return r; } catch (e) { report(e); }
    }
    function report(e) { if (window.console) console.error('IdleLock:', e); }
    function emit(name, detail) { document.dispatchEvent(new CustomEvent('idlelock:' + name, { detail: detail })); }
    function csrf() {
        var m = document.querySelector('meta[name="csrf-token"]'), h = {};
        if (m && m.content) h['X-CSRF-Token'] = m.content;
        return h;
    }
    function send(url, field, value) {
        var body = new URLSearchParams(); if (field) body.set(field, value);
        return window.fetch(url, { method: 'POST', body: body, credentials: 'same-origin', cache: 'no-store', headers: csrf(), keepalive: !field })
            .then(function (r) { return r.ok; });
    }

    function activity(e) {
        if (!self || self.locked) return;
        if (e) {
            if (e.isTrusted === false) return;                         // スクリプトから送られた操作は数えない
            if (e.type === 'pointermove') {                            // 画面が動いただけで出る pointermove は数えない
                if (e.screenX === self.px && e.screenY === self.py) return;
                self.px = e.screenX; self.py = e.screenY;
            }
        }
        var t = now(self.o);
        // スリープ明けの最初の操作で時間切れを取り消さない
        if (phase((t - self.last) / 1000, self.o.timeout, self.o.warn).state === 'lock') { tick(); return; }
        mark(t);
        if (t - self.pinged > 60000) {
            self.pinged = t;
            call(self.o.onActivity);
            if (self.o.pingUrl) send(self.o.pingUrl, '', '').then(null, report);
        }
    }
    function mark(t) {
        self.last = t;
        if (t - self.wrote > 1000) { self.wrote = t; put(self.kLast, String(t)); }
        if (self.warn) closeWarn();
    }
    function loop() {
        if (!self) return;
        // 隠している間にアプリが題名を変えても、タブには出さない
        if (self.locked && document.title !== self.o.maskTitle) { self.title = document.title; document.title = self.o.maskTitle; }
        tick();
    }
    function tick() {
        if (!self || self.locked) return;
        var t = now(self.o);
        if (self.paused) { mark(t); return; }                         // 一時停止中は、ほかのタブも隠れないよう時刻を書き続ける
        var other = stamp(get(self.kLast), t);
        if (other > self.last) self.last = other;                     // 別タブで操作していればそちらに合わせる
        var p = phase((t - self.last) / 1000, self.o.timeout, self.o.warn);
        if (p.state === 'lock') lock(); else if (p.state === 'warn') showWarn(p.left); else if (self.warn) closeWarn();
    }

    function showWarn(left) {
        var o = self.o;
        if (self.warn && !self.warn.isConnected) self.warn = null;    // 親のダイアログが閉じられたら作り直す
        if (!self.warn) {
            var w = document.createElement('div'), p = document.createElement('span'), b = document.createElement('button'), live = document.createElement('span');
            w.className = 'idlelock-warn'; b.type = 'button'; b.textContent = o.stay;
            p.setAttribute('aria-hidden', 'true');
            live.setAttribute('role', 'alert'); live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
            w.appendChild(p); w.appendChild(b); w.appendChild(live);
            if (w.showPopover) w.setAttribute('popover', 'manual');
            (topDialog() || document.body).appendChild(w);
            if (w.showPopover) { try { w.showPopover(); } catch (e) { /* 表示できなくても予告文は残る */ } } // 開いているダイアログより手前に出す
            live.textContent = o.warnText.replace('{sec}', left);     // 読み上げは最初の1回だけ
            self.warn = w; self.warnP = p;
            call(o.onWarn, left);
            emit('warn', { left: left });
        }
        self.warnP.textContent = o.warnText.replace('{sec}', left);
    }
    function topDialog() { var d = document.querySelectorAll('dialog[open]'); return d.length ? d[d.length - 1] : null; }
    function closeWarn() { self.warn.remove(); self.warn = null; }

    // logout: true のときはログアウトする（mode: 'logout'、パスワードの間違いすぎ、別タブのログアウト）
    function lock(remote, logout) {
        if (!self) return;
        var o = self.o, t = now(o);
        logout = !!logout || o.mode === 'logout';
        if (!self.locked) {
            self.locked = true; self.lockedAt = t;
            if (self.warn) closeWarn();
            cover(logout);
            if (!remote) put(self.kLock, (logout ? 'logout:' : 'cover:') + t);
            call(o.onLock, { remote: !!remote, logout: logout });
            emit('lock', { remote: !!remote, logout: logout });
        } else if (logout && !self.leaving) {
            showLogout();
            if (!remote) put(self.kLock, 'logout:' + t);
        }
        if (logout) leave(remote);
    }
    function leave(remote) {
        if (self.leaving) return;
        var o = self.o, f = o.logoutForm && document.querySelector(o.logoutForm);
        self.leaving = true;
        put(self.kLast, null); put(self.kFail, null);                 // 次にログインした人が、すぐ隠されないようにする
        // ログアウト処理（POST）は最初に気づいたタブだけが行い、ほかのタブは画面を隠してから移動する
        if (f && !remote) HTMLFormElement.prototype.submit.call(f);   // name="submit" の部品があっても送れるようにする
        else if (o.logoutUrl) setTimeout(function () { window.location.replace(o.logoutUrl); }, remote ? 800 : 0);
        else if (!f && !remote) report(new Error('logoutForm が見つかりません: ' + o.logoutForm));
        // logoutUrl がなく、別タブでログアウトした場合は、隠したまま止める（再読み込みすればログイン画面に移る）
    }

    function cover(logout) {
        var o = self.o, d = document.createElement('dialog'), f = document.createElement('form'), h = document.createElement('h2'), p = document.createElement('p'), b = document.createElement('button'), input, err;
        var canResume = !logout;
        d.className = 'idlelock'; f.noValidate = true;
        h.textContent = o.title; h.id = 'idlelock-title'; h.tabIndex = -1; d.setAttribute('aria-labelledby', h.id);
        p.textContent = logout ? o.logoutMessage : o.verify ? o.verifyMessage : o.message;
        f.appendChild(h); f.appendChild(p);
        if (o.sinceText && !logout) { var s = document.createElement('p'); s.className = 'idlelock-since'; s.textContent = o.sinceText.replace('{time}', fmtTime(self.lockedAt)); f.appendChild(s); }
        if (o.verify && canResume) {
            var l = document.createElement('label'); l.textContent = o.passwordLabel;
            input = document.createElement('input'); input.type = 'password'; input.autocomplete = 'current-password'; input.name = 'idlelock-password'; l.appendChild(input);
            err = document.createElement('p'); err.setAttribute('role', 'alert');
            f.appendChild(l); f.appendChild(err);
        }
        if (canResume) { b.type = 'submit'; b.textContent = o.resume; f.appendChild(b); }
        d.appendChild(f);
        f.addEventListener('submit', function (e) {
            e.preventDefault(); e.stopPropagation();
            if (!self || self.dialog !== d || self.leaving || !canResume || b.disabled) return;
            if (!o.verify) { unlock(); return; }
            if (!input.value) { err.textContent = o.empty; input.focus(); return; }
            b.disabled = true; err.textContent = '';
            Promise.resolve().then(function () { return o.verify(input.value); }).then(function (ok) { return ok === true; }, function (e2) { report(e2); return false; }).then(function (ok) {
                b.disabled = false; input.value = '';
                if (!self || self.dialog !== d) return;
                if (ok) { put(self.kFail, null); unlock(); return; }
                var n = (+get(self.kFail) || 0) + 1;                   // 回数はタブをまたいで数える
                put(self.kFail, String(n));
                if (o.maxAttempts && n >= o.maxAttempts) { lock(false, true); return; }
                err.textContent = o.wrong; input.focus();
            });
        });
        d.addEventListener('cancel', function (e) { e.preventDefault(); });
        // Esc の連打や他のスクリプトで閉じられても、解除するまでは出し直す
        d.addEventListener('close', function () { if (self && self.locked && self.dialog === d && d.isConnected) d.showModal(); });
        self.focus = document.activeElement; self.dialog = d; self.title = document.title;
        document.body.appendChild(d);
        document.documentElement.classList.add('idlelock-on');
        document.title = o.maskTitle;
        if (d.showModal) d.showModal(); else d.setAttribute('open', '');
        (input || (canResume ? b : h)).focus();
        self.guard = new MutationObserver(function () {
            if (!self || !self.locked || self.dialog !== d) return;
            if (!d.isConnected) { document.body.appendChild(d); if (d.open) d.removeAttribute('open'); d.showModal(); }
        });
        self.guard.observe(document.body, { childList: true });
    }
    // パスワード入力中の画面を、ログアウトの表示に切り替える
    function showLogout() {
        var f = self.dialog && self.dialog.querySelector('form');
        if (!f) return;
        while (f.childNodes.length > 1) f.removeChild(f.lastChild);   // 見出しだけ残す
        var p = document.createElement('p'); p.textContent = self.o.logoutMessage; f.appendChild(p);
    }

    function unlock(remote) {
        if (!self || !self.locked || self.leaving) return;
        var d = self.dialog, back = self.focus;
        self.locked = false; self.dialog = null; self.guard.disconnect();
        d.remove();
        document.documentElement.classList.remove('idlelock-on');
        document.title = self.title;
        self.last = now(self.o); self.wrote = 0;
        if (!remote) put(self.kLock, null);
        activity();
        if (back && back.isConnected && back.focus) back.focus();
        call(self.o.onUnlock, { remote: !!remote });
        emit('unlock', { remote: !!remote });
    }
    function stop() {
        if (!self) return;
        clearInterval(self.timer); self.off.forEach(function (f) { f(); });
        if (self.warn) closeWarn();
        if (self.locked) { self.locked = false; if (self.guard) self.guard.disconnect(); self.dialog.remove(); document.documentElement.classList.remove('idlelock-on'); document.title = self.title; }
        self = null;
    }
    // ログイン直後などに、前の利用者の状態を消す
    function reset(scope) {
        var s = scope || (self ? self.o.scope : 'default');
        ['lock', 'last', 'fails'].forEach(function (k) { put('idlelock:' + s + ':' + k, null); });
        if (self) { self.last = now(self.o); self.wrote = 0; }
    }
    function pause() { if (self && !self.paused) { self.paused = true; if (self.warn) closeWarn(); } }
    function resume() { if (self && self.paused) { self.paused = false; mark(now(self.o)); } }
    function remaining() {
        if (!self) return null;
        if (self.locked) return 0;
        if (self.paused) return self.o.timeout;
        return phase((now(self.o) - self.last) / 1000, self.o.timeout, self.o.warn).left;
    }

    var api = extend({
        version: VERSION, start: start, stop: stop, lock: function () { lock(); }, unlock: function () { unlock(); }, reset: reset,
        pause: pause, resume: resume, remaining: remaining,
        touch: function () { if (self && !self.locked) activity(); },
        isLocked: function () { return !!(self && self.locked); },
        isPaused: function () { return !!(self && self.paused); }
    }, util);

    // <body data-idlelock="300" data-idlelock-warn="30">
    var ATTRS = [['warn', 'warn'], ['mode', 'mode'], ['scope', 'scope'], ['lang', 'lang'], ['logout-url', 'logoutUrl'], ['logout-form', 'logoutForm'],
        ['verify-url', 'verifyUrl'], ['verify-field', 'verifyField'], ['max-attempts', 'maxAttempts'], ['ping-url', 'pingUrl'], ['hotkey', 'hotkey'], ['count-closed', 'countClosed']];
    function auto() {
        var b = document.body, v = b.getAttribute('data-idlelock'), c = window.IDLELOCK_CONFIG;
        if (v == null && !(c && c.autoInit)) return;
        var o = {}; if (v) o.timeout = +v;
        ATTRS.forEach(function (x) { var a = b.getAttribute('data-idlelock-' + x[0]); if (a != null) o[x[1]] = a; });
        if (has(o, 'countClosed')) o.countClosed = o.countClosed !== 'false';
        try { start(o); } catch (e) { report(e); }
    }
    if (!window.IDLELOCK_CONFIG || window.IDLELOCK_CONFIG.autoInit !== false) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
    }
    return api;
});
