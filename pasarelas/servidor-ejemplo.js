// Servidor mínimo que recibe los webhooks de las 3 pasarelas y los reporta al dashboard.
//   node pasarelas/servidor-ejemplo.js     → escucha en el puerto 8080 (PORT para cambiarlo)
// Rutas: POST /webhooks/wompi · /webhooks/stripe · /webhooks/mercadopago
// En tu proyecto real copia solo la función de tu pasarela y conéctala a tu propio backend.
import http from 'node:http';
import { manejarWompi } from './wompi.js';
import { manejarStripe } from './stripe.js';
import { manejarMercadoPago } from './mercadopago.js';
import { reintentarPendientes } from './reportar.js';

const RUTAS = { '/webhooks/wompi': manejarWompi, '/webhooks/stripe': manejarStripe, '/webhooks/mercadopago': manejarMercadoPago };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const manejar = RUTAS[url.pathname];
  if (req.method !== 'POST' || !manejar) { res.writeHead(404).end(); return; }
  let rawBody = '';
  for await (const parte of req) { rawBody += parte; if (rawBody.length > 1e6) { res.writeHead(413).end(); return; } }
  try {
    const r = await manejar({ rawBody, headers: req.headers, query: Object.fromEntries(url.searchParams) });
    res.writeHead(r.status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(r.body);
  } catch (e) {
    console.error(url.pathname, e.message);                              // nunca registres claves ni cuerpos completos
    res.writeHead(500).end('error');
  }
}).listen(Number(process.env.PORT || 8080), () => console.log('Webhooks listos en el puerto', process.env.PORT || 8080));

setInterval(() => reintentarPendientes().catch(() => {}), 5 * 60 * 1000); // reintentos cada 5 min
