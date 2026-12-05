'use strict';
/* เส้นทาง Gemini ของ proxy (tools/claude-proxy/server.js): ไม่ใช้เครือข่ายจริง ใช้ upstream จำลอง
   รัน: node tools/test/nino-proxy-gemini.test.js */
const http = require('http');
const path = require('path');
const { createServer } = require(path.resolve(__dirname, '../claude-proxy/server.js'));

let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL: ' + name); } }
function listen(srv) { return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port))); }

(async () => {
    const seen = [];
    const upstream = http.createServer((req, res) => {
        seen.push({ url: req.url, headers: req.headers });
        if (req.url.indexOf('alt=sse') >= 0) {
            res.writeHead(200, { 'content-type': 'text/event-stream' });
            res.write('data: {"a":1}\n\n');
            setTimeout(() => { res.write('data: {"a":2}\n\n'); res.end(); }, 20);
            return;
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"models":[]}');
    });
    const upPort = await listen(upstream);
    const proxy = createServer({
        apiKey: 'ANTH', geminiKey: 'GEMINI-REAL', token: 'PROXY-TOKEN',
        upstream: 'http://127.0.0.1:' + upPort + '/anthropic', geminiUpstream: 'http://127.0.0.1:' + upPort
    });
    const port = await listen(proxy);
    const base = 'http://127.0.0.1:' + port;
    try {
        const noTok = await fetch(base + '/v1beta/models');
        ok(noTok.status === 401, 'gemini route refuses a missing token (got ' + noTok.status + ')');

        const wrong = await fetch(base + '/v1beta/models?key=nope');
        ok(wrong.status === 401, 'gemini route refuses a wrong token (got ' + wrong.status + ')');

        const before = seen.length;
        const list = await fetch(base + '/v1beta/models?key=PROXY-TOKEN');
        ok(list.status === 200 && (await list.text()).indexOf('models') >= 0, 'token in ?key= reaches the list endpoint');
        const up = seen[before];
        ok(up && up.url.indexOf('key=') < 0, 'the key is not put in the URL (' + (up && up.url) + ')');
        ok(up && up.url.indexOf('PROXY-TOKEN') < 0, 'the app token is not forwarded to Google');
        ok(up && up.headers['x-goog-api-key'] === 'GEMINI-REAL', 'upstream also gets the key in the header');

        const hdr = await fetch(base + '/v1beta/models', { headers: { 'x-goog-api-key': 'PROXY-TOKEN' } });
        ok(hdr.status === 200, 'token in x-goog-api-key header is accepted');

        const del = await fetch(base + '/v1beta/models/x:generateContent?key=PROXY-TOKEN', { method: 'DELETE' });
        ok(del.status === 405, 'methods other than GET and POST are refused (got ' + del.status + ')');

        const other = await fetch(base + '/v1/modelsX?key=PROXY-TOKEN');
        ok(other.status === 404, 'paths outside the models prefix are not found (got ' + other.status + ')');

        const sseRes = await fetch(base + '/v1beta/models/m:streamGenerateContent?alt=sse&key=PROXY-TOKEN', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"contents":[]}' });
        const sseText = await sseRes.text();
        ok(sseRes.status === 200 && sseText.indexOf('"a":1') >= 0 && sseText.indexOf('"a":2') >= 0, 'SSE stream is passed through in full');
        ok(seen[seen.length - 1].url.indexOf('alt=sse') >= 0, 'query parameters other than key are forwarded');

        const noGemini = createServer({ apiKey: 'ANTH', geminiKey: '', token: 'PROXY-TOKEN', upstream: 'http://127.0.0.1:' + upPort + '/anthropic', geminiUpstream: 'http://127.0.0.1:' + upPort });
        const np = await listen(noGemini);
        const r503 = await fetch('http://127.0.0.1:' + np + '/v1beta/models?key=PROXY-TOKEN');
        ok(r503.status === 503, 'without GEMINI_API_KEY the route answers 503 (got ' + r503.status + ')');
        noGemini.close();
    }
    catch (e) {
        fail++; console.log('  FAIL: ' + (e && e.message || e));
    }
    finally {
        proxy.close();
        upstream.close();
    }
    console.log('nino-proxy-gemini: ' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
})();
