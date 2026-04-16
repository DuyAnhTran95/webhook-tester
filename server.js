'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const LOG_FILE = path.join(__dirname, 'requests.log');

const requests = [];

function formatDate(d) {
  return d.toISOString();
}

function collectBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(''));
  });
}

function logRequest(entry) {
  const line = JSON.stringify(entry) + '\n';
  fs.appendFile(LOG_FILE, line, () => {});
}

function renderResults(res) {
  const rows = requests
    .slice()
    .reverse()
    .map((r) => {
      const headersHtml = Object.entries(r.headers)
        .map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`)
        .join('');

      let bodyHtml = '';
      if (r.body) {
        try {
          const pretty = JSON.stringify(JSON.parse(r.body), null, 2);
          bodyHtml = `<pre>${esc(pretty)}</pre>`;
        } catch {
          bodyHtml = `<pre>${esc(r.body)}</pre>`;
        }
      } else {
        bodyHtml = '<em>(empty)</em>';
      }

      return `
        <div class="request">
          <div class="req-header">
            <span class="method ${r.method}">${esc(r.method)}</span>
            <span class="url">${esc(r.url)}</span>
            <span class="time">${esc(r.time)}</span>
          </div>
          <div class="section-title">Headers</div>
          <table class="headers"><tbody>${headersHtml}</tbody></table>
          <div class="section-title">Body</div>
          ${bodyHtml}
        </div>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="refresh" content="5">
  <title>Webhook Tester — Results</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: monospace; font-size: 13px; background: #0d1117; color: #c9d1d9; }
    header { background: #161b22; padding: 16px 24px; border-bottom: 1px solid #30363d; }
    header h1 { font-size: 18px; color: #58a6ff; }
    header p { color: #8b949e; margin-top: 4px; }
    main { max-width: 1100px; margin: 24px auto; padding: 0 16px; }
    .request { background: #161b22; border: 1px solid #30363d; border-radius: 6px; margin-bottom: 16px; overflow: hidden; }
    .req-header { display: flex; align-items: center; gap: 12px; padding: 10px 16px; background: #1c2128; border-bottom: 1px solid #30363d; }
    .method { font-weight: bold; padding: 2px 8px; border-radius: 4px; font-size: 12px; }
    .GET    { background: #1f6feb; color: #fff; }
    .POST   { background: #238636; color: #fff; }
    .PUT    { background: #9a6700; color: #fff; }
    .DELETE { background: #b91c1c; color: #fff; }
    .PATCH  { background: #6e40c9; color: #fff; }
    .url  { flex: 1; color: #e6edf3; }
    .time { color: #8b949e; font-size: 11px; }
    .section-title { padding: 6px 16px; font-size: 11px; font-weight: bold; color: #8b949e; text-transform: uppercase; background: #0d1117; border-bottom: 1px solid #30363d; }
    table.headers { width: 100%; border-collapse: collapse; }
    table.headers td { padding: 4px 16px; border-bottom: 1px solid #21262d; vertical-align: top; word-break: break-all; }
    table.headers td:first-child { color: #79c0ff; width: 220px; }
    pre { padding: 12px 16px; white-space: pre-wrap; word-break: break-all; color: #a5d6ff; }
    .empty { text-align: center; padding: 60px 16px; color: #8b949e; }
  </style>
</head>
<body>
  <header>
    <h1>Webhook Tester</h1>
    <p>Listening on port ${PORT} &mdash; ${requests.length} request(s) captured &mdash; auto-refreshes every 5 s</p>
  </header>
  <main>
    ${rows || '<div class="empty">No requests captured yet. Send any HTTP request to this server.</div>'}
  </main>
</body>
</html>`;

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/results' && req.method === 'GET') {
    return renderResults(res);
  }

  if (req.url === '/results/clear' && req.method === 'POST') {
    requests.length = 0;
    fs.writeFile(LOG_FILE, '', () => {});
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ cleared: true }));
  }

  const body = await collectBody(req);

  const entry = {
    time: formatDate(new Date()),
    method: req.method,
    url: req.url,
    headers: req.headers,
    body: body || null,
  };

  requests.push(entry);
  logRequest(entry);

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true, message: 'Request captured.' }));
});

server.listen(PORT, () => {
  console.log(`Webhook tester running on http://localhost:${PORT}`);
  console.log(`View captured requests at http://localhost:${PORT}/results`);
  console.log(`Log file: ${LOG_FILE}`);
});
