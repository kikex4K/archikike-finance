import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.js';
import { createApi } from '../lib/api.js';
import { createFx } from '../lib/fx.js';

function setup() {
  const db = openDb(':memory:');
  const events = [];
  const fx = createFx(db);
  fx.update = async () => ({ ok: true, errores: [], actualizadas: 0 }); // sin red en las pruebas
  const api = createApi(db, { broadcast: (e) => events.push(e), fx });
  const user = { id: 1 };
  db.prepare("INSERT INTO users(id, username, display_name, pass_hash) VALUES (1,'t','T','x')").run();
  const call = (method, path, body = {}, extra = {}) => {
    const r = api.match(method, path);
    assert.ok(r, `ruta ${method} ${path}`);
    return r.handler({ params: r.params, query: extra.query || {}, body, user, ...extra });
  };
  return { db, api, call, events, fx };
}

test('saldos: ingreso, gasto y transferencia', () => {
  const { call } = setup();
  call('PUT', '/api/cuentas/1', { initial_balance: 1000 });
  call('POST', '/api/movimientos', { kind: 'ingreso', amount: 500, account_id: 1 });
  call('POST', '/api/movimientos', { kind: 'gasto', amount: 200, account_id: 1 });
  call('POST', '/api/movimientos', { kind: 'transferencia', amount: 100, account_id: 1, to_account_id: 2 });
  const accs = call('GET', '/api/cuentas');
  assert.equal(accs.find((a) => a.id === 1).balance, 1200);
  assert.equal(accs.find((a) => a.id === 2).balance, 100);
  const r = call('GET', '/api/resumen');
  assert.equal(r.ingresos, 500);
  assert.equal(r.gastos, 200);
  assert.equal(r.patrimonio, 1300);
});

test('deudas e inversiones afectan el patrimonio', () => {
  const { call } = setup();
  const d = call('POST', '/api/deudas', { name: 'Visa', original_amount: 1000, currency: 'USD' });
  call('POST', '/api/movimientos', { kind: 'pago_deuda', amount: 300, account_id: 1, debt_id: d.id });
  const i = call('POST', '/api/inversiones', { name: 'ETF', currency: 'USD', current_value: 600 });
  call('POST', '/api/movimientos', { kind: 'aporte', amount: 500, account_id: 1, investment_id: i.id });
  assert.equal(call('GET', '/api/deudas')[0].balance, 700);
  const inv = call('GET', '/api/inversiones')[0];
  assert.equal(inv.invested, 500);
  assert.equal(inv.gain, 100);
  // cuentas: -300 -500 = -800; inversiones 600; deudas 700
  assert.equal(call('GET', '/api/resumen').patrimonio, -800 + 600 - 700);
});

test('ingesta de proyecto: idempotente y avisa en tiempo real', () => {
  const { call, events, api } = setup();
  const { clave } = call('POST', '/api/proyectos', { name: 'Tienda' });
  const project = api.authKey(clave);
  assert.ok(project);
  assert.equal(api.authKey('fz_falsa'), null);
  const a = call('POST', '/api/v1/movimientos', { monto: 99.9, id_externo: 'x1' }, { project });
  const b = call('POST', '/api/v1/movimientos', { monto: 99.9, id_externo: 'x1' }, { project });
  assert.equal(a.duplicado, false);
  assert.equal(b.duplicado, true);
  assert.equal(b.id, a.id);
  assert.ok(events.some((e) => e.origen === 'proyecto' && e.monto === 99.9));
  assert.equal(call('GET', '/api/resumen').ingresos, 99.9);
  call('DELETE', '/api/v1/movimientos/x1', {}, { project });
  assert.equal(call('GET', '/api/resumen').ingresos, 0);
});

test('multimoneda: cada movimiento usa la tasa de su fecha; los saldos, la de hoy', () => {
  const { call, fx } = setup();
  fx.setManual('COP', 4000, '2026-01-01');
  fx.setManual('COP', 3500, '2026-06-01');
  const { id } = call('POST', '/api/cuentas', { name: 'Pesos', currency: 'COP' });
  call('POST', '/api/movimientos', { kind: 'ingreso', amount: 400000, account_id: id, date: '2026-03-10' }); // 100 USD en marzo
  call('POST', '/api/movimientos', { kind: 'ingreso', amount: 350000, account_id: id, date: '2026-07-10' }); // 100 USD en julio
  assert.equal(call('GET', '/api/resumen', {}, { query: { mes: '2026-03' } }).ingresos, 100);
  assert.equal(call('GET', '/api/resumen', {}, { query: { mes: '2026-07' } }).ingresos, 100);
  assert.equal(call('GET', '/api/resumen', {}, { query: { mes: '2026-07', moneda: 'COP' } }).ingresos, 350000);
  // saldo: 750.000 COP a la tasa de hoy (3500) ≈ 214,29 USD
  assert.equal(call('GET', '/api/cuentas').find((a) => a.id === id).balance_base, 214.29);
  // un gasto en USD desde la cuenta en pesos descuenta pesos a la tasa de su fecha
  call('POST', '/api/movimientos', { kind: 'gasto', amount: 10, currency: 'USD', account_id: id, date: '2026-07-11' });
  assert.equal(call('GET', '/api/cuentas').find((a) => a.id === id).balance, 750000 - 35000);
});

test('validaciones', () => {
  const { call } = setup();
  assert.throws(() => call('POST', '/api/movimientos', { kind: 'gasto', amount: -5, account_id: 1 }), /mayor que 0/);
  assert.throws(() => call('POST', '/api/movimientos', { kind: 'transferencia', amount: 5, account_id: 1, to_account_id: 1 }), /distinta/);
  assert.throws(() => call('POST', '/api/movimientos', { kind: 'pago_deuda', amount: 5, account_id: 1 }), /deuda/);
});
