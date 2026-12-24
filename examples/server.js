#!/usr/bin/env node
// IdleLock を手元で試すための、依存ライブラリなしの小さなサーバ。
//   node examples/server.js          → http://localhost:8080/examples/
//   PORT=3000 node examples/server.js
//
// 見本のため、本番では使わないでください。パスワードは「demo」固定です。
// 本番のサーバで行うべきことは、コメントで示しています。
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.PORT || 8080;
const HOST = process.env.HOST || '127.0.0.1';
const PASSWORD = 'demo';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.ico': 'image/x-icon' };

// 試行回数の制限（本番ではアカウント単位でも数え、保存先も共有のものにする）
const fails = new Map();
const LIMIT = 5, WINDOW = 5 * 60 * 1000;
function tooMany(ip) {
    const f = fails.get(ip);
    if (!f || Date.now() - f.since > WINDOW) { fails.delete(ip); return false; }
    return f.count >= LIMIT;
}
function failed(ip) {
    const f = fails.get(ip);
    if (!f || Date.now() - f.since > WINDOW) fails.set(ip, { count: 1, since: Date.now() });
    else f.count++;
}

function readBody(req, max = 4096) {
    return new Promise((resolve, reject) => {
        let size = 0; const chunks = [];
        req.on('data', (c) => { size += c.length; if (size > max) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}
function safeEqual(a, b) {
    const x = crypto.createHash('sha256').update(a).digest(), y = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(x, y);
}
// 別のサイトから送られた POST を断る（本番では CSRF トークンも確かめる）
function sameOrigin(req) {
    const origin = req.headers.origin;
    return !origin || origin === `http://${req.headers.host}`;
}
function send(res, status, body = '', headers = {}) {
    res.writeHead(status, Object.assign({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, headers));
    res.end(body);
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const ip = req.socket.remoteAddress;
    try {
        if (req.method === 'POST') {
            if (!sameOrigin(req)) return send(res, 403, 'forbidden');
            if (url.pathname === '/api/verify') {
                if (tooMany(ip)) return send(res, 429, 'too many attempts');
                const pw = new URLSearchParams(await readBody(req)).get('password') || '';
                if (safeEqual(pw, PASSWORD)) { fails.delete(ip); return send(res, 204); }
                failed(ip);
                return send(res, 401, 'unauthorized');
            }
            if (url.pathname === '/api/ping') {
                // 本番では、ここでサーバ側のセッションの期限を延ばす
                console.log(new Date().toISOString(), 'ping');
                return send(res, 204);
            }
            if (url.pathname === '/api/logout') {
                // 本番では、ここでセッションを破棄する
                await readBody(req);
                console.log(new Date().toISOString(), 'logout');
                return send(res, 303, '', { Location: '/examples/logged-out.html' });
            }
            return send(res, 404, 'not found');
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed', { Allow: 'GET, HEAD, POST' });

        let p = decodeURIComponent(url.pathname);
        if (p === '/') return send(res, 302, '', { Location: '/examples/' });
        if (p.endsWith('/')) p += 'index.html';
        const file = path.resolve(ROOT, '.' + p);
        // 公開してよい場所だけを返す（node_modules や .git、上の階層は返さない）
        const rel = path.relative(ROOT, file);
        const allowed = /^(examples|docs)[\\/]/.test(rel) || rel === 'idlelock.js' || rel === 'idlelock.min.js';
        if (rel.startsWith('..') || path.isAbsolute(rel) || !allowed) return send(res, 404, 'not found');
        fs.readFile(file, (err, data) => {
            if (err) return send(res, 404, 'not found');
            send(res, 200, req.method === 'HEAD' ? '' : data, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
        });
    } catch (e) {
        send(res, 400, 'bad request');
    }
});

server.listen(PORT, HOST, () => {
    console.log(`IdleLock の見本: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/examples/`);
    console.log('見本のパスワード: demo / 止めるには Ctrl+C');
});
