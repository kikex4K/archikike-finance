import { tx } from './db.js';
import {
  verifyPassword, hashPassword, createSession, destroySession, userFromSession,
  loginBlocked, recordFailedLogin, newApiKey, projectFromKey,
} from './auth.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (msg) => { throw new HttpError(400, msg); };

/* ---------- utilidades ---------- */
export const today = () => new Date().toLocaleDateString('sv');            // YYYY-MM-DD en hora local
const KINDS = ['ingreso', 'gasto', 'transferencia', 'aporte', 'pago_deuda', 'retiro'];
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const isMonth = (s) => typeof s === 'string' && /^\d{4}-\d{2}$/.test(s);
const str = (v, max = 200) => (v == null ? '' : String(v).trim().slice(0, max));
const cur = (v) => { const c = str(v, 3).toUpperCase(); if (!/^[A-Z]{3}$/.test(c)) bad('Moneda inválida (usa código ISO, ej. USD)'); return c; };
function num(v, name, { min = -Infinity, positive = false } = {}) {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
  if (!Number.isFinite(n)) bad(`${name}: número inválido`);
  if (positive && !(n > 0)) bad(`${name} debe ser mayor que 0`);
  if (n < min) bad(`${name} fuera de rango`);
  return Math.round(n * 100) / 100;
}
const optId = (v) => (v === '' || v == null ? null : Number.parseInt(v, 10) || null);
const monthBounds = (m) => {
  const [y, mo] = m.split('-').map(Number);
  const end = new Date(y, mo, 0).getDate();
  return [`${m}-01`, `${m}-${String(end).padStart(2, '0')}`];
};
const shiftMonth = (m, d) => {
  const [y, mo] = m.split('-').map(Number);
  const dt = new Date(y, mo - 1 + d, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
};

/* Conversión: fx(desde, hacia, fecha) es una función SQL registrada por lib/fx.js.
   Los flujos (ingresos, gastos…) se convierten con la tasa del día del movimiento;
   los saldos y el patrimonio, con la tasa más reciente. */
const lit = (code) => `'${code}'`; // solo códigos ya validados /^[A-Z]{3}$/

export function createApi(db, { broadcast, fx }) {
  const baseCurrency = () => db.prepare("SELECT value FROM settings WHERE key='base_currency'").get().value;
  // Solo se aceptan monedas habilitadas (con tasa); se agregan en Ajustes → Monedas.
  const ensureCurrency = (code) => {
    if (!db.prepare('SELECT 1 FROM currencies WHERE code = ?').get(code)) bad(`La moneda ${code} no está habilitada. Agrégala en Ajustes → Monedas.`);
  };
  /** Moneda en la que se quieren ver los totales (?moneda=COP); por defecto la base. */
  const target = (v) => {
    const c = String(v || '').toUpperCase();
    return /^[A-Z]{3}$/.test(c) && db.prepare('SELECT 1 FROM currencies WHERE code = ?').get(c) ? c : baseCurrency();
  };
  const r2 = (n) => Math.round(n * 100) / 100;
  /** Tasa más reciente de cada moneda distinta de USD, expresada como 1 USD = per_usd. */
  const fxSummary = () => db.prepare("SELECT code, auto FROM currencies WHERE code <> 'USD' ORDER BY code").all()
    .map((c) => ({ ...c, ...(fx.latest(c.code) || {}) }));

  /* ---------- saldos ---------- */
  const ACCOUNT_BALANCE = `
    a.initial_balance
    + COALESCE((SELECT SUM(CASE
         WHEN t.kind IN ('ingreso','retiro') THEN t.amount
         ELSE -t.amount END * fx(t.currency, a.currency, t.date))
       FROM transactions t WHERE t.account_id = a.id), 0)
    + COALESCE((SELECT SUM(COALESCE(t.to_amount, t.amount * fx(t.currency, a.currency, t.date)))
       FROM transactions t WHERE t.to_account_id = a.id AND t.kind = 'transferencia'), 0)`;

  const accounts = (all = false, T = baseCurrency()) => db.prepare(`
    SELECT a.*, ROUND(${ACCOUNT_BALANCE}, 2) AS balance,
           ROUND((${ACCOUNT_BALANCE}) * fx(a.currency, ${lit(T)}, NULL), 2) AS balance_base
    FROM accounts a ${all ? '' : 'WHERE a.archived = 0'} ORDER BY a.archived, a.id`).all();

  const debts = (T = baseCurrency()) => db.prepare(`
    SELECT d.*,
      ROUND(COALESCE((SELECT SUM(t.amount * fx(t.currency, d.currency, t.date)) FROM transactions t
                      WHERE t.debt_id = d.id AND t.kind = 'pago_deuda'), 0), 2) AS paid,
      (SELECT MAX(date) FROM transactions t WHERE t.debt_id = d.id) AS last_payment
    FROM debts d ORDER BY d.closed, d.id`).all().map((d) => {
      const balance = Math.max(0, Math.round((d.original_amount - d.paid) * 100) / 100);
      return { ...d, balance, balance_base: r2(balance * fx.rate(d.currency, T, null)) };
    });

  const investments = (T = baseCurrency()) => db.prepare(`
    SELECT i.*,
      ROUND(COALESCE((SELECT SUM(CASE WHEN t.kind='aporte' THEN t.amount ELSE -t.amount END * fx(t.currency, i.currency, t.date))
             FROM transactions t WHERE t.investment_id = i.id AND t.kind IN ('aporte','retiro')), 0), 2) AS invested,
      ROUND(i.current_value * fx(i.currency, ${lit(T)}, NULL), 2) AS value_base
    FROM investments i ORDER BY i.closed, i.id`).all()
    .map((i) => ({ ...i, gain: Math.round((i.current_value - i.invested) * 100) / 100 }));

  /* ---------- movimientos ---------- */
  function validateTx(b, existing = {}) {
    const t = { ...existing };
    if (b.kind !== undefined) { if (!KINDS.includes(b.kind)) bad('Tipo de movimiento inválido'); t.kind = b.kind; }
    if (b.amount !== undefined) t.amount = num(b.amount, 'Monto', { positive: true });
    if (b.date !== undefined) { if (!isDate(b.date)) bad('Fecha inválida'); t.date = b.date; }
    if (b.description !== undefined) t.description = str(b.description, 300);
    for (const k of ['account_id', 'to_account_id', 'category_id', 'debt_id', 'investment_id']) if (b[k] !== undefined) t[k] = optId(b[k]);
    if (b.to_amount !== undefined) t.to_amount = b.to_amount === '' || b.to_amount == null ? null : num(b.to_amount, 'Monto destino', { positive: true });

    if (!t.kind || !t.amount) bad('Faltan tipo y monto');
    t.date ||= today();
    const acc = t.account_id ? db.prepare('SELECT * FROM accounts WHERE id = ?').get(t.account_id) : null;
    if (t.account_id && !acc) bad('Cuenta no encontrada');
    if (!acc) bad('Elige una cuenta');
    t.currency = b.currency ? cur(b.currency) : (existing.currency && b.account_id === undefined ? existing.currency : acc.currency);
    ensureCurrency(t.currency);

    // limpia campos que no aplican a este tipo
    if (t.kind !== 'transferencia') { t.to_account_id = null; t.to_amount = null; }
    if (t.kind !== 'pago_deuda') t.debt_id = null;
    if (!['aporte', 'retiro'].includes(t.kind)) t.investment_id = null;
    if (!['ingreso', 'gasto'].includes(t.kind)) t.category_id = null;

    if (t.kind === 'transferencia') {
      if (!t.to_account_id) bad('Elige la cuenta destino');
      if (t.to_account_id === t.account_id) bad('La cuenta destino debe ser distinta');
      if (!db.prepare('SELECT 1 FROM accounts WHERE id = ?').get(t.to_account_id)) bad('Cuenta destino no encontrada');
    }
    if (t.kind === 'pago_deuda' && (!t.debt_id || !db.prepare('SELECT 1 FROM debts WHERE id = ?').get(t.debt_id))) bad('Elige la deuda');
    if (['aporte', 'retiro'].includes(t.kind) && (!t.investment_id || !db.prepare('SELECT 1 FROM investments WHERE id = ?').get(t.investment_id))) bad('Elige la inversión');
    if (t.category_id) {
      const c = db.prepare('SELECT kind FROM categories WHERE id = ?').get(t.category_id);
      if (!c) bad('Categoría no encontrada');
      if (c.kind !== t.kind) bad('La categoría no corresponde al tipo');
    }
    return t;
  }

  const TX_COLS = ['kind', 'amount', 'currency', 'date', 'description', 'account_id', 'to_account_id', 'to_amount',
    'category_id', 'debt_id', 'investment_id', 'project_id', 'external_id', 'created_by'];

  function insertTx(t) {
    const cols = TX_COLS.filter((c) => t[c] !== undefined);
    const r = db.prepare(`INSERT INTO transactions(${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
      .run(...cols.map((c) => t[c] ?? null));
    return Number(r.lastInsertRowid);
  }

  const txSelect = (T = baseCurrency()) => `
    SELECT t.*, ROUND(t.amount * fx(t.currency, ${lit(T)}, t.date), 2) AS amount_base,
      a.name AS account_name, a2.name AS to_account_name, c.name AS category_name, c.color AS category_color,
      d.name AS debt_name, i.name AS investment_name, p.name AS project_name, u.display_name AS created_by_name
    FROM transactions t
    LEFT JOIN accounts a ON a.id = t.account_id LEFT JOIN accounts a2 ON a2.id = t.to_account_id
    LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN debts d ON d.id = t.debt_id
    LEFT JOIN investments i ON i.id = t.investment_id LEFT JOIN projects p ON p.id = t.project_id
    LEFT JOIN users u ON u.id = t.created_by`;

  function listTx(q) {
    const where = [], args = [];
    if (isMonth(q.mes)) { const [a, b] = monthBounds(q.mes); where.push('t.date BETWEEN ? AND ?'); args.push(a, b); }
    if (isDate(q.desde)) { where.push('t.date >= ?'); args.push(q.desde); }
    if (isDate(q.hasta)) { where.push('t.date <= ?'); args.push(q.hasta); }
    if (KINDS.includes(q.tipo)) { where.push('t.kind = ?'); args.push(q.tipo); }
    if (q.cuenta) { where.push('(t.account_id = ? OR t.to_account_id = ?)'); args.push(+q.cuenta, +q.cuenta); }
    if (q.categoria) { where.push('t.category_id = ?'); args.push(+q.categoria); }
    if (q.proyecto) { where.push('t.project_id = ?'); args.push(+q.proyecto); }
    if (q.q) { where.push('(t.description LIKE ? OR c.name LIKE ? OR p.name LIKE ?)'); const s = `%${str(q.q, 80)}%`; args.push(s, s, s); }
    const limit = Math.min(Math.max(parseInt(q.limit, 10) || 500, 1), 5000);
    return db.prepare(`${txSelect(target(q.moneda))} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY t.date DESC, t.id DESC LIMIT ${limit}`).all(...args);
  }

  /* ---------- resumen ---------- */
  function summary(mes, moneda) {
    mes = isMonth(mes) ? mes : today().slice(0, 7);
    const T = target(moneda), base = baseCurrency();
    const TO = `fx(t.currency, ${lit(T)}, t.date)`;
    const budgetRate = fx.rate(base, T, null);
    const sumKind = (m, kind) => {
      const [a, b] = monthBounds(m);
      return db.prepare(`SELECT ROUND(COALESCE(SUM(t.amount * ${TO}),0),2) s FROM transactions t
                         WHERE t.kind = ? AND t.date BETWEEN ? AND ?`).get(kind, a, b).s;
    };
    const acc = accounts(false, T), dbt = debts(T).filter((d) => !d.closed), inv = investments(T).filter((i) => !i.closed);
    const cash = acc.reduce((s, a) => s + a.balance_base, 0);
    const invTotal = inv.reduce((s, i) => s + i.value_base, 0);
    const debtTotal = dbt.reduce((s, d) => s + d.balance_base, 0);
    const prev = shiftMonth(mes, -1);

    const months = Array.from({ length: 12 }, (_, i) => shiftMonth(mes, i - 11));
    const series = months.map((m) => ({ mes: m, ingresos: sumKind(m, 'ingreso'), gastos: sumKind(m, 'gasto') }));

    const [a, b] = monthBounds(mes);
    const byCategory = db.prepare(`
      SELECT c.id, c.name, c.color, ROUND(c.budget * ${budgetRate}, 2) AS budget,
        ROUND(COALESCE(SUM(t.amount * ${TO}),0),2) AS spent
      FROM categories c LEFT JOIN transactions t ON t.category_id = c.id AND t.kind = 'gasto' AND t.date BETWEEN ? AND ?
      WHERE c.kind = 'gasto' GROUP BY c.id HAVING spent > 0 OR c.budget > 0 ORDER BY spent DESC`).all(a, b);
    const uncategorized = db.prepare(`SELECT ROUND(COALESCE(SUM(t.amount * ${TO}),0),2) s FROM transactions t
      WHERE t.kind='gasto' AND t.category_id IS NULL AND t.date BETWEEN ? AND ?`).get(a, b).s;
    if (uncategorized > 0) byCategory.push({ id: null, name: 'Sin categoría', color: '#cbd5e1', budget: 0, spent: uncategorized });

    const byProject = db.prepare(`
      SELECT p.id, p.name, COUNT(t.id) AS count, ROUND(COALESCE(SUM(t.amount * ${TO}),0),2) AS total
      FROM projects p LEFT JOIN transactions t ON t.project_id = p.id AND t.kind = 'ingreso' AND t.date BETWEEN ? AND ?
      GROUP BY p.id ORDER BY total DESC`).all(a, b);

    const ingresos = sumKind(mes, 'ingreso'), gastos = sumKind(mes, 'gasto');
    return {
      mes, moneda: T, base,
      tasas: fxSummary(),
      patrimonio: round(cash + invTotal - debtTotal), efectivo: round(cash), inversiones: round(invTotal), deudas: round(debtTotal),
      ingresos, gastos, ahorro: round(ingresos - gastos), pagos_deuda: sumKind(mes, 'pago_deuda'), aportes: sumKind(mes, 'aporte'),
      prev: { ingresos: sumKind(prev, 'ingreso'), gastos: sumKind(prev, 'gasto') },
      presupuesto_total: round(byCategory.reduce((s, c) => s + c.budget, 0)),
      series, por_categoria: byCategory, por_proyecto: byProject,
      cuentas: acc, deudas_lista: dbt, inversiones_lista: inv,
      recientes: listTx({ limit: 8, moneda: T }),
    };
  }
  const round = (n) => Math.round(n * 100) / 100;

  /* ---------- ingesta desde proyectos ---------- */
  function ingest(project, b) {
    const kind = str(b.tipo ?? b.type ?? 'ingreso', 20).toLowerCase();
    const kindMap = { ingreso: 'ingreso', income: 'ingreso', payment: 'ingreso', pago: 'ingreso', gasto: 'gasto', expense: 'gasto', fee: 'gasto', comision: 'gasto' };
    if (!kindMap[kind]) bad('tipo debe ser "ingreso" o "gasto"');
    const amount = num(b.monto ?? b.amount, 'monto', { positive: true });
    const externalId = str(b.id_externo ?? b.external_id ?? b.id, 120) || null;
    const date = b.fecha ?? b.date ?? today();
    if (!isDate(date)) bad('fecha debe tener formato YYYY-MM-DD');

    if (externalId) {
      const dup = db.prepare('SELECT id FROM transactions WHERE project_id = ? AND external_id = ?').get(project.id, externalId);
      if (dup) return { id: dup.id, duplicado: true };
    }
    let accountId = project.account_id;
    const accName = str(b.cuenta ?? b.account, 80);
    if (accName) accountId = db.prepare('SELECT id FROM accounts WHERE name = ? COLLATE NOCASE').get(accName)?.id ?? accountId;
    accountId ||= db.prepare('SELECT id FROM accounts WHERE archived = 0 ORDER BY id LIMIT 1').get()?.id;
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId);
    if (!account) throw new HttpError(409, 'No hay cuentas configuradas');

    const catName = str(b.categoria ?? b.category, 80);
    let categoryId = catName ? db.prepare('SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND kind = ?').get(catName, kindMap[kind])?.id : null;
    if (!categoryId && project.category_id && db.prepare('SELECT kind FROM categories WHERE id = ?').get(project.category_id)?.kind === kindMap[kind]) categoryId = project.category_id;
    categoryId ||= db.prepare("SELECT id FROM categories WHERE kind = ? AND name IN ('Proyectos','Otros gastos') LIMIT 1").get(kindMap[kind])?.id ?? null;

    const currency = b.moneda ?? b.currency ? cur(b.moneda ?? b.currency) : account.currency;
    ensureCurrency(currency);
    const id = tx(db, () => {
      const id = insertTx({
        kind: kindMap[kind], amount, currency, date, description: str(b.descripcion ?? b.description, 300) || `Pago de ${project.name}`,
        account_id: account.id, category_id: categoryId, project_id: project.id, external_id: externalId,
      });
      db.prepare("UPDATE projects SET last_used_at = datetime('now') WHERE id = ?").run(project.id);
      return id;
    });
    broadcast({ tipo: 'movimiento', origen: 'proyecto', proyecto: project.name, kind: kindMap[kind], monto: amount, moneda: currency });
    return { id, duplicado: false };
  }

  /* ---------- router ---------- */
  const routes = [];
  const on = (method, pattern, handler, { auth = 'session' } = {}) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
    routes.push({ method, re, keys, handler, auth });
  };
  const changed = (what) => broadcast({ tipo: 'cambio', que: what });

  // Sesión
  on('POST', '/api/login', ({ body, ip, setCookie }) => {
    if (loginBlocked(db, ip)) throw new HttpError(429, 'Demasiados intentos. Espera 15 minutos.');
    const u = db.prepare('SELECT * FROM users WHERE username = ?').get(str(body.username, 60));
    if (!u || !verifyPassword(String(body.password || ''), u.pass_hash)) {
      recordFailedLogin(db, ip);
      throw new HttpError(401, 'Usuario o contraseña incorrectos');
    }
    const s = createSession(db, u.id);
    setCookie(s.token, s.maxAge);
    return { id: u.id, username: u.username, display_name: u.display_name };
  }, { auth: 'none' });
  on('POST', '/api/logout', ({ token, setCookie }) => { destroySession(db, token); setCookie('', 0); return { ok: true }; }, { auth: 'none' });
  on('GET', '/api/me', ({ user }) => user);
  on('POST', '/api/clave', ({ user, body }) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    if (!verifyPassword(String(body.actual || ''), u.pass_hash)) bad('La contraseña actual no es correcta');
    if (String(body.nueva || '').length < 10) bad('La nueva contraseña debe tener al menos 10 caracteres');
    db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(hashPassword(String(body.nueva)), user.id);
    return { ok: true };
  });

  // Datos generales
  on('GET', '/api/resumen', ({ query }) => summary(query.mes, query.moneda));
  on('GET', '/api/catalogos', () => ({
    moneda: baseCurrency(),
    cuentas: accounts(true),
    categorias: db.prepare('SELECT * FROM categories ORDER BY kind, name').all(),
    monedas: db.prepare('SELECT code, auto FROM currencies ORDER BY code').all().map((m) => ({ ...m, ...(fx.latest(m.code) || {}) })),
    tasas_revision: JSON.parse(db.prepare("SELECT value FROM settings WHERE key='fx_last_check'").get()?.value || 'null'),
    deudas: db.prepare('SELECT id, name, currency, closed FROM debts ORDER BY closed, name').all(),
    inversiones: db.prepare('SELECT id, name, currency, closed FROM investments ORDER BY closed, name').all(),
    proyectos: db.prepare('SELECT id, name FROM projects ORDER BY name').all(),
    usuarios: db.prepare('SELECT id, display_name FROM users ORDER BY id').all(),
  }));

  // Movimientos
  on('GET', '/api/movimientos', ({ query }) => listTx(query));
  on('GET', '/api/movimientos/:id', ({ params }) => {
    const t = db.prepare(`${txSelect()} WHERE t.id = ?`).get(+params.id);
    if (!t) throw new HttpError(404, 'Movimiento no encontrado');
    return t;
  });
  on('POST', '/api/movimientos', ({ body, user }) => {
    const t = validateTx(body);
    const id = insertTx({ ...t, created_by: user.id });
    changed('movimientos');
    return db.prepare(`${txSelect()} WHERE t.id = ?`).get(id);
  });
  on('PUT', '/api/movimientos/:id', ({ params, body }) => {
    const old = db.prepare('SELECT * FROM transactions WHERE id = ?').get(+params.id);
    if (!old) throw new HttpError(404, 'Movimiento no encontrado');
    const t = validateTx(body, old);
    db.prepare(`UPDATE transactions SET kind=?, amount=?, currency=?, date=?, description=?, account_id=?, to_account_id=?,
      to_amount=?, category_id=?, debt_id=?, investment_id=? WHERE id=?`)
      .run(t.kind, t.amount, t.currency, t.date, t.description ?? '', t.account_id, t.to_account_id ?? null, t.to_amount ?? null,
        t.category_id ?? null, t.debt_id ?? null, t.investment_id ?? null, old.id);
    changed('movimientos');
    return db.prepare(`${txSelect()} WHERE t.id = ?`).get(old.id);
  });
  on('DELETE', '/api/movimientos/:id', ({ params }) => {
    db.prepare('DELETE FROM transactions WHERE id = ?').run(+params.id);
    changed('movimientos');
    return { ok: true };
  });

  // Cuentas
  const accountFields = (b, old = {}) => {
    const name = str(b.name ?? old.name, 80); if (!name) bad('Ponle nombre a la cuenta');
    const currency = cur(b.currency ?? old.currency); ensureCurrency(currency);
    return [name, str(b.kind ?? old.kind ?? 'banco', 20), currency, num(b.initial_balance ?? old.initial_balance ?? 0, 'Saldo inicial'),
      str(b.owner ?? old.owner ?? 'compartida', 40), str(b.color ?? old.color ?? '#7c5cff', 9), b.archived ?? old.archived ? 1 : 0];
  };
  on('GET', '/api/cuentas', ({ query }) => accounts(true, target(query.moneda)));
  on('POST', '/api/cuentas', ({ body }) => {
    const r = db.prepare('INSERT INTO accounts(name, kind, currency, initial_balance, owner, color, archived) VALUES (?,?,?,?,?,?,?)').run(...accountFields(body));
    changed('cuentas'); return { id: Number(r.lastInsertRowid) };
  });
  on('PUT', '/api/cuentas/:id', ({ params, body }) => {
    const old = db.prepare('SELECT * FROM accounts WHERE id = ?').get(+params.id); if (!old) throw new HttpError(404, 'Cuenta no encontrada');
    db.prepare('UPDATE accounts SET name=?, kind=?, currency=?, initial_balance=?, owner=?, color=?, archived=? WHERE id=?').run(...accountFields(body, old), old.id);
    changed('cuentas'); return { ok: true };
  });
  on('DELETE', '/api/cuentas/:id', ({ params }) => {
    const n = db.prepare('SELECT COUNT(*) n FROM transactions WHERE account_id = ? OR to_account_id = ?').get(+params.id, +params.id).n;
    if (n > 0) bad(`La cuenta tiene ${n} movimientos. Archívala en vez de borrarla.`);
    db.prepare('DELETE FROM accounts WHERE id = ?').run(+params.id);
    changed('cuentas'); return { ok: true };
  });

  // Categorías
  on('POST', '/api/categorias', ({ body }) => {
    const name = str(body.name, 60); if (!name) bad('Ponle nombre a la categoría');
    if (!['ingreso', 'gasto'].includes(body.kind)) bad('Tipo inválido');
    try {
      const r = db.prepare('INSERT INTO categories(name, kind, color, budget) VALUES (?,?,?,?)').run(name, body.kind, str(body.color || '#7c5cff', 9), num(body.budget || 0, 'Presupuesto', { min: 0 }));
      changed('categorias'); return { id: Number(r.lastInsertRowid) };
    } catch (e) { if (String(e.message).includes('UNIQUE')) bad('Esa categoría ya existe'); throw e; }
  });
  on('PUT', '/api/categorias/:id', ({ params, body }) => {
    const old = db.prepare('SELECT * FROM categories WHERE id = ?').get(+params.id); if (!old) throw new HttpError(404, 'Categoría no encontrada');
    db.prepare('UPDATE categories SET name=?, color=?, budget=? WHERE id=?').run(
      str(body.name ?? old.name, 60) || old.name, str(body.color ?? old.color, 9), num(body.budget ?? old.budget, 'Presupuesto', { min: 0 }), old.id);
    changed('categorias'); return { ok: true };
  });
  on('DELETE', '/api/categorias/:id', ({ params }) => { db.prepare('DELETE FROM categories WHERE id = ?').run(+params.id); changed('categorias'); return { ok: true }; });

  // Deudas
  const debtFields = (b, o = {}) => {
    const name = str(b.name ?? o.name, 80); if (!name) bad('Ponle nombre a la deuda');
    const currency = cur(b.currency ?? o.currency); ensureCurrency(currency);
    const due = b.due_day ?? o.due_day;
    return [name, str(b.lender ?? o.lender, 80), num(b.original_amount ?? o.original_amount, 'Monto', { positive: true }), currency,
      num(b.interest_rate ?? o.interest_rate ?? 0, 'Interés', { min: 0 }), num(b.min_payment ?? o.min_payment ?? 0, 'Pago mínimo', { min: 0 }),
      due === '' || due == null ? null : Math.min(31, Math.max(1, parseInt(due, 10) || 1)), str(b.notes ?? o.notes, 500), (b.closed ?? o.closed) ? 1 : 0];
  };
  on('GET', '/api/deudas', ({ query }) => debts(target(query.moneda)));
  on('POST', '/api/deudas', ({ body }) => {
    const r = db.prepare('INSERT INTO debts(name, lender, original_amount, currency, interest_rate, min_payment, due_day, notes, closed) VALUES (?,?,?,?,?,?,?,?,?)').run(...debtFields(body));
    changed('deudas'); return { id: Number(r.lastInsertRowid) };
  });
  on('PUT', '/api/deudas/:id', ({ params, body }) => {
    const o = db.prepare('SELECT * FROM debts WHERE id = ?').get(+params.id); if (!o) throw new HttpError(404, 'Deuda no encontrada');
    db.prepare('UPDATE debts SET name=?, lender=?, original_amount=?, currency=?, interest_rate=?, min_payment=?, due_day=?, notes=?, closed=? WHERE id=?').run(...debtFields(body, o), o.id);
    changed('deudas'); return { ok: true };
  });
  on('DELETE', '/api/deudas/:id', ({ params }) => { db.prepare('DELETE FROM debts WHERE id = ?').run(+params.id); changed('deudas'); return { ok: true }; });

  // Inversiones
  const invFields = (b, o = {}) => {
    const name = str(b.name ?? o.name, 80); if (!name) bad('Ponle nombre a la inversión');
    const currency = cur(b.currency ?? o.currency); ensureCurrency(currency);
    const value = num(b.current_value ?? o.current_value ?? 0, 'Valor actual', { min: 0 });
    const updated = b.current_value !== undefined && Number(b.current_value) !== o.current_value ? today() : (o.value_updated_at ?? today());
    return [name, str(b.kind ?? o.kind ?? 'otro', 20), currency, value, updated, str(b.notes ?? o.notes, 500), (b.closed ?? o.closed) ? 1 : 0];
  };
  on('GET', '/api/inversiones', ({ query }) => investments(target(query.moneda)));
  on('POST', '/api/inversiones', ({ body }) => {
    const r = db.prepare('INSERT INTO investments(name, kind, currency, current_value, value_updated_at, notes, closed) VALUES (?,?,?,?,?,?,?)').run(...invFields(body));
    changed('inversiones'); return { id: Number(r.lastInsertRowid) };
  });
  on('PUT', '/api/inversiones/:id', ({ params, body }) => {
    const o = db.prepare('SELECT * FROM investments WHERE id = ?').get(+params.id); if (!o) throw new HttpError(404, 'Inversión no encontrada');
    db.prepare('UPDATE investments SET name=?, kind=?, currency=?, current_value=?, value_updated_at=?, notes=?, closed=? WHERE id=?').run(...invFields(body, o), o.id);
    changed('inversiones'); return { ok: true };
  });
  on('DELETE', '/api/inversiones/:id', ({ params }) => { db.prepare('DELETE FROM investments WHERE id = ?').run(+params.id); changed('inversiones'); return { ok: true }; });

  // Proyectos (integraciones)
  const slugify = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'proyecto';
  on('GET', '/api/proyectos', ({ query }) => db.prepare(`
    SELECT p.id, p.name, p.slug, p.key_hint, p.account_id, p.category_id, p.active, p.last_used_at, p.created_at,
      (SELECT COUNT(*) FROM transactions t WHERE t.project_id = p.id) AS count,
      (SELECT ROUND(COALESCE(SUM(t.amount * fx(t.currency, ${lit(target(query.moneda))}, t.date)),0),2) FROM transactions t WHERE t.project_id = p.id AND t.kind='ingreso') AS total
    FROM projects p ORDER BY p.created_at DESC`).all());
  on('POST', '/api/proyectos', ({ body }) => {
    const name = str(body.name, 80); if (!name) bad('Ponle nombre al proyecto');
    let slug = slugify(name), n = 1;
    while (db.prepare('SELECT 1 FROM projects WHERE slug = ?').get(slug)) slug = `${slugify(name)}-${++n}`;
    const k = newApiKey();
    const r = db.prepare('INSERT INTO projects(name, slug, key_hash, key_hint, account_id, category_id) VALUES (?,?,?,?,?,?)')
      .run(name, slug, k.hash, k.hint, optId(body.account_id), optId(body.category_id));
    changed('proyectos'); return { id: Number(r.lastInsertRowid), clave: k.key };
  });
  on('PUT', '/api/proyectos/:id', ({ params, body }) => {
    const o = db.prepare('SELECT * FROM projects WHERE id = ?').get(+params.id); if (!o) throw new HttpError(404, 'Proyecto no encontrado');
    db.prepare('UPDATE projects SET name=?, account_id=?, category_id=?, active=? WHERE id=?').run(
      str(body.name ?? o.name, 80) || o.name,
      body.account_id !== undefined ? optId(body.account_id) : o.account_id,
      body.category_id !== undefined ? optId(body.category_id) : o.category_id,
      (body.active ?? o.active) ? 1 : 0, o.id);
    changed('proyectos'); return { ok: true };
  });
  on('POST', '/api/proyectos/:id/rotar', ({ params }) => {
    const k = newApiKey();
    const r = db.prepare('UPDATE projects SET key_hash=?, key_hint=? WHERE id=?').run(k.hash, k.hint, +params.id);
    if (!r.changes) throw new HttpError(404, 'Proyecto no encontrado');
    changed('proyectos'); return { clave: k.key };
  });
  on('DELETE', '/api/proyectos/:id', ({ params }) => { db.prepare('DELETE FROM projects WHERE id = ?').run(+params.id); changed('proyectos'); return { ok: true }; });

  // Ajustes y monedas
  // Agrega una moneda y/o cambia su modo. per_usd = cuántas unidades de esa moneda vale 1 USD (tasa manual de hoy).
  on('PUT', '/api/monedas', async ({ body }) => {
    const code = cur(body.code);
    const isNew = !db.prepare('SELECT 1 FROM currencies WHERE code = ?').get(code);
    db.prepare('INSERT INTO currencies(code, auto) VALUES (?, ?) ON CONFLICT(code) DO UPDATE SET auto = excluded.auto')
      .run(code, body.auto === undefined ? 1 : (body.auto ? 1 : 0));
    if (code !== 'USD' && body.per_usd !== undefined && body.per_usd !== '') {
      fx.setManual(code, num(body.per_usd, 'Tasa', { positive: true }));
      db.prepare('UPDATE currencies SET auto = 0 WHERE code = ?').run(code); // una tasa manual desactiva la automática
    }
    if (isNew || body.auto) await fx.update();
    if (code !== 'USD' && !fx.latest(code)) {
      db.prepare('DELETE FROM currencies WHERE code = ?').run(code);
      bad(`No encontré tasa para ${code}. Revisa el código o escribe la tasa a mano.`);
    }
    changed('monedas'); return { ok: true };
  });
  on('POST', '/api/monedas/actualizar', async () => {
    const r = await fx.update();
    changed('monedas');
    return r;
  });
  on('DELETE', '/api/monedas/:code', ({ params }) => {
    const code = cur(params.code);
    if (code === baseCurrency()) bad('No puedes quitar la moneda base');
    const used = ['transactions', 'accounts', 'debts', 'investments']
      .some((t) => db.prepare(`SELECT 1 FROM ${t} WHERE currency = ? LIMIT 1`).get(code));
    if (used) bad(`${code} está en uso por cuentas o movimientos`);
    db.prepare('DELETE FROM currencies WHERE code = ?').run(code);
    changed('monedas'); return { ok: true };
  });
  on('PUT', '/api/ajustes/moneda-base', ({ body }) => {
    const code = cur(body.code);
    if (!db.prepare('SELECT 1 FROM currencies WHERE code = ?').get(code)) bad('Primero agrega esa moneda');
    const rate = fx.rate(baseCurrency(), code, null);
    tx(db, () => {
      db.prepare('UPDATE categories SET budget = ROUND(budget * ?, 2)').run(rate); // los límites siguen valiendo lo mismo
      db.prepare("UPDATE settings SET value = ? WHERE key = 'base_currency'").run(code);
    });
    changed('monedas'); return { ok: true };
  });

  on('GET', '/api/exportar.csv', () => {
    const rows = listTx({ limit: 5000 });
    const cols = ['date', 'kind', 'amount', 'currency', 'amount_base', 'description', 'account_name', 'to_account_name', 'category_name', 'debt_name', 'investment_name', 'project_name', 'created_by_name', 'external_id'];
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
    return { __raw: '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n'), type: 'text/csv; charset=utf-8', filename: `movimientos-${today()}.csv` };
  });

  // API pública para proyectos (clave Bearer)
  on('GET', '/api/v1/ping', ({ project }) => ({ ok: true, proyecto: project.name, moneda_base: baseCurrency() }), { auth: 'key' });
  on('POST', '/api/v1/movimientos', ({ project, body }) => ingest(project, body), { auth: 'key' });
  on('DELETE', '/api/v1/movimientos/:ext', ({ project, params }) => {
    const r = db.prepare('DELETE FROM transactions WHERE project_id = ? AND external_id = ?').run(project.id, decodeURIComponent(params.ext));
    if (!r.changes) throw new HttpError(404, 'No existe un movimiento con ese id_externo');
    broadcast({ tipo: 'cambio', que: 'movimientos' });
    return { ok: true };
  }, { auth: 'key' });

  /** Resuelve la ruta; devuelve null si no hay ninguna. */
  function match(method, pathname) {
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = pathname.match(r.re);
      if (m) return { ...r, params: Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]])) };
    }
    return null;
  }

  return {
    match,
    authSession: (token) => userFromSession(db, token),
    authKey: (key) => projectFromKey(db, key),
  };
}
