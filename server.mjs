import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiResponse, statusResponse } from './lib/groq-handler.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
try {
  const env = await readFile(resolve(root, '.env'), 'utf8');
  for (const line of env.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
} catch {}

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

function send(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
}

async function sendWebResponse(res, response) {
  const body = Buffer.from(await response.arrayBuffer());
  res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
  res.end(body);
}

async function apiRequest(req, res, url) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > 100_000) return send(res, 413, { error: 'That request is too large.' });
  }
  const request = new Request(url, {
    method: 'POST',
    headers: { 'content-type': req.headers['content-type'] || 'application/json' },
    body
  });
  return sendWebResponse(res, await aiResponse(request));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/status') {
    if (req.method !== 'GET') return send(res, 405, { error: 'Use GET.' });
    return sendWebResponse(res, statusResponse());
  }
  if (url.pathname === '/api/ai') return apiRequest(req, res, url);

  let path;
  try { path = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname); }
  catch { return send(res, 400, 'Invalid path', 'text/plain'); }
  const file = resolve(root, `.${path}`);
  if (file !== root && !file.startsWith(root + sep)) return send(res, 403, 'Forbidden', 'text/plain');
  try { send(res, 200, await readFile(file), types[extname(file)] || 'application/octet-stream'); }
  catch { send(res, 404, 'Not found', 'text/plain'); }
}).listen(port, host, () => console.log(`Kathaquill running at http://${host}:${port}`));
