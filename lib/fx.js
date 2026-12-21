// Tipos de cambio: historial diario y conversión por fecha.
// Se guarda cuántas unidades de cada moneda vale 1 USD (per_usd), por día.
//   COP → TRM oficial de Colombia (datos.gov.co), con historial.
//   Otras → open.er-api.com (tasa del día).

const TRM_URL = 'https://www.datos.gov.co/resource/32sa-8pi3.json';
const ER_URL = 'https://open.er-api.com/v6/latest/USD';
const today = () => new Date().toLocaleDateString('sv');

export function createFx(db) {
  let cache = null; // Map code -> [[date, per_usd], ...] ordenado por fecha

  function load() {
    cache = new Map();
    for (const r of db.prepare('SELECT code, date, per_usd FROM fx_rates ORDER BY code, date').all()) {
      if (!cache.has(r.code)) cache.set(r.code, []);
      cache.get(r.code).push([r.date, r.per_usd]);
    }
  }
  const invalidate = () => { cache = null; };

  /** Unidades de `code` por 1 USD en `date` (o la más reciente). null si no hay ninguna tasa. */
  function perUsd(code, date) {
    if (code === 'USD') return 1;
    if (!cache) load();
    const list = cache.get(code);
    if (!list || !list.length) return null;
    if (!date) return list[list.length - 1][1];
    let lo = 0, hi = list.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (list[mid][0] <= date) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return list[ans === -1 ? 0 : ans][1];
  }

  /** Cuántas unidades de `to` vale 1 unidad de `from` en `date`. */
  function rate(from, to, date) {
    if (!from || !to || from === to) return 1;
    const f = perUsd(from, date), t = perUsd(to, date);
    return f && t ? t / f : 1;
  }

  // Disponible dentro de SQL: fx(desde, hacia, fecha)
  db.function('fx', { deterministic: false }, (from, to, date) => rate(from, to, date ? String(date).slice(0, 10) : null));

  const upsert = db.prepare(`INSERT INTO fx_rates(code, date, per_usd, source) VALUES (?,?,?,?)
    ON CONFLICT(code, date) DO UPDATE SET per_usd = excluded.per_usd, source = excluded.source`);

  function setManual(code, perUsdValue, date = today()) {
    upsert.run(code, date, perUsdValue, 'manual');
    invalidate();
  }

  async function fetchJson(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res.json();
  }

  async function updateTrm() {
    const last = db.prepare("SELECT MAX(date) d FROM fx_rates WHERE code='COP' AND source='trm'").get().d;
    const since = last || new Date(Date.now() - 400 * 86400_000).toLocaleDateString('sv');
    const qs = new URLSearchParams({ $where: `vigenciadesde >= '${since}T00:00:00'`, $order: 'vigenciadesde ASC', $limit: '5000' });
    const rows = await fetchJson(`${TRM_URL}?${qs}`);
    let n = 0;
    for (const r of rows) {
      const v = Number(r.valor), d = String(r.vigenciadesde || '').slice(0, 10);
      if (v > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d)) { upsert.run('COP', d, v, 'trm'); n++; }
    }
    return n;
  }

  async function updateOthers(codes) {
    if (!codes.length) return 0;
    const data = await fetchJson(ER_URL);
    if (data.result !== 'success') throw new Error('Respuesta inválida de open.er-api.com');
    let n = 0;
    for (const c of codes) {
      const v = Number(data.rates?.[c]);
      if (v > 0) { upsert.run(c, today(), v, 'mercado'); n++; }
    }
    return n;
  }

  /** Descarga las tasas de las monedas en automático. Devuelve resumen; nunca lanza. */
  async function update() {
    const codes = db.prepare("SELECT code FROM currencies WHERE auto = 1 AND code <> 'USD'").all().map((r) => r.code);
    const out = { ok: true, errores: [], actualizadas: 0 };
    const others = codes.filter((c) => c !== 'COP');
    if (codes.includes('COP')) {
      try { out.actualizadas += await updateTrm(); }
      catch (e) { out.errores.push(`TRM: ${e.message}`); others.push('COP'); } // respaldo: mercado
    }
    try { out.actualizadas += await updateOthers(others); }
    catch (e) { out.errores.push(`Mercado: ${e.message}`); }
    out.ok = out.errores.length === 0;
    db.prepare("INSERT INTO settings(key, value) VALUES ('fx_last_check', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(JSON.stringify({ at: new Date().toISOString(), ok: out.ok, errores: out.errores }));
    invalidate();
    return out;
  }

  /** Última tasa conocida de cada moneda. */
  function latest(code) {
    if (code === 'USD') return { per_usd: 1, date: null, source: 'base' };
    return db.prepare('SELECT per_usd, date, source FROM fx_rates WHERE code = ? ORDER BY date DESC LIMIT 1').get(code) || null;
  }

  return { rate, perUsd, update, setManual, latest, invalidate };
}
