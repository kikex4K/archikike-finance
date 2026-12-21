// Proyectos conectados desde la terminal. La clave se guarda directo en el llavero de macOS
// (nunca se muestra), con el nombre FINANZAS_KEY_<PROYECTO>.
//   npm run proyecto -- nuevo "Tienda online" [--cuenta "Bancolombia"] [--categoria "Ventas"]
//   npm run proyecto -- listar
//   npm run proyecto -- rotar tienda-online
//   npm run proyecto -- entorno tienda-online      (línea para cargar la clave al arrancar)
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.js';
import { newApiKey, sha256 } from '../lib/auth.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = openDb(process.env.DB_FILE || path.join(ROOT, 'data', 'finanzas.db'));
const GUIDE = path.join(ROOT, 'INTEGRACION.md');
const ACCOUNT = os.userInfo().username;
const HAS_KEYCHAIN = process.platform === 'darwin' && spawnSync('which', ['security']).status === 0;

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name) => { const i = args.indexOf(name); return i > 0 ? args[i + 1] : undefined; };
const positional = args.slice(1).filter((a, i, arr) => !a.startsWith('--') && !(i > 0 && arr[i - 1].startsWith('--')));

const die = (msg) => { console.error('✗ ' + msg); process.exit(1); };
const slugify = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'proyecto';
const serviceFor = (slug) => 'FINANZAS_KEY_' + slug.toUpperCase().replace(/-/g, '_');

