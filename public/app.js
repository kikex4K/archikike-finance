/* Archikike Finance — cliente (sin dependencias) */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LOCALE = 'es-CO';
const NO_DECIMALS = new Set(['COP', 'CLP', 'JPY', 'KRW', 'PYG']);

/* ---------- íconos ---------- */
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  pie: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  wallet: '<path d="M20 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6"/><path d="M16 14h.01"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>', chevR: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  piggy: '<path d="M19 9h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1.3a8 8 0 0 1-2.7 3v3h-3v-2h-4v2H6v-3.3A7 7 0 0 1 11 5h3a7 7 0 0 1 5 4z"/><path d="M15 10h.01"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24">${P[n] || ''}</svg>`;

const KINDS = {
  gasto: { label: 'Gasto', icon: 'up', fg: 'var(--red)', bg: 'var(--red-soft)', sign: -1 },
  ingreso: { label: 'Ingreso', icon: 'down', fg: 'var(--green)', bg: 'var(--green-soft)', sign: 1 },
  transferencia: { label: 'Transferencia', icon: 'swap', fg: 'var(--blue)', bg: 'var(--blue-soft)', sign: 0 },
  pago_deuda: { label: 'Pago de deuda', icon: 'card', fg: 'var(--amber)', bg: 'var(--amber-soft)', sign: -1 },
  aporte: { label: 'Aporte a inversión', icon: 'trend', fg: 'var(--accent)', bg: 'var(--accent-soft)', sign: -1 },
  retiro: { label: 'Retiro de inversión', icon: 'trend', fg: 'var(--accent)', bg: 'var(--accent-soft)', sign: 1 },
};
const ACCOUNT_KINDS = { banco: 'Banco', efectivo: 'Efectivo', tarjeta: 'Tarjeta', ahorro: 'Ahorro', digital: 'Billetera digital' };
const INV_KINDS = { acciones: 'Acciones', cripto: 'Cripto', fondo: 'Fondo', inmueble: 'Inmueble', plazo_fijo: 'Plazo fijo', negocio: 'Negocio', otro: 'Otro' };

/* ---------- estado ---------- */
const today = () => new Date().toLocaleDateString('sv');
const state = {
  me: null, cat: null, mes: today().slice(0, 7),
  filtros: { tipo: '', cuenta: '', categoria: '', q: '' },
};

/* ---------- formato ---------- */
const fmtCache = {};
function money(n, cur = state.moneda || state.cat?.moneda || 'USD', opts = {}) {
  const key = cur + JSON.stringify(opts);
  const dec = NO_DECIMALS.has(cur) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
  fmtCache[key] ||= new Intl.NumberFormat(LOCALE, { style: 'currency', currency: cur, currencyDisplay: 'symbol', ...dec, ...opts });
  return fmtCache[key].format(n || 0);
}
const compact = (n) => new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const monthLabel = (m, short = false) => { const [y, mo] = m.split('-').map(Number); const s = new Date(y, mo - 1, 1).toLocaleDateString(LOCALE, short ? { month: 'short' } : { month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); };
const dateLabel = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: y === new Date().getFullYear() ? undefined : 'numeric' }); };
const shiftMonth = (m, d) => { const [y, mo] = m.split('-').map(Number); const dt = new Date(y, mo - 1 + d, 1); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; };
function delta(cur, prev, inverse = false) {
  if (!prev) return `<span class="badge neutral">—</span>`;
  const p = ((cur - prev) / Math.abs(prev)) * 100;
  const good = inverse ? p <= 0 : p >= 0;
  return `<span class="badge ${good ? 'up' : 'down'}">${p >= 0 ? '↑' : '↓'} ${Math.abs(p).toFixed(0)}%</span>`;
}

/* ---------- API ---------- */
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method, credentials: 'same-origin',
    headers: { 'x-fz': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  if (res.status === 401 && path !== '/api/login') { state.me = null; renderLogin(); throw new Error('Sesión expirada'); }
  if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
  return data;
}
async function loadCatalogs() {
  state.cat = await api('/api/catalogos');
  const saved = localStorage.getItem('fz-moneda');
  state.moneda = state.cat.monedas.some((m) => m.code === saved) ? saved : state.cat.moneda;
}
const M = () => `moneda=${state.moneda}`;
/** Tasa de hoy: cuántas unidades de `to` vale 1 unidad de `from` (según la última tasa guardada). */
function todayRate(from, to) {
  const per = (c) => (c === 'USD' ? 1 : state.cat.monedas.find((m) => m.code === c)?.per_usd);
  const f = per(from), t = per(to);
  return f && t ? t / f : null;
}
const num2 = (n, d = 2) => new Intl.NumberFormat(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
const SOURCES = { trm: 'TRM oficial', mercado: 'Mercado', manual: 'Manual' };
const rateLine = (m) => m.per_usd ? `1 US$ = ${num2(m.per_usd, m.per_usd >= 100 ? 2 : 4)} ${esc(m.code)} · ${SOURCES[m.source] || ''} ${m.date ? dateLabel(m.date) : ''}` : `${esc(m.code)}: sin tasa`;

/* ---------- toasts ---------- */
function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`; el.innerHTML = msg;
  $('#toasts').append(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, type === 'money' ? 6000 : 3500);
}

/* ---------- modal genérico ---------- */
function openModal({ title, body, submit = 'Guardar', onSubmit, extra = '', wide = false, onOpen }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<form class="modal" ${wide ? 'style="width:min(720px,100%)"' : ''} novalidate>
    <div class="modal-h"><h2>${title}</h2><button type="button" class="icon-btn" data-close>${icon('x')}</button></div>
    ${body}
    <div class="err"></div>
    ${onSubmit ? `<div class="modal-f"><div>${extra}</div><div class="btn-row"><button type="button" class="btn" data-close>Cancelar</button><button class="btn dark" type="submit">${submit}</button></div></div>` : ''}
  </form>`;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  $$('[data-close]', ov).forEach((b) => b.addEventListener('click', close));
  const form = $('form', ov);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form); btn.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(form));
      $$('input[type=checkbox]', form).forEach((c) => { data[c.name] = c.checked; });
      const keep = await onSubmit(data, form, close);
      if (keep !== true) close();
    } catch (err) { $('.err', form).textContent = err.message; } finally { btn.disabled = false; }
  });
  document.body.append(ov);
  onOpen?.(form, close);
  setTimeout(() => $('input:not([type=hidden]):not([type=checkbox]), select', form)?.focus(), 50);
  return { form, close };
}
const confirmDialog = (title, text, label = 'Eliminar') => new Promise((resolve) => {
  openModal({ title, body: `<p class="muted" style="margin:0">${text}</p>`, submit: label, onSubmit: () => resolve(true) });
});
const opts = (items, sel, empty) => (empty !== undefined ? `<option value="">${esc(empty)}</option>` : '') +
  items.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('');
const accountOpts = (sel, empty) => opts(state.cat.cuentas.filter((a) => !a.archived || a.id === +sel).map((a) => [a.id, `${a.name} · ${a.currency}`]), sel, empty);
const currencyOpts = (sel) => opts(state.cat.monedas.map((m) => [m.code, m.code]), sel || state.cat.moneda);
const ownerOpts = (sel) => opts([['compartida', 'Compartida'], ...state.cat.usuarios.map((u) => [u.display_name, u.display_name])], sel);

