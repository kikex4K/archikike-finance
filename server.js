import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, backup } from './lib/db.js';
import { createApi, HttpError } from './lib/api.js';
import { createFx } from './lib/fx.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4300);
const HOST = process.env.HOST || '0.0.0.0';
const DB_FILE = process.env.DB_FILE || path.join(ROOT, 'data', 'finanzas.db');
const PUBLIC = path.join(ROOT, 'public');
const COOKIE = 'fz_sesion';

const db = openDb(DB_FILE);
if (DB_FILE !== ':memory:') {
  const doBackup = () => { try { backup(db, path.join(path.dirname(DB_FILE), 'backups')); } catch (e) { console.error('Backup falló:', e.message); } };
  doBackup();
  setInterval(doBackup, 6 * 3600_000).unref();
}

/* ---------- tiempo real (Server-Sent Events) ---------- */
const clients = new Set();
function broadcast(event) {
  const data = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients) res.write(data);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 25_000).unref();

const fx = createFx(db);
const api = createApi(db, { broadcast, fx });

/* ---------- tipos de cambio: al arrancar y cada 3 horas (la TRM cambia una vez al día) ---------- */
async function refreshRates() {
  const r = await fx.update();
  if (r.actualizadas) broadcast({ tipo: 'cambio', que: 'monedas' });
  if (!r.ok) console.error('Tasas de cambio:', r.errores.join(' · '));
}
if (!process.env.FZ_SIN_TASAS) {
  await Promise.race([refreshRates(), new Promise((r) => setTimeout(r, 15_000))]); // primera carga antes de atender
  setInterval(refreshRates, 3 * 3600_000).unref();
}

/* ---------- utilidades HTTP ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.woff2': 'font/woff2',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

const parseCookies = (h = '') => Object.fromEntries(h.split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const isHttps = (req) => req.headers['x-forwarded-proto'] === 'https' || String(req.headers['cf-visitor'] || '').includes('https');
const clientIp = (req) => req.headers['cf-connecting-ip'] || req.socket.remoteAddress || '?';

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
}

function readBody(req, limit = 100_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'Cuerpo demasiado grande')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'JSON inválido')); }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let file = path.normalize(path.join(PUBLIC, decodeURIComponent(pathname)));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Prohibido');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
  const ext = path.extname(file);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ['.png', '.svg', '.jpg'].includes(ext) ? 'public, max-age=86400' : 'no-cache',
  });
  fs.createReadStream(file).pipe(res);
}

/* ---------- servidor ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const { pathname } = url;
  const isV1 = pathname.startsWith('/api/v1/');

  // CORS sólo para la API de proyectos (usa clave, no cookies)
  if (isV1) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return send(res, 204, '');
  }
  if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);

  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE];

    // Tiempo real
    if (pathname === '/api/stream' && req.method === 'GET') {
      if (!api.authSession(token)) throw new HttpError(401, 'Inicia sesión');
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 3000\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    const route = api.match(req.method, pathname);
    if (!route) throw new HttpError(404, 'Ruta no encontrada');

    const ctx = { params: route.params, query: Object.fromEntries(url.searchParams), ip: clientIp(req), token, body: {} };
    if (route.auth === 'session') {
      ctx.user = api.authSession(token);
      if (!ctx.user) throw new HttpError(401, 'Inicia sesión');
    }
    if (route.auth === 'key') {
      const key = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers['x-api-key'];
      ctx.project = api.authKey(key);
      if (!ctx.project) throw new HttpError(401, 'Clave de API inválida o proyecto desactivado');
    }
    // Protección CSRF: las peticiones de la app deben llevar esta cabecera (un formulario externo no puede ponerla)
    if (route.auth !== 'key' && req.method !== 'GET' && req.headers['x-fz'] !== '1') throw new HttpError(403, 'Petición rechazada');

    if (['POST', 'PUT', 'DELETE'].includes(req.method)) ctx.body = await readBody(req);
    ctx.setCookie = (value, maxAge) => res.setHeader('Set-Cookie',
      `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`);

    const out = await route.handler(ctx);
    if (out && out.__raw !== undefined) {
      return send(res, 200, out.__raw, { 'Content-Type': out.type, 'Content-Disposition': `attachment; filename="${out.filename}"` });
    }
    send(res, req.method === 'POST' && isV1 && out && out.duplicado === false ? 201 : 200, out ?? { ok: true });
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    console.error(e);
    send(res, 500, { error: 'Error interno del servidor' });
  }
});

server.listen(PORT, HOST, () => {
  const users = db.prepare('SELECT COUNT(*) n FROM users').get().n;
  console.log(`\n  Finanzas en casa → http://localhost:${PORT}`);
  if (!users) console.log('  ⚠  Aún no hay usuarios. Crea uno con:  npm run usuario -- crear <usuario> "<Nombre>"\n');
});

const shutdown = () => { server.close(); for (const c of clients) c.end(); db.close(); process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
