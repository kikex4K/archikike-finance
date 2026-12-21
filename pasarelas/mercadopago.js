// Webhook de Mercado Pago → Archikike Finance, sin SDK (solo Node).
// Variables: MP_WEBHOOK_SECRET (clave secreta del webhook), MP_ACCESS_TOKEN (para consultar el pago),
// FINANZAS_URL, FINANZAS_KEY. En Tus integraciones → Webhooks, suscribe el evento "Pagos".
import crypto from 'node:crypto';
import { registrar, anular } from './reportar.js';

function firmaValida({ headers, query }) {
  const partes = Object.fromEntries(String(headers['x-signature'] || '').split(',').map((p) => p.trim().split('=')));
  const dataId = String(query['data.id'] || '');
  if (!partes.ts || !partes.v1 || !process.env.MP_WEBHOOK_SECRET) return false;
  // Plantilla oficial: id:[data.id];request-id:[x-request-id];ts:[ts];  (id en minúsculas si es alfanumérico)
  const plantilla = `id:${dataId.toLowerCase()};request-id:${headers['x-request-id'] || ''};ts:${partes.ts};`;
  const esperada = crypto.createHmac('sha256', process.env.MP_WEBHOOK_SECRET).update(plantilla).digest('hex');
  return partes.v1.length === esperada.length && crypto.timingSafeEqual(Buffer.from(partes.v1), Buffer.from(esperada));
}

/** query: parámetros de la URL de la notificación (incluye "data.id" y "type"). */
export async function manejarMercadoPago({ rawBody, headers, query }) {
  if (!firmaValida({ headers, query })) return { status: 401, body: 'Firma inválida' };
  let ev = {};
  try { ev = JSON.parse(rawBody || '{}'); } catch {}
  const tipo = ev.type || query.type;
  const id = ev.data?.id || query['data.id'];
  if (tipo !== 'payment' || !id) return { status: 200, body: 'ignorado' };

  // La notificación solo trae el id: el estado real se consulta a la API de Mercado Pago.
  const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` }, signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) return { status: 500, body: 'No pude consultar el pago' };   // Mercado Pago reintentará
  const p = await r.json();
  if (p.live_mode === false) return { status: 200, body: 'ignorado (prueba)' };

  if (p.status === 'approved') {
    await registrar({
      tipo: 'ingreso',
      monto: p.transaction_amount,
      moneda: p.currency_id,
      id_externo: 'mp_' + p.id,
      descripcion: 'Mercado Pago · ' + (p.description || p.external_reference || p.id),
      fecha: String(p.date_approved || p.date_created || '').slice(0, 10) || undefined,
    });
  } else if (['refunded', 'cancelled', 'charged_back'].includes(p.status)) {
    await anular('mp_' + p.id);
  }
  return { status: 200, body: 'ok' };
}