/* ---------- llavero ---------- */
function keychainGet(service) {
  if (!HAS_KEYCHAIN) return null;
  const r = spawnSync('security', ['find-generic-password', '-a', ACCOUNT, '-s', service, '-w'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}
function keychainSet(service, secret) {
  // Se envía por stdin (modo interactivo de `security`) para que la clave no aparezca en la lista de procesos.
  const r = spawnSync('security', ['-i'], { input: `add-generic-password -U -a "${ACCOUNT}" -s "${service}" -w "${secret}"\n`, encoding: 'utf8' });
  if (r.status !== 0 || keychainGet(service) !== secret) throw new Error(`No pude guardar la clave en el llavero (${service}). ${r.stderr || ''}`.trim());
}
/** Entradas del llavero que guardan la clave vigente del proyecto (se compara por hash, sin mostrarla). */
function keychainEntriesFor(p) {
  const candidates = [serviceFor(p.slug), 'FINANZAS_KEY'];
  return candidates.filter((s) => { const v = keychainGet(s); return v && sha256(v) === p.key_hash; });
}

function findProject(ref) {
  if (!ref) die('Indica el proyecto (nombre o slug). Mira la lista con: npm run proyecto -- listar');
  return db.prepare('SELECT * FROM projects WHERE slug = ? OR name = ? COLLATE NOCASE').get(slugify(ref), ref)
    ?? db.prepare('SELECT * FROM projects WHERE slug = ?').get(ref)
    ?? die(`No existe el proyecto "${ref}".`);
}
const envLine = (service) => `export FINANZAS_KEY="$(security find-generic-password -a "$USER" -s ${service} -w)"`;

function storeKey(service, key) {
  if (HAS_KEYCHAIN) { keychainSet(service, key); return true; }
  console.log(`\n⚠ No hay llavero de macOS en este equipo. Guarda esta clave como variable de entorno FINANZAS_KEY`);
  console.log(`  (se muestra una sola vez): ${key}\n`);
  return false;
}

function agentMessage(p, service) {
  return `Este proyecto ("${p.name}") debe reportar su dinero al dashboard Archikike Finance.
Lee ${GUIDE} y sigue esas instrucciones.
- La clave del dashboard está en el llavero de macOS con el nombre ${service}. Cárgala al arrancar con:
  ${envLine(service)}
- En el código usa solo la variable de entorno FINANZAS_KEY (y FINANZAS_URL=http://localhost:4300). Nunca escribas la clave en archivos ni logs.
- No modifiques nada en la carpeta del dashboard.`;
}

switch (cmd) {
  case 'nuevo': {
    const name = (positional[0] || '').trim().slice(0, 80);
    if (!name) die('Uso: npm run proyecto -- nuevo "Nombre del proyecto" [--cuenta "Cuenta"] [--categoria "Categoría"]');
    if (db.prepare('SELECT 1 FROM projects WHERE name = ? COLLATE NOCASE').get(name)) die(`Ya existe un proyecto llamado "${name}". Para una clave nueva usa: npm run proyecto -- rotar "${name}"`);
    let accountId = null, categoryId = null;
    if (opt('--cuenta')) accountId = db.prepare('SELECT id FROM accounts WHERE name = ? COLLATE NOCASE').get(opt('--cuenta'))?.id ?? die(`No existe la cuenta "${opt('--cuenta')}".`);
    if (opt('--categoria')) categoryId = db.prepare("SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND kind = 'ingreso'").get(opt('--categoria'))?.id ?? die(`No existe la categoría de ingreso "${opt('--categoria')}".`);
    let slug = slugify(name), n = 1;
    while (db.prepare('SELECT 1 FROM projects WHERE slug = ?').get(slug)) slug = `${slugify(name)}-${++n}`;
    const service = serviceFor(slug);
    if (keychainGet(service)) die(`El llavero ya tiene una entrada ${service}. Bórrala o elige otro nombre.`);

    const k = newApiKey();
    const r = db.prepare('INSERT INTO projects(name, slug, key_hash, key_hint, account_id, category_id) VALUES (?,?,?,?,?,?)')
      .run(name, slug, k.hash, k.hint, accountId, categoryId);
    const p = db.prepare('SELECT * FROM projects WHERE id = ?').get(Number(r.lastInsertRowid));
    try { storeKey(service, k.key); } catch (e) { db.prepare('DELETE FROM projects WHERE id = ?').run(p.id); die(e.message + ' No se creó el proyecto.'); }

    console.log(`✓ Proyecto "${name}" creado (slug: ${slug}).`);
    if (HAS_KEYCHAIN) console.log(`✓ Clave guardada en el llavero como ${service} (no se muestra).`);
    console.log('\n──────── Mensaje para el agente de este proyecto ────────\n');
    console.log(agentMessage(p, service));
    console.log('\n─────────────────────────────────────────────────────────');
    break;
  }
  case 'rotar': {
    const p = findProject(positional[0]);
    const service = keychainEntriesFor(p)[0] || serviceFor(p.slug);
    const k = newApiKey();
    try { storeKey(service, k.key); } catch (e) { die(e.message + ' La clave anterior sigue vigente.'); }
    db.prepare('UPDATE projects SET key_hash=?, key_hint=? WHERE id=?').run(k.hash, k.hint, p.id);
    console.log(`✓ Clave de "${p.name}" cambiada. La anterior ya no funciona.`);
    if (HAS_KEYCHAIN) console.log(`✓ Guardada en el llavero como ${service}. Reinicia ese proyecto para que la tome.`);
    break;
  }
  case 'entorno': {
    const p = findProject(positional[0]);
    const service = keychainEntriesFor(p)[0];
    if (!service) die(`Ninguna entrada del llavero tiene la clave vigente de "${p.name}". Genera una con: npm run proyecto -- rotar "${p.name}"`);
    console.log(envLine(service));
    break;
  }
  case 'listar': {
    const rows = db.prepare('SELECT * FROM projects ORDER BY created_at').all();
    if (!rows.length) { console.log('No hay proyectos todavía.'); break; }
    for (const p of rows) {
      const entries = keychainEntriesFor(p);
      const kc = !HAS_KEYCHAIN ? '' : entries.length ? `llavero: ${entries.join(', ')}` : 'llavero: ✗ sin clave vigente';
      console.log(`${p.active ? '●' : '○'} ${p.name.padEnd(24)} slug: ${p.slug.padEnd(20)} ${kc}`);
    }
    break;
  }
  default:
    console.log(`Uso:
  npm run proyecto -- nuevo "Nombre" [--cuenta "Cuenta"] [--categoria "Categoría"]
  npm run proyecto -- listar
  npm run proyecto -- rotar <proyecto>
  npm run proyecto -- entorno <proyecto>`);
}