/* ---------- formulario de movimiento ---------- */
const defaultAcc = () => state.cat.cuentas.find((a) => !a.archived)?.id;
const accCur = (id) => state.cat.cuentas.find((a) => a.id === +id)?.currency || state.cat.moneda;
function txModal(t = {}) {
  const editing = !!t.id;
  let kind = t.kind || 'gasto';
  const catOpts = (k, sel) => opts(state.cat.categorias.filter((c) => c.kind === k).map((c) => [c.id, c.name]), sel, 'Sin categoría');
  let curTouched = editing || !!t.currency;
  const body = `
    <div class="seg" id="kindSeg" style="margin-bottom:14px">${Object.entries(KINDS).map(([k, v]) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}">${v.label}</button>`).join('')}</div>
    <div class="form-grid">
      <div class="field full"><label>Monto</label><div class="amount-row"><input class="input amount-input num" name="amount" inputmode="decimal" placeholder="0" value="${t.amount ?? ''}" required>
        <select class="input cur-select" name="currency" aria-label="Moneda">${currencyOpts(t.currency || accCur(t.account_id ?? defaultAcc()))}</select></div><small class="muted" id="fxHint"></small></div>
      <div class="field" data-for="gasto ingreso transferencia pago_deuda aporte retiro"><label id="accLabel">Cuenta</label><select class="input" name="account_id">${accountOpts(t.account_id ?? defaultAcc())}</select></div>
      <div class="field" data-for="gasto ingreso"><label>Categoría</label><select class="input" name="category_id">${catOpts(kind, t.category_id)}</select></div>
      <div class="field" data-for="transferencia"><label>Cuenta destino</label><select class="input" name="to_account_id">${accountOpts(t.to_account_id, 'Elige…')}</select></div>
      <div class="field" data-for="transferencia"><label>Monto que llega (si es otra moneda)</label><input class="input num" name="to_amount" inputmode="decimal" value="${t.to_amount ?? ''}" placeholder="Opcional"></div>
      <div class="field" data-for="pago_deuda"><label>Deuda</label><select class="input" name="debt_id">${opts(state.cat.deudas.filter((d) => !d.closed || d.id === t.debt_id).map((d) => [d.id, d.name]), t.debt_id, 'Elige…')}</select></div>
      <div class="field" data-for="aporte retiro"><label>Inversión</label><select class="input" name="investment_id">${opts(state.cat.inversiones.filter((i) => !i.closed || i.id === t.investment_id).map((i) => [i.id, i.name]), t.investment_id, 'Elige…')}</select></div>
      <div class="field"><label>Fecha</label><input class="input" type="date" name="date" value="${t.date || today()}" required></div>
      <div class="field full"><label>Descripción</label><input class="input" name="description" maxlength="300" value="${esc(t.description || '')}" placeholder="Ej. Supermercado, renta, pago cliente…"></div>
    </div>
    ${t.project_name ? `<p class="muted" style="margin:12px 0 0">${icon('zap')} Registrado automáticamente por <b>${esc(t.project_name)}</b>${t.external_id ? ` · id ${esc(t.external_id)}` : ''}</p>` : ''}
    ${t.created_by_name ? `<p class="muted" style="margin:8px 0 0;font-size:12.5px">Registrado por ${esc(t.created_by_name)}</p>` : ''}`;

  const { form } = openModal({
    title: editing ? 'Editar movimiento' : 'Nuevo movimiento', body,
    submit: editing ? 'Guardar cambios' : 'Registrar',
    extra: editing ? `<button type="button" class="btn danger ghost" id="delTx">Eliminar</button>` : '',
    onSubmit: async (d) => {
      const payload = { ...d, kind };
      if (editing) await api(`/api/movimientos/${t.id}`, { method: 'PUT', body: payload });
      else await api('/api/movimientos', { method: 'POST', body: payload });
      toast(editing ? 'Movimiento actualizado' : `${KINDS[kind].label} registrado`);
      refresh();
    },
  });
  const sync = () => {
    $$('#kindSeg button', form).forEach((b) => b.classList.toggle('on', b.dataset.k === kind));
    $$('[data-for]', form).forEach((f) => f.classList.toggle('hidden', !f.dataset.for.split(' ').includes(kind)));
    $('#accLabel', form).textContent = kind === 'transferencia' ? 'Cuenta origen' : kind === 'ingreso' || kind === 'retiro' ? 'Entra a la cuenta' : 'Sale de la cuenta';
    if (['gasto', 'ingreso'].includes(kind)) { const s = form.category_id; const v = s.value; s.innerHTML = catOpts(kind, v); }
    fxHint();
  };
  // Moneda: sigue a la cuenta salvo que la elijas a mano; muestra la conversión aproximada
  const fxHint = () => {
    const from = form.currency.value, to = accCur(form.account_id.value), amt = Number(String(form.amount.value).replace(',', '.'));
    const r = todayRate(from, to);
    $('#fxHint', form).textContent = from !== to && amt > 0 && r
      ? `≈ ${money(amt * r, to)} en la cuenta (tasa de hoy; se guarda con la tasa de la fecha del movimiento)` : '';
  };
  form.account_id.addEventListener('change', () => { if (!curTouched) form.currency.value = accCur(form.account_id.value); fxHint(); });
  form.currency.addEventListener('change', () => { curTouched = true; fxHint(); });
  form.amount.addEventListener('input', fxHint);
  $('#kindSeg', form).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { kind = b.dataset.k; sync(); } });
  $('#delTx', form)?.addEventListener('click', async () => {
    if (!(await confirmDialog('Eliminar movimiento', 'Se eliminará este movimiento y los saldos se recalcularán. No se puede deshacer.'))) return;
    await api(`/api/movimientos/${t.id}`, { method: 'DELETE' });
    form.closest('.overlay').remove(); toast('Movimiento eliminado'); refresh();
  });
  sync();
}

/* ---------- filas de movimientos ---------- */
function txRow(t, { compact: c = false } = {}) {
  const k = KINDS[t.kind];
  const title = t.description || t.category_name || k.label;
  const sub = t.kind === 'transferencia' ? `${t.account_name ?? '?'} → ${t.to_account_name ?? '?'}`
    : [t.category_name, t.debt_name, t.investment_name, t.account_name].filter(Boolean).join(' · ');
  const amt = `${k.sign > 0 ? '+' : k.sign < 0 ? '−' : ''}${money(t.amount, t.currency)}`;
  const who = t.project_name ? `<span class="chip auto">${icon('zap')} ${esc(t.project_name)}</span>` : `<span class="chip">${esc(t.created_by_name || 'Manual')}</span>`;
  return `<tr class="clickable" data-act="editTx" data-id="${t.id}">
    <td><div class="tx-desc"><span class="tx-ico" style="background:${k.bg};color:${k.fg}">${icon(k.icon)}</span><div><b>${esc(title)}</b><small>${esc(sub)}<span class="show-m"> · ${dateLabel(t.date)}</span></small></div></div></td>
    <td class="hide-m muted">${dateLabel(t.date)}</td>
    ${c ? '' : `<td class="hide-m">${esc(k.label)}</td>`}
    <td class="hide-m">${who}</td>
    <td class="r num ${k.sign > 0 ? 'amt-in' : 'amt-out'}">${amt}${t.currency !== state.moneda ? `<br><small class="muted">≈ ${money(t.amount_base)}</small>` : ''}</td>
  </tr>`;
}

/* ---------- gráfica ---------- */
function barChart(series) {
  const W = 560, H = 230, pl = 40, pb = 24, pt = 10;
  const max = Math.max(1, ...series.flatMap((s) => [s.ingresos, s.gastos]));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step;
  const y = (v) => pt + (H - pt - pb) * (1 - v / top);
  const cw = (W - pl) / series.length;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => top * f);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Ingresos y gastos por mes">
    <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill="#c49bff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#8b2cf5" stroke-width="3"/></pattern></defs>
    ${ticks.map((v) => `<line class="grid-l" x1="${pl}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${pl - 6}" y="${y(v) + 3}" text-anchor="end">${compact(v)}</text>`).join('')}
    ${series.map((s, i) => {
      const x = pl + i * cw, wi = cw * 0.62, wo = cw * 0.34;
      return `<g class="col"><title>${monthLabel(s.mes)}\nIngresos: ${money(s.ingresos)}\nGastos: ${money(s.gastos)}</title>
        <rect x="${x}" y="${pt}" width="${cw}" height="${H - pt - pb}" fill="transparent"/>
        <rect class="bar-in" x="${x + (cw - wi) / 2}" y="${y(s.ingresos)}" width="${wi}" height="${Math.max(0, H - pb - y(s.ingresos))}" rx="5"/>
        <rect class="bar-out" x="${x + (cw - wo) / 2}" y="${y(s.gastos)}" width="${wo}" height="${Math.max(0, H - pb - y(s.gastos))}" rx="4"/>
        <text x="${x + cw / 2}" y="${H - 6}" text-anchor="middle">${monthLabel(s.mes, true).replace('.', '')}</text></g>`;
    }).join('')}
  </svg>`;
}

