// 実際のブラウザで、時計を早送りしながら動きを確かめる
const { test, expect } = require('@playwright/test');

const T0 = new Date('2026-12-24T09:00:00+09:00');
const dialog = (page) => page.locator('dialog.idlelock');
const warn = (page) => page.locator('.idlelock-warn');

// 同じオリジンの /test/fixture.html として、任意の HTML を返す
async function fixture(page, { attrs = '', script = '', body = '' } = {}) {
    await page.route('**/test/fixture.html', (route) => route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>見本の画面</title></head>
<body ${attrs}><main><h1>見本の内容</h1><p>患者 00123 見本 太郎</p>${body}</main>
<script src="/idlelock.js"></script><script>${script}</script></body></html>`
    }));
    await page.goto('/test/fixture.html');
    await freeze(page);
}
// 時計を止め、runFor でだけ進むようにする（実時間の遅れでテストが揺れないように）
async function freeze(page) {
    const t = await page.evaluate(() => Date.now()).catch(() => null);
    if (t !== null) await page.clock.pauseAt(t + 50).catch(() => {});
}
async function open(page, url) {
    await page.clock.install({ time: T0 });
    await page.goto(url);
    await page.waitForFunction(() => window.IdleLock && IdleLock.remaining() !== null);
    await freeze(page);
}

test.beforeEach(async ({ context }) => {
    await context.clearCookies();
});

test('予告を出し、時間が来たら隠し、ボタンで戻す', async ({ page }) => {
    await open(page, '/examples/basic.html');
    await page.clock.runFor(9000);
    await expect(warn(page)).toHaveCount(0);
    await page.clock.runFor(2000);
    await expect(warn(page)).toContainText(/あと (9|10) 秒/);         // 1秒おきの確認のどこで止まったかで、1秒ずれる
    await page.clock.runFor(10000);
    await expect(dialog(page)).toBeVisible();
    await expect(warn(page)).toHaveCount(0);
    await expect(page).toHaveTitle('画面を隠しています');
    await expect(page.locator('.idlelock-since')).toHaveText('09:00 から隠しています');
    await page.getByRole('button', { name: '画面を戻す' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page).toHaveTitle('受付一覧 - 見本');
});

test('予告中に操作すると、取り消して数え直す', async ({ page }) => {
    await open(page, '/examples/basic.html');
    await page.clock.runFor(12000);
    await expect(warn(page)).toBeVisible();
    await page.mouse.move(200, 300);
    await expect(warn(page)).toHaveCount(0);
    await page.clock.runFor(15000);
    await expect(dialog(page)).toHaveCount(0);
    await page.clock.runFor(6000);
    await expect(dialog(page)).toBeVisible();
});

test('ボタンとショートカットキーで、すぐに隠す', async ({ page }) => {
    await open(page, '/examples/basic.html');
    await page.getByRole('button', { name: '席を離れる' }).click();
    await expect(dialog(page)).toBeVisible();
    await page.getByRole('button', { name: '画面を戻す' }).click();
    await page.keyboard.press('Control+Alt+KeyL');
    await expect(dialog(page)).toBeVisible();
});

test('Esc やスクリプトで消されても、隠したままにする', async ({ page }) => {
    await open(page, '/examples/basic.html');
    await page.getByRole('button', { name: '席を離れる' }).click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeVisible();
    await page.evaluate(() => document.querySelector('dialog.idlelock').remove());
    await expect(dialog(page)).toBeVisible();
    await page.evaluate(() => document.querySelector('dialog.idlelock').close());
    await expect(dialog(page)).toBeVisible();
});

test('再読み込みしても、隠したままにする', async ({ page }) => {
    await open(page, '/examples/basic.html');
    await page.getByRole('button', { name: '席を離れる' }).click();
    await page.reload();
    await expect(dialog(page)).toBeVisible();
});

test('隠している間に題名を変えられても、タブには出さない', async ({ page }) => {
    await open(page, '/examples/basic.html');
    await page.getByRole('button', { name: '席を離れる' }).click();
    await page.evaluate(() => { document.title = '見本 太郎さん'; });
    await page.clock.runFor(1100);
    await expect(page).toHaveTitle('画面を隠しています');
    await page.getByRole('button', { name: '画面を戻す' }).click();
    await expect(page).toHaveTitle('見本 太郎さん');
});

test('複数のタブで、隠す・戻すが連動する', async ({ context }) => {
    const a = await context.newPage(), b = await context.newPage();
    await open(a, '/examples/basic.html');
    await open(b, '/examples/basic.html');
    await a.getByRole('button', { name: '席を離れる' }).click();
    await expect(dialog(b)).toBeVisible();
    await a.getByRole('button', { name: '画面を戻す' }).click();
    await expect(dialog(b)).toHaveCount(0);
});

test('別のタブで操作していれば、隠さない', async ({ context }) => {
    const a = await context.newPage(), b = await context.newPage();
    await open(a, '/examples/basic.html');
    await open(b, '/examples/basic.html');
    for (let i = 0; i < 4; i++) {
        await a.clock.runFor(8000); await b.clock.runFor(8000);
        await b.mouse.move(100 + i * 10, 200);
    }
    await a.clock.runFor(1000);
    await expect(dialog(a)).toHaveCount(0);
});

test('自動スクロールや、スクリプトから送った操作では延長しない', async ({ page }) => {
    await page.clock.install({ time: T0 });
    await fixture(page, { attrs: 'data-idlelock="20" data-idlelock-warn="0"', body: '<div style="height:5000px"></div>' });
    await page.mouse.move(50, 50);
    for (let i = 0; i < 5; i++) {
        await page.clock.runFor(5000);
        await page.evaluate((y) => {
            window.scrollTo(0, y);
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
            document.dispatchEvent(new PointerEvent('pointerdown'));
        }, i * 300);
        await page.mouse.move(50, 50);                            // 位置の変わらない pointermove
    }
    await expect(dialog(page)).toBeVisible();
});

test('保存領域に壊れた時刻や未来の時刻を書かれても、隠す', async ({ context }) => {
    const a = await context.newPage(), b = await context.newPage();
    await a.clock.install({ time: T0 });
    await fixture(a, { attrs: 'data-idlelock="20" data-idlelock-warn="0"' });
    await b.goto('/examples/index.html');
    await b.evaluate(() => localStorage.setItem('idlelock:default:last', 'abc'));
    await b.evaluate(() => localStorage.setItem('idlelock:default:last', '9000000000000000'));
    await a.clock.runFor(21000);
    await expect(dialog(a)).toBeVisible();
});

test('自分の関数が例外を出しても、ログアウトする', async ({ page }) => {
    await page.clock.install({ time: T0 });
    await fixture(page, {
        script: `IdleLock.start({ timeout: 10, warn: 0, mode: 'logout', logoutUrl: '/examples/logged-out.html',
            onLock: function () { throw new Error('壊れた処理'); }, onActivity: function () { throw new Error('壊れた処理'); } });`
    });
    await page.clock.runFor(11000);
    await page.waitForURL('**/examples/logged-out.html');
});

test('logout: POST のフォームを送る（name="submit" の部品があっても）', async ({ page }) => {
    await page.clock.install({ time: T0 });
    await fixture(page, {
        attrs: 'data-idlelock="10" data-idlelock-warn="0" data-idlelock-mode="logout" data-idlelock-logout-form="#out"',
        body: '<form id="out" method="post" action="/api/logout"><input type="hidden" name="submit" value="1"></form>'
    });
    await page.clock.runFor(11000);
    await page.waitForURL('**/examples/logged-out.html');
    expect(await page.evaluate(() => localStorage.getItem('idlelock:default:last'))).toBeNull();
});

test('mode の書き間違いは、始める前に知らせる', async ({ page }) => {
    await fixture(page, {
        script: `try { IdleLock.start({ mode: 'logut' }); window.err = ''; } catch (e) { window.err = e.message; }`
    });
    expect(await page.evaluate(() => window.err)).toContain('mode');
    await expect(dialog(page)).toHaveCount(0);
});

test('verifyUrl: 別のオリジンは指定できない', async ({ page }) => {
    await fixture(page, {
        script: `try { IdleLock.start({ verifyUrl: 'https://example.com/verify' }); window.err = ''; } catch (e) { window.err = e.message; }`
    });
    expect(await page.evaluate(() => window.err)).toContain('verifyUrl');
});

test('パスワードをサーバで確かめてから戻す', async ({ page }) => {
    await open(page, '/examples/verify.html');
    await page.getByRole('button', { name: '席を離れる' }).click();
    const pw = page.getByLabel('パスワード');
    await expect(pw).toBeFocused();
    await page.getByRole('button', { name: '画面を戻す' }).click();
    await expect(page.getByRole('alert')).toHaveText('パスワードを入力してください。');
    await pw.fill('wrong');
    await pw.press('Enter');
    await expect(page.getByRole('alert')).toHaveText('確認できませんでした。もう一度入力してください。');
    await expect(dialog(page)).toBeVisible();
    await pw.fill('demo');
    await pw.press('Enter');
    await expect(dialog(page)).toHaveCount(0);
});

test('パスワードを続けて間違えると、ログアウトする', async ({ page }) => {
    await open(page, '/examples/verify.html');
    await page.getByRole('button', { name: '席を離れる' }).click();
    const pw = page.getByLabel('パスワード');
    for (let i = 0; i < 2; i++) {
        await pw.fill('wrong' + i); await pw.press('Enter');
        await expect(page.getByRole('alert')).toHaveText(/確認できませんでした/);
    }
    // 再読み込みしても、間違えた回数は消えない
    await page.reload();
    await page.getByLabel('パスワード').fill('wrong2');
    await page.getByLabel('パスワード').press('Enter');
    await page.waitForURL('**/examples/logged-out.html');
});

test('countClosed: 全タブを閉じていた時間も数える', async ({ page }) => {
    await page.clock.install({ time: T0 });
    await page.goto('/examples/index.html');
    await page.evaluate((t) => localStorage.setItem('idlelock:default:last', String(t - 600000)), T0.getTime());
    await fixture(page, { attrs: 'data-idlelock="300"' });
    await expect(dialog(page)).toHaveCount(0);
    await page.evaluate((t) => localStorage.setItem('idlelock:default:last', String(t - 600000)), T0.getTime());
    await fixture(page, { attrs: 'data-idlelock="300" data-idlelock-count-closed' });
    await expect(dialog(page)).toBeVisible();
});

test('一時停止中は隠さず、再開すると数え直す', async ({ page }) => {
    await open(page, '/examples/api.html');
    await page.getByRole('button', { name: '一時停止（pause）' }).click();
    await page.clock.runFor(60000);
    await expect(dialog(page)).toHaveCount(0);
    await page.getByRole('button', { name: '再開（resume）' }).click();
    await page.clock.runFor(15000);
    await expect(dialog(page)).toHaveCount(0);
    await page.clock.runFor(6000);
    await expect(dialog(page)).toBeVisible();
    await expect(page.locator('#log')).toContainText('予告 あと10秒');
    await expect(page.locator('#log')).toContainText('隠した');
});

test('英語の文言に切り替える', async ({ page }) => {
    await page.clock.install({ time: T0 });
    await fixture(page, { attrs: 'data-idlelock="10" data-idlelock-lang="en"' });
    await page.evaluate(() => IdleLock.lock());
    await expect(page.getByRole('button', { name: 'Show screen' })).toBeVisible();
    await expect(page).toHaveTitle('Screen hidden');
});

test('印刷しても内容が出ない', async ({ page }) => {
    await open(page, '/examples/basic.html');
    await page.getByRole('button', { name: '席を離れる' }).click();
    await page.emulateMedia({ media: 'print' });
    expect(await page.evaluate(() => getComputedStyle(document.body).display)).toBe('none');
});
