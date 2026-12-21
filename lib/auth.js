import crypto from 'node:crypto';

const SESSION_DAYS = 30;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hashHex, 'hex');
  const got = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, got);
}

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = Date.now() + SESSION_DAYS * 86400_000;
  db.prepare('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES (?,?,?)').run(sha256(token), userId, expires);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  return { token, maxAge: SESSION_DAYS * 86400 };
}

export function userFromSession(db, token) {
  if (!token) return null;
  return db.prepare(`SELECT u.id, u.username, u.display_name FROM sessions s JOIN users u ON u.id = s.user_id
                     WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha256(token), Date.now()) || null;
}

export function destroySession(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
}

/** Limita intentos fallidos: 8 por IP cada 15 minutos. */
export function loginBlocked(db, ip) {
  const since = Date.now() - 15 * 60_000;
  db.prepare('DELETE FROM login_attempts WHERE at < ?').run(since);
  return db.prepare('SELECT COUNT(*) n FROM login_attempts WHERE ip = ?').get(ip).n >= 8;
}
export const recordFailedLogin = (db, ip) => db.prepare('INSERT INTO login_attempts(ip, at) VALUES (?,?)').run(ip, Date.now());

export function newApiKey() {
  const key = 'fz_' + crypto.randomBytes(24).toString('base64url');
  return { key, hash: sha256(key), hint: key.slice(0, 7) + '…' + key.slice(-4) };
}

export function projectFromKey(db, key) {
  if (!key || !key.startsWith('fz_')) return null;
  return db.prepare('SELECT * FROM projects WHERE key_hash = ? AND active = 1').get(sha256(key)) || null;
}
