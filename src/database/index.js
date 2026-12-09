import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

const filename = process.env.DATABASE_PATH || './data/bot.sqlite';
fs.mkdirSync(path.dirname(filename), { recursive: true });
export const db = new Database(filename);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

export function migrate() {
  const migration = fs.readFileSync(new URL('./migrations/001_initial.sql', import.meta.url), 'utf8');
  if (db.pragma('user_version', { simple: true }) >= 1) return;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(migration);
    db.pragma('user_version = 1');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
migrate();

export function backupDatabase(directory = process.env.BACKUP_DIR || './src/database/backups') {
  fs.mkdirSync(directory, { recursive: true });
  const target = path.join(directory, `bot-${new Date().toISOString().replaceAll(':', '-')}.sqlite`);
  return db.backup(target).then(() => target);
}
