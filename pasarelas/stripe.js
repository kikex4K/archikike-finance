// Webhook de Stripe → Archikike Finance, sin SDK (solo Node).
// Variables: STRIPE_WEBHOOK_SECRET (whsec_…), FINANZAS_URL, FINANZAS_KEY.
// En Stripe → Developers → Webhooks, suscribe: payment_intent.succeeded y charge.refunded.
import crypto from 'node:crypto';
import { registrar, anular } from './reportar.js';

const TOLERANCIA_SEG = 300;
// Monedas sin decimales en Stripe (el monto ya viene en unidades): https://docs.stripe.com/currencies
const SIN_DECIMALES = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);
const aUnidades = (monto, moneda) => (SIN_DECIMALES.has(moneda) ? monto : monto / 100);

function firmaValida(rawBody, cabecera, secreto) {
  const partes = Object.groupBy(String(cabecera || '').split(','), (p) => p.split('=')[0]);
  const t = partes.t?.[0]?.split('=')[1];
  const firmas = (partes.v1 || []).map((p) => p.split('=')[1]);
  if (!t || !firmas.length || !secreto) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCIA_SEG) return false;   // evita reenvíos viejos
  const esperada = crypto.createHmac('sha256', secreto).update(`${t}.${rawBody}`).digest('hex');
  return firmas.some((f) => f.length === esperada.length && crypto.timingSafeEqual(Buffer.from(f), Buffer.from(esperada)));
}

/** rawBody: el cuerpo EXACTO como llegó (string), sin parsear. */
export async function manejarStripe({ rawBody, headers }) {
  if (!firmaValida(rawBody, headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET))
    return { status: 401, body: 'Firma inválida' };
  const ev = JSON.parse(rawBody);
  if (!ev.livemode) return { status: 200, body: 'ignorado (modo prueba)' };

  const o = ev.data.object;
  if (ev.type === 'payment_intent.succeeded') {
    const moneda = String(o.currency).toUpperCase();
    await registrar({
      tipo: 'ingreso',
      monto: aUnidades(o.amount_received, moneda),
      moneda,
      id_externo: 'stripe_' + o.id,
      descripcion: 'Stripe · ' + (o.description || o.id),
      fecha: new Date(o.created * 1000).toISOString().slice(0, 10),
    });
  } else if (ev.type === 'charge.refunded' && o.refunded && o.payment_intent) {
    await anular('stripe_' + o.payment_intent);                           // reembolso total
  }
  return { status: 200, body: 'ok' };
}
