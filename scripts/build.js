#!/usr/bin/env node
// idlelock.js から圧縮版を作り、GitHub Pages 用に docs/ へ写す。
//   node scripts/build.js          作る
//   node scripts/build.js --check  作り直しが必要か確かめる（CI 用）
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { minify } = require('terser');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'idlelock.js');
const pkg = require(path.join(root, 'package.json'));

async function build() {
    const code = fs.readFileSync(src, 'utf8');
    const m = code.match(/var VERSION = '([^']+)'/);
    if (!m || m[1] !== pkg.version) throw new Error(`idlelock.js の VERSION (${m && m[1]}) と package.json の version (${pkg.version}) が違います`);
    if (!code.includes(`IdleLock v${pkg.version} `)) throw new Error('idlelock.js 冒頭のコメントの版が package.json と違います');
    const out = await minify(code, { compress: { passes: 2 }, mangle: true, format: { comments: false } });
    const banner = `/*! IdleLock v${pkg.version} | (c) 2026 monou-jp (https://monou.jp) | BSD-3-Clause */\n`;
    return { 'idlelock.min.js': banner + out.code + '\n', 'docs/idlelock.min.js': banner + out.code + '\n', 'docs/idlelock.js': code };
}

build().then((files) => {
    const check = process.argv.includes('--check');
    let stale = [];
    for (const [rel, body] of Object.entries(files)) {
        const file = path.join(root, rel);
        const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
        if (old === body) continue;
        if (check) stale.push(rel); else { fs.writeFileSync(file, body); console.log('wrote', rel, `(${Buffer.byteLength(body)} bytes)`); }
    }
    if (check && stale.length) { console.error('作り直しが必要です: ' + stale.join(', ') + '\n  npm run build を実行してください'); process.exit(1); }
    if (check) console.log('build: ok');
}).catch((e) => { console.error(e.message || e); process.exit(1); });