/* ---------- páginas ---------- */
const NAV = [
  ['resumen', 'Resumen', 'home'], ['movimientos', 'Movimientos', 'list'], ['presupuesto', 'Presupuesto', 'pie'],
  ['deudas', 'Deudas', 'card'], ['inversiones', 'Inversiones', 'trend'], ['cuentas', 'Cuentas', 'wallet'],
  ['proyectos', 'Proyectos', 'plug'], ['ajustes', 'Ajustes', 'sliders'],
];
const MOBILE_NAV = ['resumen', 'movimientos', 'presupuesto', 'deudas', 'ajustes'];
const currentView = () => (location.hash.replace(/^#\/?/, '').split('?')[0] || 'resumen');
const monthNav = () => `<div class="month-nav"><button data-act="mes" data-d="-1" aria-label="Mes anterior">${icon('chevL')}</button><span>${monthLabel(state.mes)}</span><button data-act="mes" data-d="1" aria-label="Mes siguiente">${icon('chevR')}</button></div>`;
const empty = (ic, text, btn = '') => `<div class="empty">${icon(ic)}<div>${text}</div>${btn ? `<div style="margin-top:12px">${btn}</div>` : ''}</div>`;

const pages = {
  async resumen() {
    const r = await api(`/api/resumen?mes=${state.mes}&${M()}`);
    const h = new Date().getHours();
    const saludo = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
    const spent = r.por_categoria.reduce((s, c) => s + c.spent, 0);
    const limit = r.presupuesto_total;
    const scale = Math.max(limit, spent, 1);
    return `
    <div class="page-head"><div><h1>${saludo}, ${esc(state.me.display_name)}</h1><p>Así van las finanzas de la casa este mes.</p>
      ${r.tasas.length ? `<div class="rate-chips">${r.tasas.map((m) => `<span class="chip" title="Tipo de cambio que usa la app">${icon('swap')} ${rateLine(m)}</span>`).join('')}</div>` : ''}</div>${monthNav()}</div>
    <div class="grid dash-1">
      <div class="card">
        <div class="card-h"><div><p style="margin:0">Patrimonio neto</p></div><span class="badge violet">${esc(r.moneda)}</span></div>
        <div class="big num">${money(r.patrimonio)}</div>
        <div class="split-stats">
          <div><small>Cuentas</small><b class="num">${money(r.efectivo, r.moneda, { notation: 'compact' })}</b></div>
          <div><small>Inversiones</small><b class="num">${money(r.inversiones, r.moneda, { notation: 'compact' })}</b></div>
          <div><small>Deudas</small><b class="num" style="color:var(--red)">${money(r.deudas, r.moneda, { notation: 'compact' })}</b></div>
        </div>
        <div class="btn-row" style="margin-bottom:16px">
          <button class="btn dark" data-act="newTx" data-kind="gasto" style="flex:1">${icon('plus')} Movimiento</button>
          <button class="btn" data-act="newTx" data-kind="transferencia" style="flex:1">${icon('swap')} Transferir</button>
        </div>
        <div class="card-h" style="margin-bottom:8px"><p style="margin:0">Cuentas · ${r.cuentas.length}</p><a href="#/cuentas" class="muted" style="font-size:12.5px">Ver todas</a></div>
        <div class="wallets">${r.cuentas.map((a) => `<div class="wallet" data-act="goAccount" data-id="${a.id}">
          <div class="w-top"><span class="dot" style="background:${esc(a.color)}"></span>${esc(a.currency)}</div>
          <div class="w-amt num">${money(a.balance, a.currency)}</div><div class="w-name">${esc(a.name)}</div></div>`).join('')}</div>
      </div>
      <div class="tiles">
        <div class="tile feature"><div class="t-top">Ingresos del mes<span class="t-ico">${icon('down')}</span></div>
          <div class="t-amt num">${money(r.ingresos)}</div><div class="t-foot">${delta(r.ingresos, r.prev.ingresos)} vs. mes anterior</div></div>
        <div class="tile"><div class="t-top">Gastos del mes<span class="t-ico" style="background:var(--red-soft);color:var(--red)">${icon('up')}</span></div>
          <div class="t-amt num">${money(r.gastos)}</div><div class="t-foot">${delta(r.gastos, r.prev.gastos, true)} vs. mes anterior</div></div>
        <div class="tile"><div class="t-top">Ahorro neto<span class="t-ico" style="background:var(--green-soft);color:var(--green)">${icon('piggy')}</span></div>
          <div class="t-amt num" style="color:${r.ahorro < 0 ? 'var(--red)' : 'inherit'}">${money(r.ahorro)}</div>
          <div class="t-foot"><span class="badge ${r.ahorro >= 0 ? 'up' : 'down'}">${r.ingresos ? Math.round((r.ahorro / r.ingresos) * 100) : 0}%</span> de lo que entró</div></div>
        <div class="tile"><div class="t-top">Pagado a deudas<span class="t-ico" style="background:var(--amber-soft);color:var(--amber)">${icon('card')}</span></div>
          <div class="t-amt num">${money(r.pagos_deuda)}</div><div class="t-foot"><span class="badge amber">${r.deudas_lista.length}</span> deudas activas</div></div>
      </div>
      <div class="card chart-card">
        <div class="card-h"><div><h3>Ingresos vs. gastos</h3><p>Últimos 12 meses en ${esc(r.moneda)}</p></div>
          <div class="legend"><span><i style="background:#a996ff"></i>Ingresos</span><span><i style="background:var(--ink)"></i>Gastos</span></div></div>
        ${barChart(r.series)}
      </div>
    </div>

    <div class="grid dash-2">
      <div class="card">
        <div class="card-h"><div><h3>Límite de gasto mensual</h3><p>${limit ? `${money(spent)} de ${money(limit)}` : 'Define presupuestos por categoría'}</p></div>
          <a class="btn sm" href="#/presupuesto">Ajustar</a></div>
        <div class="limit-bar">${r.por_categoria.filter((c) => c.spent > 0).map((c) => `<span title="${esc(c.name)}: ${money(c.spent)}" style="width:${(c.spent / scale) * 100}%;background:${esc(c.color)}"></span>`).join('')}</div>
        ${limit ? `<p class="muted" style="font-size:12.5px;margin:8px 0 0">${spent > limit ? `<b style="color:var(--red)">Te pasaste por ${money(spent - limit)}</b>` : `Quedan <b>${money(limit - spent)}</b> disponibles`}</p>` : ''}
        <div class="cat-list">${r.por_categoria.slice(0, 7).map((c) => `<div class="cat-row"><span class="dot" style="background:${esc(c.color)}"></span>
          <div>${esc(c.name)}${c.budget ? `<div class="progress ${c.spent > c.budget ? 'over' : ''}"><span style="width:${Math.min(100, (c.spent / c.budget) * 100)}%;background:${c.spent > c.budget ? '' : esc(c.color)}"></span></div>` : ''}</div>
          <b class="num">${money(c.spent)}${c.budget ? `<small class="muted" style="font-weight:400"> / ${compact(c.budget)}</small>` : ''}</b></div>`).join('') || empty('pie', 'Sin gastos este mes')}</div>
      </div>
      <div class="card">
        <div class="card-h"><div><h3>Movimientos recientes</h3><p>Se actualizan solos cuando entra un pago</p></div><a class="btn sm" href="#/movimientos">Ver todos</a></div>
        ${r.recientes.length ? `<div class="table-wrap"><table class="t responsive"><thead><tr><th>Descripción</th><th class="hide-m">Fecha</th><th class="hide-m">Tipo</th><th class="hide-m">Origen</th><th class="r">Monto</th></tr></thead>
          <tbody>${r.recientes.map((t) => txRow(t)).join('')}</tbody></table></div>`
          : empty('list', 'Todavía no hay movimientos', `<button class="btn dark" data-act="newTx" data-kind="gasto">${icon('plus')} Registrar el primero</button>`)}
      </div>
    </div>

    <div class="grid dash-3">
      <div class="card">
        <div class="card-h"><div><h3>Ingresos por proyecto</h3><p>${monthLabel(state.mes)}</p></div><a class="btn sm" href="#/proyectos">${icon('plug')}</a></div>
        ${r.por_proyecto.length ? `<div class="cat-list" style="margin:0">${r.por_proyecto.map((p) => `<div class="cat-row"><span class="dot" style="background:var(--accent)"></span><div>${esc(p.name)} <small class="muted">· ${p.count} pagos</small></div><b class="num">${money(p.total)}</b></div>`).join('')}</div>`
          : empty('plug', 'Conecta tus proyectos para que sus pagos entren solos', `<a class="btn sm" href="#/proyectos">Conectar proyecto</a>`)}
      </div>
      <div class="card">
        <div class="card-h"><div><h3>Deudas</h3><p>Saldo pendiente ${money(r.deudas)}</p></div><a class="btn sm" href="#/deudas">Ver</a></div>
        ${r.deudas_lista.length ? `<div class="cat-list" style="margin:0">${r.deudas_lista.slice(0, 4).map((d) => `<div><div class="cat-row" style="grid-template-columns:1fr auto"><div>${esc(d.name)}</div><b class="num">${money(d.balance, d.currency)}</b></div>
          <div class="progress"><span style="width:${Math.min(100, (d.paid / d.original_amount) * 100)}%;background:var(--amber)"></span></div></div>`).join('')}</div>` : empty('card', 'Sin deudas registradas 🎉')}
      </div>
      <div class="card">
        <div class="card-h"><div><h3>Inversiones</h3><p>Valor actual ${money(r.inversiones)}</p></div><a class="btn sm" href="#/inversiones">Ver</a></div>
        ${r.inversiones_lista.length ? `<div class="cat-list" style="margin:0">${r.inversiones_lista.slice(0, 4).map((i) => `<div class="cat-row" style="grid-template-columns:1fr auto auto"><div>${esc(i.name)}</div>
          <span class="badge ${i.gain >= 0 ? 'up' : 'down'}">${i.invested ? `${i.gain >= 0 ? '+' : ''}${((i.gain / i.invested) * 100).toFixed(1)}%` : '—'}</span><b class="num">${money(i.current_value, i.currency)}</b></div>`).join('')}</div>` : empty('trend', 'Aún no registran inversiones')}
      </div>
    </div>`;
  },

  async movimientos() {
    const f = state.filtros;
    const qs = new URLSearchParams({ mes: state.mes, tipo: f.tipo, cuenta: f.cuenta, categoria: f.categoria, q: f.q, moneda: state.moneda });
    const rows = await api(`/api/movimientos?${qs}`);
    const tot = (k) => rows.filter((t) => t.kind === k).reduce((s, t) => s + t.amount_base, 0);
    return `
    <div class="page-head"><div><h1>Movimientos</h1><p>${rows.length} en ${monthLabel(state.mes)} · entró ${money(tot('ingreso'))} · salió ${money(tot('gasto'))}</p></div>
      <div class="btn-row"><a class="btn" href="/api/exportar.csv" download>${icon('download')} CSV</a><button class="btn dark" data-act="newTx" data-kind="gasto">${icon('plus')} Nuevo</button></div></div>
    <div class="filters">
      ${monthNav()}
      <select class="input sm" data-filter="tipo">${opts(Object.entries(KINDS).map(([k, v]) => [k, v.label]), f.tipo, 'Todos los tipos')}</select>
      <select class="input sm" data-filter="cuenta">${accountOpts(f.cuenta, 'Todas las cuentas')}</select>
      <select class="input sm" data-filter="categoria">${opts(state.cat.categorias.map((c) => [c.id, `${c.name} (${c.kind})`]), f.categoria, 'Todas las categorías')}</select>
      <input class="input sm" data-filter="q" placeholder="Buscar…" value="${esc(f.q)}" style="min-width:160px">
    </div>
    <div class="card">${rows.length ? `<div class="table-wrap"><table class="t responsive">
      <thead><tr><th>Descripción</th><th class="hide-m">Fecha</th><th class="hide-m">Tipo</th><th class="hide-m">Origen</th><th class="r">Monto</th></tr></thead>
      <tbody>${rows.map((t) => txRow(t)).join('')}</tbody></table></div>` : empty('search', 'No hay movimientos con estos filtros')}</div>`;
  },

  async presupuesto() {
    const B = state.cat.moneda;
    const r = await api(`/api/resumen?mes=${state.mes}&moneda=${B}`);
    const spentBy = Object.fromEntries(r.por_categoria.map((c) => [c.id, c.spent]));
    const cats = state.cat.categorias.filter((c) => c.kind === 'gasto').map((c) => ({ ...c, spent: spentBy[c.id] || 0 })).sort((a, b) => b.spent - a.spent);
    const totalB = cats.reduce((s, c) => s + c.budget, 0), totalS = cats.reduce((s, c) => s + c.spent, 0);
    return `
    <div class="page-head"><div><h1>Presupuesto</h1><p>Límite mensual por categoría en ${esc(state.cat.moneda)}. Escribe el monto y se guarda solo.</p></div>${monthNav()}</div>
    <div class="grid cols-3" style="margin-bottom:16px">
      <div class="tile feature"><div class="t-top">Presupuesto total<span class="t-ico">${icon('pie')}</span></div><div class="t-amt num">${money(totalB, B)}</div></div>
      <div class="tile"><div class="t-top">Gastado</div><div class="t-amt num">${money(totalS, B)}</div><div class="progress ${totalS > totalB && totalB ? 'over' : ''}"><span style="width:${totalB ? Math.min(100, (totalS / totalB) * 100) : 0}%"></span></div></div>
      <div class="tile"><div class="t-top">Disponible</div><div class="t-amt num" style="color:${totalB - totalS < 0 ? 'var(--red)' : 'var(--green)'}">${money(totalB - totalS, B)}</div></div>
    </div>
    <div class="card"><div class="table-wrap"><table class="t">
      <thead><tr><th>Categoría</th><th class="r">Gastado</th><th style="width:34%" class="hide-m">Progreso</th><th class="r">Límite mensual</th></tr></thead>
      <tbody>${cats.map((c) => {
        const pct = c.budget ? (c.spent / c.budget) * 100 : 0;
        return `<tr><td><span class="chip"><i style="background:${esc(c.color)}"></i>${esc(c.name)}</span></td>
        <td class="r num">${money(c.spent, B)}</td>
        <td class="hide-m">${c.budget ? `<div class="progress ${pct > 100 ? 'over' : ''}"><span style="width:${Math.min(100, pct)}%;background:${pct > 100 ? '' : esc(c.color)}"></span></div><small class="muted">${pct.toFixed(0)}%</small>` : '<small class="muted">Sin límite</small>'}</td>
        <td class="r"><input class="input sm num" style="width:120px;text-align:right" inputmode="decimal" data-budget="${c.id}" value="${c.budget || ''}" placeholder="0"></td></tr>`;
      }).join('')}</tbody></table></div></div>`;
  },

  async deudas() {
    const list = await api(`/api/deudas?${M()}`);
    return `
    <div class="page-head"><div><h1>Deudas</h1><p>Préstamos, tarjetas y lo que deben. Cada pago reduce el saldo automáticamente.</p></div>
      <button class="btn dark" data-act="debtForm">${icon('plus')} Nueva deuda</button></div>
    ${list.length ? `<div class="grid cols-3">${list.map((d) => {
      const pct = Math.min(100, (d.paid / d.original_amount) * 100);
      return `<div class="card item-card" style="${d.closed ? 'opacity:.6' : ''}">
        <div class="ic-top"><div><h4>${esc(d.name)}</h4><div class="meta">${esc(d.lender || 'Sin acreedor')}${d.due_day ? ` · vence el día ${d.due_day}` : ''}</div></div>
          <span class="badge ${d.balance <= 0 ? 'up' : 'amber'}">${d.balance <= 0 ? 'Pagada' : `${pct.toFixed(0)}% pagado`}</span></div>
        <div class="big num" style="font-size:26px;margin-top:12px">${money(d.balance, d.currency)}</div>
        <div class="progress" style="margin-top:8px"><span style="width:${pct}%;background:var(--amber)"></span></div>
        <div class="kv"><div><small>Original</small><b class="num">${money(d.original_amount, d.currency)}</b></div>
          <div><small>Pago mínimo</small><b class="num">${money(d.min_payment, d.currency)}</b></div>
          <div><small>Interés anual</small><b>${d.interest_rate}%</b></div></div>
        ${d.last_payment ? `<p class="muted" style="font-size:12.5px;margin:0 0 12px">Último pago: ${dateLabel(d.last_payment)}</p>` : ''}
        <div class="btn-row"><button class="btn dark sm" data-act="payDebt" data-id="${d.id}" data-amt="${d.min_payment || ''}">${icon('card')} Registrar pago</button>
          <button class="btn sm" data-act="debtForm" data-id="${d.id}">${icon('edit')} Editar</button>
          <a class="btn sm ghost" href="#/movimientos" data-act="filterDebt">Historial</a></div>
      </div>`;
    }).join('')}</div>` : `<div class="card">${empty('card', 'No hay deudas registradas', `<button class="btn dark" data-act="debtForm">Agregar deuda</button>`)}</div>`}`;
  },

  async inversiones() {
    const list = await api(`/api/inversiones?${M()}`);
    const tv = list.filter((i) => !i.closed).reduce((s, i) => s + i.value_base, 0);
    return `
    <div class="page-head"><div><h1>Inversiones</h1><p>Valor total actual ${money(tv)}. Los aportes salen de tus cuentas; actualiza el valor cuando cambie.</p></div>
      <button class="btn dark" data-act="invForm">${icon('plus')} Nueva inversión</button></div>
    ${list.length ? `<div class="grid cols-3">${list.map((i) => {
      const pct = i.invested ? (i.gain / i.invested) * 100 : 0;
      return `<div class="card item-card" style="${i.closed ? 'opacity:.6' : ''}">
        <div class="ic-top"><div><h4>${esc(i.name)}</h4><div class="meta">${esc(INV_KINDS[i.kind] || i.kind)} · actualizado ${i.value_updated_at ? dateLabel(i.value_updated_at) : '—'}</div></div>
          <span class="badge ${i.gain >= 0 ? 'up' : 'down'}">${i.gain >= 0 ? '+' : ''}${pct.toFixed(1)}%</span></div>
        <div class="big num" style="font-size:26px;margin-top:12px">${money(i.current_value, i.currency)}</div>
        <div class="kv"><div><small>Invertido</small><b class="num">${money(i.invested, i.currency)}</b></div>
          <div><small>Ganancia</small><b class="num" style="color:${i.gain >= 0 ? 'var(--green)' : 'var(--red)'}">${money(i.gain, i.currency)}</b></div>
          <div><small>Moneda</small><b>${esc(i.currency)}</b></div></div>
        <div class="btn-row"><button class="btn dark sm" data-act="invTx" data-kind="aporte" data-id="${i.id}">${icon('plus')} Aportar</button>
          <button class="btn sm" data-act="invValue" data-id="${i.id}">${icon('refresh')} Valor</button>
          <button class="btn sm" data-act="invTx" data-kind="retiro" data-id="${i.id}">Retirar</button>
          <button class="btn sm ghost" data-act="invForm" data-id="${i.id}">${icon('edit')}</button></div>
      </div>`;
    }).join('')}</div>` : `<div class="card">${empty('trend', 'No hay inversiones registradas', `<button class="btn dark" data-act="invForm">Agregar inversión</button>`)}</div>`}`;
  },

  async cuentas() {
    await loadCatalogs();
    const list = await api(`/api/cuentas?${M()}`);
    return `
    <div class="page-head"><div><h1>Cuentas</h1><p>Bancos, efectivo, tarjetas y billeteras. El saldo se calcula con el saldo inicial más los movimientos.</p></div>
      <button class="btn dark" data-act="accForm">${icon('plus')} Nueva cuenta</button></div>
    <div class="grid cols-3">${list.map((a) => `<div class="card item-card" style="${a.archived ? 'opacity:.55' : ''}">
      <div class="ic-top"><div style="display:flex;gap:10px;align-items:center"><span class="tx-ico" style="background:${esc(a.color)}22;color:${esc(a.color)}">${icon('wallet')}</span>
        <div><h4>${esc(a.name)}</h4><div class="meta">${esc(ACCOUNT_KINDS[a.kind] || a.kind)} · ${esc(a.owner)}${a.archived ? ' · archivada' : ''}</div></div></div>
        <button class="btn sm ghost" data-act="accForm" data-id="${a.id}">${icon('edit')}</button></div>
      <div class="big num" style="font-size:26px;margin-top:14px;color:${a.balance < 0 ? 'var(--red)' : 'inherit'}">${money(a.balance, a.currency)}</div>
      ${a.currency !== state.moneda ? `<div class="muted num">≈ ${money(a.balance_base)}</div>` : ''}
      <div class="btn-row" style="margin-top:12px"><button class="btn sm" data-act="accTx" data-id="${a.id}">${icon('plus')} Movimiento</button><button class="btn sm ghost" data-act="goAccount" data-id="${a.id}">Ver movimientos</button></div>
    </div>`).join('')}</div>`;
  },

  async proyectos() {
    const list = await api(`/api/proyectos?${M()}`);
    const endpoint = `${location.origin}/api/v1/movimientos`;
    return `
    <div class="page-head"><div><h1>Proyectos conectados</h1><p>Cada app o proyecto tuyo recibe una clave. Cuando cobra, avisa aquí y el ingreso aparece al instante.</p></div>
      <button class="btn dark" data-act="projForm">${icon('plus')} Conectar proyecto</button></div>
    <div class="card" style="margin-bottom:16px">${list.length ? `<div class="table-wrap"><table class="t responsive">
      <thead><tr><th>Proyecto</th><th class="hide-m">Clave</th><th class="hide-m">Destino</th><th class="hide-m">Último aviso</th><th class="r">Ingresos totales</th><th></th></tr></thead>
      <tbody>${list.map((p) => `<tr>
        <td><div class="tx-desc"><span class="tx-ico" style="background:var(--accent-soft);color:var(--accent)">${icon('zap')}</span><div><b>${esc(p.name)}</b><small>${p.count} movimientos · ${p.active ? '<span style="color:var(--green)">activo</span>' : 'pausado'}</small></div></div></td>
        <td class="hide-m"><code>${esc(p.key_hint)}</code></td>
        <td class="hide-m muted">${esc(state.cat.cuentas.find((a) => a.id === p.account_id)?.name || 'Primera cuenta')}</td>
        <td class="hide-m muted">${p.last_used_at ? new Date(p.last_used_at.replace(' ', 'T') + 'Z').toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' }) : 'Nunca'}</td>
        <td class="r num amt-in">${money(p.total)}</td>
        <td class="r"><button class="btn sm ghost" data-act="projForm" data-id="${p.id}">${icon('edit')}</button></td></tr>`).join('')}</tbody></table></div>`
      : empty('plug', 'Aún no hay proyectos conectados', `<button class="btn dark" data-act="projForm">Conectar el primero</button>`)}</div>
    <div class="card">
      <div class="card-h"><div><h3>Cómo conectar un proyecto</h3><p>Desde el servidor de tu proyecto (no desde el navegador del cliente), cuando se confirme un pago:</p></div></div>
      <pre class="code">curl -X POST ${esc(endpoint)} \\
  -H "Authorization: Bearer fz_TU_CLAVE" \\
  -H "Content-Type: application/json" \\
  -d '{"monto": 150.50, "descripcion": "Orden #1001", "id_externo": "ord_1001"}'</pre>
      <pre class="code">// Node / JavaScript
await fetch('${esc(endpoint)}', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + process.env.FINANZAS_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ monto: pedido.total, moneda: 'USD', descripcion: 'Pedido ' + pedido.id, id_externo: pedido.id }),
});</pre>
      <div class="table-wrap" style="margin-top:14px"><table class="t"><thead><tr><th>Campo</th><th>Obligatorio</th><th>Descripción</th></tr></thead><tbody>
        <tr><td><code>monto</code></td><td>Sí</td><td>Número mayor que 0</td></tr>
        <tr><td><code>id_externo</code></td><td>Recomendado</td><td>ID del pago en tu sistema. Si llega dos veces, no se duplica.</td></tr>
        <tr><td><code>tipo</code></td><td>No</td><td><code>ingreso</code> (por defecto) o <code>gasto</code> (comisiones, reembolsos)</td></tr>
        <tr><td><code>moneda</code></td><td>No</td><td>Código ISO (USD, EUR, MXN…). Por defecto la de la cuenta destino.</td></tr>
        <tr><td><code>descripcion</code>, <code>fecha</code>, <code>categoria</code>, <code>cuenta</code></td><td>No</td><td>Fecha <code>YYYY-MM-DD</code>; categoría y cuenta por nombre.</td></tr>
      </tbody></table></div>
      <p class="muted" style="font-size:12.5px;margin:12px 0 0">Probar la clave: <code>GET ${esc(location.origin)}/api/v1/ping</code> · Anular un pago (reembolso): <code>DELETE /api/v1/movimientos/{id_externo}</code></p>
    </div>`;
  },

  async ajustes() {
    await loadCatalogs();
    const c = state.cat;
    const catTable = (k) => c.categorias.filter((x) => x.kind === k).map((x) => `<div class="cat-row" style="grid-template-columns:auto 1fr auto">
      <input type="color" value="${esc(x.color)}" data-catcolor="${x.id}" style="width:26px;height:26px;border:0;background:none;padding:0;cursor:pointer">
      <input class="input sm" value="${esc(x.name)}" data-catname="${x.id}" style="width:100%">
      <button class="btn sm ghost" data-act="delCat" data-id="${x.id}" aria-label="Eliminar">${icon('x')}</button></div>`).join('');
    const notif = 'Notification' in window ? Notification.permission : 'unsupported';
    return `
    <div class="page-head"><div><h1>Ajustes</h1><p>Monedas, categorías, seguridad y respaldo.</p></div></div>
    <div class="btn-row only-m" style="margin-bottom:16px">${NAV.filter(([k]) => !MOBILE_NAV.includes(k)).map(([k, l, ic]) => `<a class="btn" href="#/${k}">${icon(ic)} ${l}</a>`).join('')}</div>
    <div class="grid cols-3">
      <div class="card"><div class="card-h"><div><h3>Monedas y tipo de cambio</h3><p>Se actualizan solas cada día. Moneda base: <b>${esc(c.moneda)}</b>.</p></div>
        <button class="btn sm" data-act="fxUpdate">${icon('refresh')} Actualizar</button></div>
        <div class="cat-list" style="margin:0;gap:14px">${c.monedas.map((m) => `<div class="cur-item">
          <div style="display:flex;gap:10px;align-items:baseline"><b>${esc(m.code)}</b>${m.code === c.moneda ? '<span class="badge violet">base</span>' : ''}</div>
          <div class="num" style="font-size:13px;margin:2px 0 6px">${m.code === 'USD' ? '<span class="muted">Referencia: 1 US$</span>' : rateLine(m)}</div>
          <div class="btn-row" style="align-items:center;font-size:12.5px">
            ${m.code === 'USD' ? '' : `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-fxauto="${esc(m.code)}" ${m.auto ? 'checked' : ''}> Automática${m.code === 'COP' ? ' (TRM)' : ''}</label>
            ${m.auto ? '' : `<input class="input sm num" data-fxmanual="${esc(m.code)}" value="${m.per_usd ?? ''}" inputmode="decimal" placeholder="1 US$ = ?" style="width:110px">`}`}
            ${m.code === c.moneda ? '' : `<button class="btn sm ghost" data-act="setBase" data-code="${esc(m.code)}">Usar como base</button>`}
            ${m.code === c.moneda || m.code === 'USD' ? '' : `<button class="btn sm ghost" data-act="delCur" data-code="${esc(m.code)}">Quitar</button>`}
          </div></div>`).join('')}</div>
        ${c.tasas_revision && !c.tasas_revision.ok ? `<p style="color:var(--red);font-size:12.5px">No se pudo actualizar: ${esc(c.tasas_revision.errores.join(' · '))}. Se usa la última tasa guardada.</p>` : ''}
        <form id="addCur" class="btn-row" style="margin-top:14px"><input class="input sm" name="code" placeholder="EUR" maxlength="3" style="width:80px;text-transform:uppercase" required><button class="btn sm dark">Agregar moneda</button></form>
      </div>
      <div class="card"><div class="card-h"><div><h3>Categorías de gasto</h3><p>Los límites se ponen en Presupuesto.</p></div><button class="btn sm" data-act="addCat" data-kind="gasto">${icon('plus')}</button></div>
        <div class="cat-list" style="margin:0">${catTable('gasto')}</div></div>
      <div class="card"><div class="card-h"><div><h3>Categorías de ingreso</h3></div><button class="btn sm" data-act="addCat" data-kind="ingreso">${icon('plus')}</button></div>
        <div class="cat-list" style="margin:0">${catTable('ingreso')}</div></div>
      <div class="card"><div class="card-h"><div><h3>Tu cuenta</h3><p>Sesión de ${esc(state.me.display_name)} (@${esc(state.me.username)})</p></div></div>
        <div class="btn-row"><button class="btn" data-act="changePass">Cambiar contraseña</button><button class="btn danger" data-act="logout">${icon('logout')} Cerrar sesión</button></div></div>
      <div class="card"><div class="card-h"><div><h3>Avisos</h3><p>Notificación en este dispositivo cuando entra un pago de un proyecto (con la app abierta).</p></div></div>
        ${notif === 'granted' ? '<span class="badge up">Activadas en este dispositivo</span>' : notif === 'unsupported' ? '<span class="muted">Este navegador no las soporta. En iPhone, instala la app en la pantalla de inicio.</span>' : `<button class="btn" data-act="enableNotif">${icon('bell')} Activar notificaciones</button>`}</div>
      <div class="card"><div class="card-h"><div><h3>Datos y respaldo</h3><p>Se hace una copia automática al día en <code>data/backups</code> (se guardan 30).</p></div></div>
        <a class="btn" href="/api/exportar.csv" download>${icon('download')} Exportar movimientos (CSV)</a></div>
    </div>`;
  },
};

/* ---------- formularios de entidades ---------- */
async function debtForm(id) {
  const d = id ? (await api('/api/deudas')).find((x) => x.id === +id) : {};
  openModal({
    title: id ? 'Editar deuda' : 'Nueva deuda',
    body: `<div class="form-grid">
      <div class="field full"><label>Nombre</label><input class="input" name="name" value="${esc(d.name || '')}" placeholder="Tarjeta Visa, préstamo auto…" required></div>
      <div class="field"><label>Acreedor</label><input class="input" name="lender" value="${esc(d.lender || '')}" placeholder="Banco, persona…"></div>
      <div class="field"><label>Moneda</label><select class="input" name="currency">${currencyOpts(d.currency)}</select></div>
      <div class="field"><label>Monto total de la deuda</label><input class="input num" name="original_amount" inputmode="decimal" value="${d.original_amount ?? ''}" required></div>
      <div class="field"><label>Pago mínimo mensual</label><input class="input num" name="min_payment" inputmode="decimal" value="${d.min_payment ?? ''}"></div>
      <div class="field"><label>Interés anual (%)</label><input class="input num" name="interest_rate" inputmode="decimal" value="${d.interest_rate ?? ''}"></div>
      <div class="field"><label>Día de pago</label><input class="input num" name="due_day" type="number" min="1" max="31" value="${d.due_day ?? ''}"></div>
      <div class="field full"><label>Notas</label><input class="input" name="notes" value="${esc(d.notes || '')}"></div>
      ${id ? `<label class="full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="closed" ${d.closed ? 'checked' : ''}> Marcar como cerrada</label>` : ''}
    </div>`,
    extra: id ? `<button type="button" class="btn danger ghost" id="delDebt">Eliminar</button>` : '',
    onSubmit: async (data) => {
      await api(id ? `/api/deudas/${id}` : '/api/deudas', { method: id ? 'PUT' : 'POST', body: data });
      await loadCatalogs(); toast('Deuda guardada'); refresh();
    },
    onOpen: (form, close) => $('#delDebt', form)?.addEventListener('click', async () => {
      if (!(await confirmDialog('Eliminar deuda', 'También se eliminarán sus pagos registrados (los saldos de las cuentas se recalcularán). No se puede deshacer.'))) return;
      await api(`/api/deudas/${id}`, { method: 'DELETE' }); close(); await loadCatalogs(); refresh();
    }),
  });
}

async function invForm(id) {
  const i = id ? (await api('/api/inversiones')).find((x) => x.id === +id) : {};
  openModal({
    title: id ? 'Editar inversión' : 'Nueva inversión',
    body: `<div class="form-grid">
      <div class="field full"><label>Nombre</label><input class="input" name="name" value="${esc(i.name || '')}" placeholder="ETF S&P 500, Bitcoin, terreno…" required></div>
      <div class="field"><label>Tipo</label><select class="input" name="kind">${opts(Object.entries(INV_KINDS), i.kind || 'otro')}</select></div>
      <div class="field"><label>Moneda</label><select class="input" name="currency">${currencyOpts(i.currency)}</select></div>
      <div class="field full"><label>Valor actual</label><input class="input num" name="current_value" inputmode="decimal" value="${i.current_value ?? ''}" placeholder="Lo que vale hoy"></div>
      <div class="field full"><label>Notas</label><input class="input" name="notes" value="${esc(i.notes || '')}"></div>
      ${id ? `<label class="full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="closed" ${i.closed ? 'checked' : ''}> Inversión cerrada / vendida</label>` : '<p class="full muted" style="margin:0;font-size:12.5px">Después usa “Aportar” para registrar el dinero que pones (sale de una cuenta).</p>'}
    </div>`,
    extra: id ? `<button type="button" class="btn danger ghost" id="delInv">Eliminar</button>` : '',
    onSubmit: async (data) => {
      await api(id ? `/api/inversiones/${id}` : '/api/inversiones', { method: id ? 'PUT' : 'POST', body: data });
      await loadCatalogs(); toast('Inversión guardada'); refresh();
    },
    onOpen: (form, close) => $('#delInv', form)?.addEventListener('click', async () => {
      if (!(await confirmDialog('Eliminar inversión', 'También se eliminarán sus aportes y retiros registrados. No se puede deshacer.'))) return;
      await api(`/api/inversiones/${id}`, { method: 'DELETE' }); close(); await loadCatalogs(); refresh();
    }),
  });
}

function accForm(id) {
  const a = id ? state.cat.cuentas.find((x) => x.id === +id) : {};
  openModal({
    title: id ? 'Editar cuenta' : 'Nueva cuenta',
    body: `<div class="form-grid">
      <div class="field full"><label>Nombre</label><input class="input" name="name" value="${esc(a.name || '')}" placeholder="BBVA nómina, Efectivo, Nu…" required></div>
      <div class="field"><label>Tipo</label><select class="input" name="kind">${opts(Object.entries(ACCOUNT_KINDS), a.kind || 'banco')}</select></div>
      <div class="field"><label>Moneda</label><select class="input" name="currency">${currencyOpts(a.currency)}</select></div>
      <div class="field"><label>Saldo inicial</label><input class="input num" name="initial_balance" inputmode="decimal" value="${a.initial_balance ?? 0}"></div>
      <div class="field"><label>De quién es</label><select class="input" name="owner">${ownerOpts(a.owner || 'compartida')}</select></div>
      <div class="field"><label>Color</label><input type="color" class="input" name="color" value="${esc(a.color || '#7c5cff')}" style="height:42px;padding:4px"></div>
      ${id ? `<label class="full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="archived" ${a.archived ? 'checked' : ''}> Archivar (ocultar de los formularios)</label>` : ''}
    </div>`,
    extra: id ? `<button type="button" class="btn danger ghost" id="delAcc">Eliminar</button>` : '',
    onSubmit: async (data) => {
      await api(id ? `/api/cuentas/${id}` : '/api/cuentas', { method: id ? 'PUT' : 'POST', body: data });
      await loadCatalogs(); toast('Cuenta guardada'); refresh();
    },
    onOpen: (form, close) => $('#delAcc', form)?.addEventListener('click', async () => {
      if (!(await confirmDialog('Eliminar cuenta', 'Solo se puede eliminar una cuenta sin movimientos.'))) return;
      try { await api(`/api/cuentas/${id}`, { method: 'DELETE' }); close(); await loadCatalogs(); refresh(); } catch (e) { toast(e.message, 'error'); }
    }),
  });
}

async function projForm(id) {
  const p = id ? (await api('/api/proyectos')).find((x) => x.id === +id) : {};
  const ingresoCats = state.cat.categorias.filter((c) => c.kind === 'ingreso').map((c) => [c.id, c.name]);
  openModal({
    title: id ? 'Editar proyecto' : 'Conectar proyecto',
    body: `<div class="form-grid">
      <div class="field full"><label>Nombre del proyecto</label><input class="input" name="name" value="${esc(p.name || '')}" placeholder="Mi tienda, App de reservas…" required></div>
      <div class="field"><label>Los pagos entran a</label><select class="input" name="account_id">${accountOpts(p.account_id, 'Primera cuenta')}</select></div>
      <div class="field"><label>Categoría</label><select class="input" name="category_id">${opts(ingresoCats, p.category_id ?? ingresoCats.find((c) => c[1] === 'Proyectos')?.[0], 'Proyectos')}</select></div>
      ${id ? `<label class="full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Activo (si lo pausas, su clave deja de funcionar)</label>` : ''}
    </div>`,
    submit: id ? 'Guardar' : 'Crear y ver clave',
    extra: id ? `<div class="btn-row"><button type="button" class="btn ghost" id="rotKey">Nueva clave</button><button type="button" class="btn danger ghost" id="delProj">Eliminar</button></div>` : '',
    onSubmit: async (data) => {
      if (id) { await api(`/api/proyectos/${id}`, { method: 'PUT', body: data }); toast('Proyecto guardado'); }
      else { const r = await api('/api/proyectos', { method: 'POST', body: data }); showKey(data.name, r.clave); }
      await loadCatalogs(); refresh();
    },
    onOpen: (form, close) => {
      $('#rotKey', form)?.addEventListener('click', async () => {
        if (!(await confirmDialog('Generar nueva clave', 'La clave actual dejará de funcionar de inmediato. Tendrás que actualizarla en el proyecto.', 'Generar'))) return;
        const r = await api(`/api/proyectos/${id}/rotar`, { method: 'POST' }); close(); showKey(p.name, r.clave); refresh();
      });
      $('#delProj', form)?.addEventListener('click', async () => {
        if (!(await confirmDialog('Eliminar proyecto', 'Su clave dejará de funcionar. Los movimientos que ya registró se conservan.'))) return;
        await api(`/api/proyectos/${id}`, { method: 'DELETE' }); close(); await loadCatalogs(); refresh();
      });
    },
  });
}
function showKey(name, key) {
  const { form } = openModal({
    title: `Clave de ${esc(name)}`,
    body: `<p class="muted" style="margin-top:0">Cópiala ahora: por seguridad <b>no se volverá a mostrar</b>. Guárdala como variable de entorno del proyecto (ej. <code>FINANZAS_KEY</code>).</p>
      <div class="key-box"><code style="flex:1">${esc(key)}</code><button type="button" class="btn sm dark" id="cpKey">${icon('copy')} Copiar</button></div>`,
    submit: 'Listo', onSubmit: () => {},
  });
  $('#cpKey', form).addEventListener('click', async () => { await navigator.clipboard?.writeText(key); toast('Clave copiada'); });
}

/* ---------- acciones (delegación de eventos) ---------- */
const actions = {
  newTx: (el) => txModal({ kind: el.dataset.kind }),
  accTx: (el) => txModal({ kind: 'gasto', account_id: +el.dataset.id }),
  async editTx(el) {
    txModal(await api(`/api/movimientos/${el.dataset.id}`));
  },
  mes(el) { state.mes = shiftMonth(state.mes, +el.dataset.d); refresh(); },
  goAccount(el) { state.filtros = { ...state.filtros, cuenta: el.dataset.id }; location.hash = '#/movimientos'; },
  filterDebt() { state.filtros = { ...state.filtros, tipo: 'pago_deuda' }; },
  debtForm: (el) => debtForm(el.dataset.id),
  payDebt: (el) => txModal({ kind: 'pago_deuda', debt_id: +el.dataset.id, amount: el.dataset.amt || '' }),
  invForm: (el) => invForm(el.dataset.id),
  invTx: (el) => txModal({ kind: el.dataset.kind, investment_id: +el.dataset.id }),
  async invValue(el) {
    const i = (await api('/api/inversiones')).find((x) => x.id === +el.dataset.id);
    openModal({
      title: `Valor actual de ${esc(i.name)}`,
      body: `<div class="field"><label>¿Cuánto vale hoy? (${esc(i.currency)})</label><input class="input amount-input num" name="current_value" inputmode="decimal" value="${i.current_value}"></div>`,
      onSubmit: async (d) => { await api(`/api/inversiones/${i.id}`, { method: 'PUT', body: d }); toast('Valor actualizado'); refresh(); },
    });
  },
  accForm: (el) => accForm(el.dataset.id),
  projForm: (el) => projForm(el.dataset.id),
  addCat(el) {
    openModal({
      title: `Nueva categoría de ${el.dataset.kind}`,
      body: `<div class="form-grid"><div class="field"><label>Nombre</label><input class="input" name="name" required></div><div class="field"><label>Color</label><input type="color" class="input" name="color" value="#8b2cf5" style="height:42px;padding:4px"></div></div>`,
      onSubmit: async (d) => { await api('/api/categorias', { method: 'POST', body: { ...d, kind: el.dataset.kind } }); await loadCatalogs(); refresh(); },
    });
  },
  async delCat(el) {
    if (!(await confirmDialog('Eliminar categoría', 'Los movimientos de esta categoría quedarán “Sin categoría”.'))) return;
    await api(`/api/categorias/${el.dataset.id}`, { method: 'DELETE' }); await loadCatalogs(); refresh();
  },
  async setBase(el) {
    if (!(await confirmDialog('Cambiar moneda base', `Todos los totales y presupuestos se mostrarán en ${esc(el.dataset.code)} usando las tasas actuales.`, 'Cambiar'))) return;
    await api('/api/ajustes/moneda-base', { method: 'PUT', body: { code: el.dataset.code } }); await loadCatalogs(); refresh();
  },
  changePass() {
    openModal({
      title: 'Cambiar contraseña',
      body: `<div class="form-grid"><div class="field full"><label>Contraseña actual</label><input class="input" type="password" name="actual" autocomplete="current-password" required></div>
        <div class="field full"><label>Nueva contraseña (mín. 10 caracteres)</label><input class="input" type="password" name="nueva" autocomplete="new-password" minlength="10" required></div></div>`,
      onSubmit: async (d) => { await api('/api/clave', { method: 'POST', body: d }); toast('Contraseña actualizada'); },
    });
  },
  async logout() { await api('/api/logout', { method: 'POST' }).catch(() => {}); state.me = null; stream?.close(); renderLogin(); },
  async enableNotif() { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Notificaciones activadas' : 'No se activaron'); refresh(); },
  moneda(el) {
    state.moneda = el.dataset.code; localStorage.setItem('fz-moneda', state.moneda);
    renderCurSwitch(); refresh();
  },
  async fxUpdate() {
    const r = await api('/api/monedas/actualizar', { method: 'POST' });
    toast(r.ok ? 'Tipos de cambio actualizados' : `No se pudo: ${esc(r.errores.join(' · '))}`, r.ok ? '' : 'error');
    await loadCatalogs(); refresh();
  },
  async delCur(el) {
    if (!(await confirmDialog('Quitar moneda', `Se quitará ${esc(el.dataset.code)} de la lista (solo si nada la usa).`, 'Quitar'))) return;
    await api(`/api/monedas/${el.dataset.code}`, { method: 'DELETE' }); await loadCatalogs(); renderCurSwitch(); refresh();
  },
  theme() {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t; localStorage.setItem('fz-tema', t);
    $('[data-act=theme]').innerHTML = icon(t === 'dark' ? 'sun' : 'moon');
  },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !actions[el.dataset.act]) return;
  if (el.tagName === 'BUTTON' || el.dataset.act !== 'filterDebt') e.preventDefault();
  Promise.resolve(actions[el.dataset.act](el)).catch((err) => toast(err.message, 'error'));
});
// filtros de movimientos y edición en línea
let qTimer;
document.addEventListener('input', (e) => {
  const f = e.target.dataset.filter;
  if (f === 'q') { clearTimeout(qTimer); qTimer = setTimeout(() => { state.filtros.q = e.target.value; refresh().then(() => { const i = $('[data-filter=q]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 350); }
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  try {
    if (t.dataset.filter && t.dataset.filter !== 'q') { state.filtros[t.dataset.filter] = t.value; refresh(); }
    else if (t.dataset.budget) { await api(`/api/categorias/${t.dataset.budget}`, { method: 'PUT', body: { budget: t.value || 0 } }); await loadCatalogs(); toast('Límite guardado'); refresh(); }
    else if (t.dataset.catname) { await api(`/api/categorias/${t.dataset.catname}`, { method: 'PUT', body: { name: t.value } }); await loadCatalogs(); toast('Categoría renombrada'); }
    else if (t.dataset.catcolor) { await api(`/api/categorias/${t.dataset.catcolor}`, { method: 'PUT', body: { color: t.value } }); await loadCatalogs(); }
    else if (t.dataset.fxauto) { await api('/api/monedas', { method: 'PUT', body: { code: t.dataset.fxauto, auto: t.checked } }); await loadCatalogs(); toast(t.checked ? 'Tasa automática activada' : 'Ahora puedes escribir la tasa a mano'); refresh(); }
    else if (t.dataset.fxmanual) { await api('/api/monedas', { method: 'PUT', body: { code: t.dataset.fxmanual, per_usd: t.value } }); await loadCatalogs(); toast('Tasa guardada'); refresh(); }
  } catch (err) { toast(err.message, 'error'); }
});
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'addCur') return;
  e.preventDefault();
  try { await api('/api/monedas', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); await loadCatalogs(); renderCurSwitch(); toast('Moneda agregada'); refresh(); }
  catch (err) { toast(err.message, 'error'); }
});

/* ---------- shell y render ---------- */
function renderShell() {
  const ini = state.me.display_name.slice(0, 1).toUpperCase();
  const dark = document.documentElement.dataset.theme === 'dark';
  $('#app').innerHTML = `<div class="shell">
    <nav class="rail"><div class="logo"></div>
      ${NAV.map(([k, l, ic]) => `<a href="#/${k}" data-nav="${k}" data-tip="${l}" aria-label="${l}">${icon(ic)}</a>`).join('')}
      <span class="sep"></span><button data-act="logout" aria-label="Cerrar sesión">${icon('logout')}</button></nav>
    <div class="main">
      <header class="topbar">
        <div class="brand"><span class="logo"></span><span class="brand-t"><b>ARCHIKIKE</b><small>FINANCE</small></span></div>
        <nav class="pills">${NAV.slice(0, 7).map(([k, l]) => `<a href="#/${k}" data-nav="${k}">${l}</a>`).join('')}</nav>
        <div class="top-actions">
          <div class="cur-switch" id="curSwitch"></div>
          <span class="icon-btn" title="Tiempo real" id="live">${icon('zap')}<span class="live-dot"></span></span>
          <button class="icon-btn" data-act="theme" aria-label="Cambiar tema">${icon(dark ? 'sun' : 'moon')}</button>
          <a class="user-chip" href="#/ajustes"><span class="avatar">${esc(ini)}</span><span class="uc-text"><b>${esc(state.me.display_name)}</b><small>@${esc(state.me.username)}</small></span></a>
        </div>
      </header>
      <main class="page" id="page"></main>
    </div>
    <nav class="tabbar">${MOBILE_NAV.map((k) => { const [, l, ic] = NAV.find((n) => n[0] === k); return `<a href="#/${k}" data-nav="${k}">${icon(ic)}${l}</a>`; }).join('')}</nav>
    <button class="fab" data-act="newTx" data-kind="gasto" aria-label="Nuevo movimiento">${icon('plus')}</button>
  </div>`;
}

function renderCurSwitch() {
  const el = $('#curSwitch'); if (!el) return;
  el.innerHTML = state.cat.monedas.length > 1 ? state.cat.monedas.map((m) =>
    `<button data-act="moneda" data-code="${esc(m.code)}" class="${m.code === state.moneda ? 'on' : ''}" title="Ver totales en ${esc(m.code)}">${esc(m.code)}</button>`).join('') : '';
}

let rendering = 0;
async function refresh() {
  if (!state.me) return;
  if (!$('#page')) renderShell();
  const view = pages[currentView()] ? currentView() : 'resumen';
  $$('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === view));
  renderCurSwitch();
  const id = ++rendering;
  try {
    const html = await pages[view]();
    if (id !== rendering) return;
    const y = scrollY;
    $('#page').innerHTML = html;
    scrollTo(0, y);
  } catch (e) { if (state.me) $('#page').innerHTML = `<div class="card">${empty('x', esc(e.message))}</div>`; }
}
window.addEventListener('hashchange', () => { scrollTo(0, 0); refresh(); });

/* ---------- tiempo real ---------- */
let stream, refreshTimer;
function connectStream() {
  stream?.close();
  stream = new EventSource('/api/stream');
  stream.onopen = () => $('#live .live-dot')?.classList.add('on');
  stream.onerror = () => $('#live .live-dot')?.classList.remove('on');
  stream.onmessage = (e) => {
    const ev = JSON.parse(e.data);
    if (ev.origen === 'proyecto') {
      const msg = `${ev.kind === 'ingreso' ? '💰 Nuevo ingreso' : 'Nuevo gasto'} de <b>${esc(ev.proyecto)}</b>: ${money(ev.monto, ev.moneda)}`;
      toast(msg, ev.kind === 'ingreso' ? 'money' : '');
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(ev.kind === 'ingreso' ? 'Nuevo ingreso' : 'Nuevo gasto', { body: `${ev.proyecto}: ${money(ev.monto, ev.moneda)}`, icon: '/icon-192.png' });
      }
    }
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async () => { if (['cuentas', 'deudas', 'inversiones', 'proyectos', 'categorias', 'monedas'].includes(ev.que)) await loadCatalogs(); refresh(); }, 250);
  };
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.me) refresh(); });

/* ---------- login ---------- */
function renderLogin() {
  $('#app').innerHTML = `<div class="login"><form class="card" id="loginForm">
    <div class="login-hero"><img src="/logo-full.jpg" alt="Archikike Finance · Plan, Control, Crece" width="1114" height="400"></div><div class="login-body"><h1>Bienvenido</h1><p class="muted" style="margin:0 0 20px">Entra para ver las cuentas del hogar.</p>
    <div class="form-grid" style="grid-template-columns:1fr">
      <div class="field"><label>Usuario</label><input class="input" name="username" autocomplete="username" autocapitalize="none" required></div>
      <div class="field"><label>Contraseña</label><input class="input" type="password" name="password" autocomplete="current-password" required></div>
    </div><div class="err" style="margin:10px 0"></div>
    <button class="btn dark" style="width:100%">Entrar</button></div></form></div>`;
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      state.me = await api('/api/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      await start();
    } catch (err) { $('.err', e.target).textContent = err.message; }
  });
}

async function start() {
  await loadCatalogs();
  $('#app').innerHTML = '';
  renderShell();
  connectStream();
  await refresh();
}

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  try { state.me = await api('/api/me'); await start(); } catch { if (!state.me) renderLogin(); }
})();
