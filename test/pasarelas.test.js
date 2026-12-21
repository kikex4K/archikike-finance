// Pruebas de los ejemplos de pasarelas/ con firmas reales y fetch simulado (no llama a nadie).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.COLA_FINANZAS = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cola-')), 'cola.json');
process.env.FINANZAS_KEY = 'fz_prueba';
process.env.FINANZAS_URL = 'http://dashboard.local';
process.env.WOMPI_EVENTS_SECRET = 'secreto_wompi';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_prueba';
process.env.MP_WEBHOOK_SECRET = 'secreto_mp';
process.env.MP_ACCESS_TOKEN = 'APP_USR-prueba';

let llamadas = [], pagoMP = {};
globalThis.fetch = async (url, op = {}) => {
  llamadas.push({ url: String(url), metodo: op.method || 'GET', cuerpo: op.body ? JSON.parse(op.body) : null });
  if (String(url).startsWith('https://api.mercadopago.com')) return new Response(JSON.stringify(pagoMP), { status: 200 });
  return new Response('{"id":1}', { status: 201 });
};
const { manejarWompi } = await import('../pasarelas/wompi.js');
const { manejarStripe } = await import('../pasarelas/stripe.js');
const { manejarMercadoPago } = await import('../pasarelas/mercadopago.js');

beforeEach(() => { llamadas = []; fs.rmSync(process.env.COLA_FINANZAS, { force: true }); });
const alDashboard = () => llamadas.filter((l) => l.url.startsWith('http://dashboard.local'));

function eventoWompi(status, secreto = 'secreto_wompi') {
  const data = { transaction: { id: '123-abc', status, amount_in_cents: 4990000, currency: 'COP', reference: 'ORD-1', finalized_at: '2026-12-20T15:00:00Z' } };
  const props = ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'];
  const timestamp = 1766242800;
  const checksum = crypto.createHash('sha256').update('123-abc' + status + '4990000' + timestamp + secreto).digest('hex');
  return JSON.stringify({ event: 'transaction.updated', environment: 'prod', data, signature: { properties: props, checksum }, timestamp });
}

test('Wompi: pago aprobado se registra en unidades, una sola vez', async () => {
  const body = eventoWompi('APPROVED');
  assert.equal((await manejarWompi({ rawBody: body })).status, 200);
  assert.equal((await manejarWompi({ rawBody: body })).status, 200);   // reenvío de la pasarela
  const posts = alDashboard();
  assert.equal(posts.length, 1);
  assert.deepEqual([posts[0].cuerpo.monto, posts[0].cuerpo.moneda, posts[0].cuerpo.id_externo], [49900, 'COP', 'wompi_123-abc']);
});

test('Wompi: firma falsa se rechaza sin registrar', async () => {
  assert.equal((await manejarWompi({ rawBody: eventoWompi('APPROVED', 'otro') })).status, 401);
  assert.equal(alDashboard().length, 0);
});

test('Wompi: anulado borra el movimiento', async () => {
  await manejarWompi({ rawBody: eventoWompi('VOIDED') });
  assert.equal(alDashboard()[0].metodo, 'DELETE');
});

function firmaStripe(body, secreto = 'whsec_prueba', t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${crypto.createHmac('sha256', secreto).update(`${t}.${body}`).digest('hex')}`;
}

test('Stripe: payment_intent.succeeded se registra', async () => {
  const body = JSON.stringify({ type: 'payment_intent.succeeded', livemode: true, data: { object: { id: 'pi_1', amount_received: 2500, currency: 'usd', created: 1766242800 } } });
  assert.equal((await manejarStripe({ rawBody: body, headers: { 'stripe-signature': firmaStripe(body) } })).status, 200);
  assert.deepEqual([alDashboard()[0].cuerpo.monto, alDashboard()[0].cuerpo.moneda], [25, 'USD']);
});

test('Stripe: firma vieja o falsa se rechaza', async () => {
  const body = JSON.stringify({ type: 'payment_intent.succeeded', livemode: true, data: { object: {} } });
  assert.equal((await manejarStripe({ rawBody: body, headers: { 'stripe-signature': firmaStripe(body, 'whsec_otro') } })).status, 401);
  assert.equal((await manejarStripe({ rawBody: body, headers: { 'stripe-signature': firmaStripe(body, undefined, 1000) } })).status, 401);
  assert.equal(alDashboard().length, 0);
});

function firmaMP(dataId, requestId, ts = '1766242800') {
  const v1 = crypto.createHmac('sha256', 'secreto_mp').update(`id:${dataId};request-id:${requestId};ts:${ts};`).digest('hex');
  return { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId };
}

test('Mercado Pago: consulta el pago y registra si está aprobado', async () => {
  pagoMP = { id: 987, status: 'approved', live_mode: true, transaction_amount: 120000, currency_id: 'COP', date_approved: '2026-12-20T10:00:00.000-05:00' };
  const r = await manejarMercadoPago({ rawBody: JSON.stringify({ type: 'payment', data: { id: '987' } }), headers: firmaMP('987', 'req-1'), query: { 'data.id': '987', type: 'payment' } });
  assert.equal(r.status, 200);
  assert.deepEqual([alDashboard()[0].cuerpo.monto, alDashboard()[0].cuerpo.id_externo], [120000, 'mp_987']);
});

test('Mercado Pago: firma falsa no consulta ni registra', async () => {
  const h = firmaMP('987', 'req-1'); h['x-request-id'] = 'otro';
  assert.equal((await manejarMercadoPago({ rawBody: '{}', headers: h, query: { 'data.id': '987' } })).status, 401);
  assert.equal(llamadas.length, 0);
});
