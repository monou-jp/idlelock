// 実際のブラウザで動きを確かめる（npm run test:e2e）
// 既定では、インストール済みの Google Chrome を使う。
// Chrome がない環境では `npx playwright install chromium` のあと、IDLELOCK_BROWSER=chromium を指定する。
const { defineConfig } = require('@playwright/test');

const PORT = 8090;
const browser = process.env.IDLELOCK_BROWSER || 'chrome';

module.exports = defineConfig({
    testDir: 'test/e2e',
    timeout: 30000,
    fullyParallel: false,
    workers: 1,
    reporter: process.env.CI ? 'github' : 'list',
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        channel: browser === 'chromium' ? undefined : browser,
        browserName: 'chromium',
        locale: 'ja-JP',
        timezoneId: 'Asia/Tokyo'
    },
    webServer: {
        command: 'node examples/server.js',
        env: { PORT: String(PORT) },
        url: `http://127.0.0.1:${PORT}/examples/`,
        reuseExistingServer: !process.env.CI
    }
});
