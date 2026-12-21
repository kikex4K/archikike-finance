// Gestión de usuarios desde la terminal (no hay registro público por seguridad).
//   npm run usuario -- crear ana "Ana"
//   npm run usuario -- clave ana
//   npm run usuario -- listar
//   npm run usuario -- borrar ana
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.js';
import { hashPassword } from '../lib/auth.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = openDb(process.env.DB_FILE || path.join(ROOT, 'data', 'finanzas.db'));
const [cmd, username, displayName] = process.argv.slice(2);

function askHidden(question) {
  if (process.env.FZ_PASSWORD) return Promise.resolve(process.env.FZ_PASSWORD);
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}
async function askPassword() {
  const p1 = await askHidden('Contraseña (mín. 10 caracteres): ');
  if (p1.length < 10) { console.error('Muy corta.'); process.exit(1); }
  if (!process.env.FZ_PASSWORD) {
    const p2 = await askHidden('Repite la contraseña: ');
    if (p1 !== p2) { console.error('No coinciden.'); process.exit(1); }
  }
  return p1;
}

switch (cmd) {
  case 'crear': {
    if (!username) { console.error('Uso: npm run usuario -- crear <usuario> "<Nombre>"'); process.exit(1); }
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) { console.error('Ese usuario ya existe.'); process.exit(1); }
    const hash = hashPassword(await askPassword());
    db.prepare('INSERT INTO users(username, display_name, pass_hash) VALUES (?,?,?)').run(username, displayName || username, hash);
    console.log(`✓ Usuario "${username}" creado.`);
    break;
  }
  case 'clave': {
    if (!db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) { console.error('No existe.'); process.exit(1); }
    db.prepare('UPDATE users SET pass_hash = ? WHERE username = ?').run(hashPassword(await askPassword()), username);
    db.prepare('DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = ?)').run(username);
    console.log('✓ Contraseña cambiada (se cerraron sus sesiones abiertas).');
    break;
  }
  case 'listar':
    console.table(db.prepare('SELECT id, username, display_name, created_at FROM users').all());
    break;
  case 'borrar':
    console.log(db.prepare('DELETE FROM users WHERE username = ?').run(username).changes ? '✓ Borrado.' : 'No existe.');
    break;
  default:
    console.log('Comandos: crear <usuario> "<Nombre>" | clave <usuario> | listar | borrar <usuario>');
}
db.close();
