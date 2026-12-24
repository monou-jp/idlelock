#!/usr/bin/env node
// docs/img/ のスクリーンショットと OGP 画像を撮り直す（npm run screenshots）
// 見本のサーバを起動し、Google Chrome（または IDLELOCK_BROWSER=chromium）で撮る。
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { chromium } = require('@playwright/test');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'docs', 'img');
const PORT = 8091;
const base = `http://127.0.0.1:${PORT}`;
const T0 = new Date('2026-12-24T09:00:00+09:00');

async function waitServer() {
    for (let i = 0; i < 50; i++) {
        try { const r = await fetch(base + '/examples/'); if (r.ok) return; } catch (e) { /* 起動待ち */ }
        await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('見本のサーバが起動しません');
}

(async () => {
    const server = spawn(process.execPath, [path.join(root, 'examples', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT) }), stdio: 'ignore' });
    try {
        await waitServer();
        const name = process.env.IDLELOCK_BROWSER || 'chrome';
        const browser = await chromium.launch(name === 'chromium' ? {} : { channel: name });
        const ctx = await browser.newContext({ viewport: { width: 1000, height: 520 }, deviceScaleFactor: 1.6, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
        const shot = async (page, file) => { await page.screenshot({ path: path.join(out, file) }); console.log('wrote docs/img/' + file); };
        const open = async (url) => {
            const page = await ctx.newPage();
            await page.clock.install({ time: T0 });
            await page.goto(base + url);
            await page.evaluate(() => localStorage.clear());
            await page.reload();
            await page.waitForFunction(() => window.IdleLock && IdleLock.remaining() !== null);
            return page;
        };

        // 予告
        let page = await open('/examples/basic.html');
        await page.mouse.move(980, 500);
        await page.clock.runFor(13000);
        await page.locator('.idlelock-warn').waitFor();
        await shot(page, 'warn.png');
        // 隠したとき
        await page.clock.runFor(10000);
        await page.locator('dialog.idlelock').waitFor();
        await page.locator('dialog.idlelock button').blur();
        await shot(page, 'lock.png');
        await page.close();

        // パスワードの確認
        page = await open('/examples/verify.html');
        await page.getByRole('button', { name: '席を離れる' }).click();
        await page.getByLabel('パスワード').fill('wrong');
        await page.getByLabel('パスワード').press('Enter');
        await page.getByRole('alert').filter({ hasText: '確認できませんでした' }).waitFor();
        await shot(page, 'verify.png');
        await page.close();

        // ログアウト（画面を隠したところで撮るため、送信は止める）
        page = await open('/examples/logout.html');
        await page.evaluate(() => { HTMLFormElement.prototype.submit = function () { /* 撮影のため送らない */ }; });
        await page.clock.runFor(21000);
        await page.locator('dialog.idlelock').waitFor();
        await shot(page, 'logout.png');
        await page.close();

        // OGP 画像（1200x630）
        const og = await browser.newPage({ viewport: { width: 1200, height: 630 } });
        const img = 'data:image/png;base64,' + fs.readFileSync(path.join(out, 'warn.png')).toString('base64');
        await og.setContent(`<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><style>
            body{margin:0;width:1200px;height:630px;background:#0b5c7a;color:#fff;font-family:"Hiragino Sans","Noto Sans JP","Yu Gothic UI",Meiryo,sans-serif;display:flex;align-items:center;gap:48px;padding:0 60px;box-sizing:border-box}
            .t{flex:0 0 470px}h1{font-size:76px;margin:0 0 18px;letter-spacing:-.01em}p{font-size:30px;line-height:1.55;margin:0 0 28px}.by{font-size:22px;opacity:.85}
            .s{flex:1;background:#fff;border-radius:16px;padding:10px;box-shadow:0 18px 40px rgba(0,0,0,.3)}.s img{display:block;width:100%;border-radius:8px}
            </style></head><body><div class="t"><h1>IdleLock</h1><p>操作がないときに<br>画面を隠す、<br>共有端末向けライブラリ</p><div class="by">門王 monou.jp</div></div><div class="s"><img src="${img}"></div></body></html>`);
        await og.waitForLoadState('load');
        await og.screenshot({ path: path.join(out, 'og.png') });
        console.log('wrote docs/img/og.png');
        await browser.close();
    } finally {
        server.kill();
    }
})().catch((e) => { console.error(e); process.exit(1); });
