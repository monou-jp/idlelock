/*!
 * IdleLock v1.0.0 - 操作がないときに画面を隠す、共有端末向けライブラリ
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
    var VERSION = '1.0.0';
    var DEFAULTS = {
        timeout: 300,            // 無操作とみなすまでの秒数
        warn: 30,                // 隠す何秒前から予告を出すか（0 = 予告なし）
        mode: 'cover',           // cover: 画面を隠す / logout: logoutUrl・logoutForm でログアウト
        scope: 'default',        // 同じ名前のタブどうしで連動する
        logoutUrl: '', logoutForm: '',
        title: '離席中', message: '内容を見られないよう、画面を隠しています。続けるには下のボタンを押してください。',
        resume: '画面を戻す', maskTitle: '画面を隠しています',
        warnText: '操作がないため、あと {sec} 秒で画面を隠します。', stay: '操作を続ける',
        passwordLabel: 'パスワード', wrong: '確認できませんでした。もう一度入力してください。',
        verify: null,            // function (password) → true / false / Promise。指定すると入力を求める
        onLock: null, onUnlock: null, onWarn: null,
        onActivity: null,        // サーバのセッションを延ばす通信などに（最短60秒おき）
        now: null
    };
    function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    function extend(to, from) { for (var k in from) if (has(from, k) && from[k] != null) to[k] = from[k]; return to; }

    // 経過時間から状態を決める（タイマーが止まるスリープ中の時間も数えられる）
    function phase(elapsed, timeout, warn) {
        var left = timeout - elapsed;
        if (left <= 0) return { state: 'lock', left: 0 };
        return left <= warn ? { state: 'warn', left: Math.ceil(left) } : { state: 'active', left: Math.ceil(left) };
    }
    if (!document) return { version: VERSION, phase: phase };

    var CSS = '.idlelock{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:1.5rem;border:0;box-sizing:border-box;z-index:2147483647;' +
        'background:var(--idlelock-bg,#1d2b3a);color:var(--idlelock-fg,#fff);font:inherit;line-height:1.7}' +
        '.idlelock:not([open]){display:none}.idlelock[open]{display:grid;place-items:center}.idlelock::backdrop{background:var(--idlelock-bg,#1d2b3a)}' +
        '.idlelock form{max-width:26rem;width:100%;text-align:center}.idlelock h2{font-size:1.4rem;margin:0 0 .5rem}.idlelock p{margin:0 0 1.25rem}' +
        '.idlelock label{display:block;text-align:left;margin:0 0 1rem}.idlelock input{display:block;width:100%;box-sizing:border-box;font:inherit;padding:.6em .7em;border:1px solid #8a95a3;border-radius:.4em;margin-top:.25rem;background:#fff;color:#1c2733}' +
        '.idlelock button,.idlelock-warn button{font:inherit;font-weight:700;padding:.6em 1.4em;border:0;border-radius:.4em;background:#fff;color:#1d2b3a;cursor:pointer}' +
        '.idlelock button:disabled{opacity:.6}.idlelock [role=alert]{color:#ffd3cf;min-height:1.7em;margin:0 0 .5rem}' +
        '.idlelock-warn{position:fixed;left:50%;bottom:1.25rem;transform:translateX(-50%);z-index:2147483646;display:flex;flex-wrap:wrap;gap:.6em 1em;align-items:center;justify-content:center;' +
        'width:max-content;max-width:calc(100vw - 2rem);box-sizing:border-box;padding:.75em 1.1em;border-radius:.5em;background:var(--idlelock-bg,#1d2b3a);color:var(--idlelock-fg,#fff);box-shadow:0 4px 18px rgba(0,0,0,.35);margin:0;border:0;inset-block-start:auto}' +
        'html.idlelock-on body>*:not(.idlelock){visibility:hidden!important}html.idlelock-on{overflow:hidden}' +
        '@media print{html.idlelock-on body{display:none!important}}';

    var self = null;
    function start(opts) {
        if (self) stop();
        var o = extend(extend(extend({}, DEFAULTS), window.IDLELOCK_CONFIG || {}), opts || {});
        o.timeout = +o.timeout; o.warn = Math.max(0, Math.min(+o.warn, o.timeout - 1));
        if (!(o.timeout >= 5)) throw new Error('IdleLock: timeout は5秒以上で指定してください');
        if (o.mode === 'logout' && !o.logoutUrl && !o.logoutForm) throw new Error('IdleLock: logout には logoutUrl か logoutForm が必要です');
        if (!document.getElementById('idlelock-css')) {
            var st = document.createElement('style'); st.id = 'idlelock-css'; st.textContent = CSS; document.head.appendChild(st);
        }
        self = { o: o, last: now(o), locked: false, wrote: 0, pinged: 0, off: [] };
        self.kLast = 'idlelock:' + o.scope + ':last'; self.kLock = 'idlelock:' + o.scope + ':lock';

        ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll', 'input'].forEach(function (t) { on(document, t, activity, { capture: true, passive: true }); });
        on(window, 'storage', function (e) {
            if (e.key === self.kLast && e.newValue) { self.last = Math.max(self.last, +e.newValue); tick(); }
            else if (e.key === self.kLock) {
                if (e.newValue === 'cover') lock(true);
                else if (e.newValue && e.newValue.indexOf('logout:') === 0) lock(true);
                else if (!e.newValue && self.locked) unlock(true);
            }
        });
        on(document, 'visibilitychange', function () { if (!document.hidden) tick(); });
        on(window, 'pageshow', tick); on(window, 'focus', tick);
        on(document, 'click', function (e) { if (e.target.closest && e.target.closest('[data-idlelock-now]')) { e.preventDefault(); lock(); } });
        self.timer = setInterval(tick, 1000);

        // 隠している間に再読み込みしたり新しいタブを開いても、隠したままにする
        if (o.mode === 'cover' && get(self.kLock) === 'cover') lock(true); else activity();
        return api;
    }
    function on(t, n, f, opt) { t.addEventListener(n, f, opt); self.off.push(function () { t.removeEventListener(n, f, opt); }); }
    function now(o) { return o.now ? o.now() : Date.now(); }
    function get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function put(k, v) { try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* 保存領域が使えない環境ではこのタブだけで動く */ } }

    function activity() {
        if (!self || self.locked) return;
        var t = now(self.o);
        // スリープ明けの最初の操作で時間切れを取り消さない
        if (phase((t - self.last) / 1000, self.o.timeout, self.o.warn).state === 'lock') { tick(); return; }
        self.last = t;
        if (t - self.wrote > 1000) { self.wrote = t; put(self.kLast, String(t)); }
        if (self.warn) closeWarn();
        if (self.o.onActivity && t - self.pinged > 60000) { self.pinged = t; self.o.onActivity(); }
    }
    function tick() {
        if (!self || self.locked) return;
        var other = +get(self.kLast) || 0, t = now(self.o);
        if (other > self.last && other <= t) self.last = other;       // 別タブで操作していればそちらに合わせる
        var p = phase((t - self.last) / 1000, self.o.timeout, self.o.warn);
        if (p.state === 'lock') lock(); else if (p.state === 'warn') showWarn(p.left); else if (self.warn) closeWarn();
    }

    function showWarn(left) {
        var o = self.o;
        if (!self.warn) {
            var w = document.createElement('div'), p = document.createElement('span'), b = document.createElement('button'), live = document.createElement('span');
            w.className = 'idlelock-warn'; b.type = 'button'; b.textContent = o.stay;
            p.setAttribute('aria-hidden', 'true');
            live.setAttribute('role', 'alert'); live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
            w.appendChild(p); w.appendChild(b); w.appendChild(live);
            if (w.showPopover) w.setAttribute('popover', 'manual');
            (topDialog() || document.body).appendChild(w);
            if (w.showPopover) w.showPopover();                       // 開いているダイアログより手前に出す
            live.textContent = o.warnText.replace('{sec}', left);     // 読み上げは最初の1回だけ
            self.warn = w; self.warnP = p;
            if (o.onWarn) o.onWarn(left);
        }
        self.warnP.textContent = o.warnText.replace('{sec}', left);
    }
    function topDialog() { var d = document.querySelectorAll('dialog[open]'); return d.length ? d[d.length - 1] : null; }
    function closeWarn() { self.warn.remove(); self.warn = null; }

    function lock(remote) {
        if (!self || self.locked) return;
        var o = self.o;
        self.locked = true;
        if (self.warn) closeWarn();
        cover();
        if (!remote) put(self.kLock, o.mode === 'logout' ? 'logout:' + now(o) : 'cover');
        if (o.onLock) o.onLock({ remote: !!remote });
        document.dispatchEvent(new CustomEvent('idlelock:lock', { detail: { remote: !!remote } }));
        if (o.mode === 'logout') {
            var f = o.logoutForm && document.querySelector(o.logoutForm);
            // ログアウト処理（POST）は最初に気づいたタブだけが行い、ほかのタブは画面を隠してから移動する
            if (f && !remote) f.submit();
            else if (o.logoutUrl) setTimeout(function () { window.location.replace(o.logoutUrl); }, remote ? 800 : 0);
        }
    }

    function cover() {
        var o = self.o, d = document.createElement('dialog'), f = document.createElement('form'), h = document.createElement('h2'), p = document.createElement('p'), b = document.createElement('button'), input, err;
        d.className = 'idlelock'; f.noValidate = true;
        h.textContent = o.title; h.id = 'idlelock-title'; d.setAttribute('aria-labelledby', h.id); p.textContent = o.message;
        f.appendChild(h); f.appendChild(p);
        if (o.verify && o.mode === 'cover') {
            var l = document.createElement('label'); l.textContent = o.passwordLabel;
            input = document.createElement('input'); input.type = 'password'; input.autocomplete = 'current-password'; l.appendChild(input);
            err = document.createElement('p'); err.setAttribute('role', 'alert');
            f.appendChild(l); f.appendChild(err);
        }
        if (o.mode === 'cover') { b.type = 'submit'; b.textContent = o.resume; f.appendChild(b); }
        d.appendChild(f);
        f.addEventListener('submit', function (e) {
            e.preventDefault(); e.stopPropagation();
            if (o.mode !== 'cover') return;
            if (!o.verify) { unlock(); return; }
            b.disabled = true; err.textContent = '';
            Promise.resolve().then(function () { return o.verify(input.value); }).then(function (ok) { return ok === true; }, function (e2) { console.warn('IdleLock:', e2); return false; }).then(function (ok) {
                b.disabled = false; input.value = '';
                if (ok) unlock(); else { err.textContent = o.wrong; input.focus(); }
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
        (input || b).focus();
        self.guard = new MutationObserver(function () {
            if (!self || !self.locked || self.dialog !== d) return;
            if (!d.isConnected) { document.body.appendChild(d); if (d.open) d.removeAttribute('open'); d.showModal(); }
        });
        self.guard.observe(document.body, { childList: true });
    }

    function unlock(remote) {
        if (!self || !self.locked || self.o.mode !== 'cover') return;
        var d = self.dialog, back = self.focus;
        self.locked = false; self.dialog = null; self.guard.disconnect();
        d.remove();
        document.documentElement.classList.remove('idlelock-on');
        document.title = self.title;
        self.last = now(self.o); self.wrote = 0;
        if (!remote) put(self.kLock, null);
        activity();
        if (back && back.isConnected && back.focus) back.focus();
        if (self.o.onUnlock) self.o.onUnlock({ remote: !!remote });
        document.dispatchEvent(new CustomEvent('idlelock:unlock', { detail: { remote: !!remote } }));
    }
    function stop() {
        if (!self) return;
        clearInterval(self.timer); self.off.forEach(function (f) { f(); });
        if (self.warn) closeWarn();
        if (self.locked) { self.locked = false; if (self.guard) self.guard.disconnect(); self.dialog.remove(); document.documentElement.classList.remove('idlelock-on'); document.title = self.title; }
        self = null;
    }
    // ログイン直後などに、前の利用者の状態を消す
    function reset(scope) { var s = scope || (self ? self.o.scope : 'default'); put('idlelock:' + s + ':lock', null); put('idlelock:' + s + ':last', null); if (self) { self.last = now(self.o); self.wrote = 0; } }

    var api = {
        version: VERSION, start: start, stop: stop, lock: function () { lock(); }, unlock: function () { unlock(); }, reset: reset, phase: phase,
        isLocked: function () { return !!(self && self.locked); }
    };

    // <body data-idlelock="300" data-idlelock-warn="30">
    function auto() {
        var b = document.body, v = b.getAttribute('data-idlelock'), c = window.IDLELOCK_CONFIG;
        if (v == null && !(c && c.autoInit)) return;
        var o = {}; if (v) o.timeout = +v;
        [['warn', 'warn'], ['mode', 'mode'], ['scope', 'scope'], ['logout-url', 'logoutUrl'], ['logout-form', 'logoutForm']].forEach(function (x) { var a = b.getAttribute('data-idlelock-' + x[0]); if (a != null) o[x[1]] = a; });
        start(o);
    }
    if (!window.IDLELOCK_CONFIG || window.IDLELOCK_CONFIG.autoInit !== false) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
    }
    return api;
});
