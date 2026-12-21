import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS currencies (
  code TEXT PRIMARY KEY,
  rate REAL NOT NULL DEFAULT 1,          -- (obsoleto, ya no se usa: ver fx_rates)
  auto INTEGER NOT NULL DEFAULT 1        -- 1 = la tasa se actualiza sola cada día
);
CREATE TABLE IF NOT EXISTS fx_rates (
  code TEXT NOT NULL,
  date TEXT NOT NULL,                    -- YYYY-MM-DD desde el que rige
  per_usd REAL NOT NULL CHECK (per_usd > 0), -- unidades de esta moneda por 1 USD
  source TEXT NOT NULL DEFAULT 'manual', -- trm | mercado | manual
  PRIMARY KEY (code, date)
);
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'banco',     -- banco | efectivo | tarjeta | ahorro | digital
  currency TEXT NOT NULL,
  initial_balance REAL NOT NULL DEFAULT 0,
  owner TEXT NOT NULL DEFAULT 'compartida',
  color TEXT NOT NULL DEFAULT '#7c5cff',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,                     -- ingreso | gasto
  color TEXT NOT NULL DEFAULT '#7c5cff',
  budget REAL NOT NULL DEFAULT 0,         -- límite mensual en moneda base (solo gastos)
  UNIQUE(name, kind)
);
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  key_hash TEXT NOT NULL,
  key_hint TEXT NOT NULL,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  active INTEGER NOT NULL DEFAULT 1,
  last_used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS debts (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  lender TEXT NOT NULL DEFAULT '',
  original_amount REAL NOT NULL,
  currency TEXT NOT NULL,
  interest_rate REAL NOT NULL DEFAULT 0,
  min_payment REAL NOT NULL DEFAULT 0,
  due_day INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  closed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS investments (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'otro',      -- acciones | cripto | fondo | inmueble | plazo_fijo | negocio | otro
  currency TEXT NOT NULL,
  current_value REAL NOT NULL DEFAULT 0,
  value_updated_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  closed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- kind: ingreso | gasto | transferencia | aporte (a inversión) | pago_deuda | retiro (de inversión)
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  amount REAL NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL,
  date TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  to_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  to_amount REAL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  debt_id INTEGER REFERENCES debts(id) ON DELETE CASCADE,
  investment_id INTEGER REFERENCES investments(id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  external_id TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(project_id, external_id)
);
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(account_id);
CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL);
`;

const DEFAULT_CATEGORIES = [
  ['Salario', 'ingreso', '#7c5cff'], ['Proyectos', 'ingreso', '#22c55e'], ['Ventas', 'ingreso', '#0ea5e9'],
  ['Intereses', 'ingreso', '#f59e0b'], ['Otros ingresos', 'ingreso', '#94a3b8'],
  ['Vivienda', 'gasto', '#7c5cff'], ['Supermercado', 'gasto', '#22c55e'], ['Servicios', 'gasto', '#0ea5e9'],
  ['Transporte', 'gasto', '#f59e0b'], ['Comida fuera', 'gasto', '#ef4444'], ['Salud', 'gasto', '#14b8a6'],
  ['Educación', 'gasto', '#6366f1'], ['Suscripciones', 'gasto', '#ec4899'], ['Ocio', 'gasto', '#f97316'],
  ['Ropa', 'gasto', '#a855f7'], ['Hogar', 'gasto', '#84cc16'], ['Otros gastos', 'gasto', '#94a3b8'],
];

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  db.exec(SCHEMA);
  migrate(db);
  seed(db);
  return db;
}

function migrate(db) {
  const cols = db.prepare('PRAGMA table_info(currencies)').all().map((c) => c.name);
  if (!cols.includes('auto')) db.exec('ALTER TABLE currencies ADD COLUMN auto INTEGER NOT NULL DEFAULT 1');
}

function seed(db) {
  const has = db.prepare("SELECT value FROM settings WHERE key='base_currency'").get();
  if (has) return;
  const base = process.env.MONEDA_BASE || 'USD';
  tx(db, () => {
    db.prepare("INSERT INTO settings(key,value) VALUES ('base_currency', ?)").run(base);
    for (const c of new Set([base, 'USD', 'COP'])) db.prepare('INSERT OR IGNORE INTO currencies(code) VALUES (?)').run(c);
    const ins = db.prepare('INSERT INTO categories(name, kind, color) VALUES (?,?,?)');
    for (const c of DEFAULT_CATEGORIES) ins.run(...c);
    db.prepare("INSERT INTO accounts(name, kind, currency, owner, color) VALUES ('Cuenta principal','banco',?, 'compartida', '#7c5cff')").run(base);
    db.prepare("INSERT INTO accounts(name, kind, currency, owner, color) VALUES ('Efectivo','efectivo',?, 'compartida', '#22c55e')").run(base);
  });
}

export function tx(db, fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

/** Copia de seguridad diaria en data/backups (conserva las últimas 30). */
export function backup(db, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const name = `finanzas-${new Date().toISOString().slice(0, 10)}.db`;
  const target = path.join(dir, name);
  if (fs.existsSync(target)) return;
  db.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
  const files = fs.readdirSync(dir).filter(f => f.startsWith('finanzas-')).sort();
  for (const f of files.slice(0, Math.max(0, files.length - 30))) fs.rmSync(path.join(dir, f));
}
