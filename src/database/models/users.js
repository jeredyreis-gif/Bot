import { db } from '../index.js';

const upsert = db.prepare(`INSERT INTO users(jid, name) VALUES (?, ?)
  ON CONFLICT(jid) DO UPDATE SET name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE users.name END`);
export function ensureUser(jid, name = '') {
  upsert.run(jid, name);
  return db.prepare('SELECT * FROM users WHERE jid = ?').get(jid);
}
export function addXp(jid, amount) {
  db.prepare('UPDATE users SET xp = xp + ? WHERE jid = ?').run(amount, jid);
  return db.prepare('SELECT xp, CAST(sqrt(xp / 100.0) AS INTEGER) + 1 AS level FROM users WHERE jid = ?').get(jid);
}
export function getRank(jid) {
  const user = db.prepare('SELECT xp FROM users WHERE jid = ?').get(jid);
  if (!user) return null;
  const rank = db.prepare('SELECT COUNT(*) + 1 AS rank FROM users WHERE xp > ?').get(user.xp).rank;
  return { ...user, level: Math.floor(Math.sqrt(user.xp / 100)) + 1, rank };
}
