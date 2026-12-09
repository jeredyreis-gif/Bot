import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-bot-test-'));
process.env.DATABASE_PATH = path.join(temp, 'test.sqlite');
const { db, backupDatabase } = await import('../src/database/index.js');
const { ensureUser, addXp, getRank } = await import('../src/database/models/users.js');
const { commands } = await import('../src/commands/index.js');
const { isGroupAdmin } = await import('../src/utils/permissions.js');
const { evaluateArithmetic } = await import('../src/utils/math.js');

test('migration is idempotent and user XP/rank are persisted', () => {
  ensureUser('test@s.whatsapp.net', 'Tester');
  addXp('test@s.whatsapp.net', 400);
  assert.deepEqual(getRank('test@s.whatsapp.net'), { xp: 400, level: 3, rank: 1 });
  assert.doesNotThrow(() => db.exec("INSERT INTO users(jid) VALUES ('another@s.whatsapp.net')"));
  assert.throws(() => db.prepare('INSERT INTO group_settings(group_jid) VALUES (?)').run('missing@g.us'));
});

test('command registry has unique identifiers and real handlers', () => {
  assert.ok(commands.size >= 10);
  for (const [name, command] of commands) {
    assert.equal(name, command.name);
    assert.equal(typeof command.execute, 'function');
  }
});

test('group admin permission checks require a group and an admin participant', async () => {
  const sock = { groupMetadata: async () => ({ participants: [{ id: 'admin@s.whatsapp.net', admin: 'admin' }] }) };
  assert.equal(await isGroupAdmin(sock, '123@g.us', 'admin@s.whatsapp.net'), true);
  assert.equal(await isGroupAdmin(sock, '123@g.us', 'member@s.whatsapp.net'), false);
  assert.equal(await isGroupAdmin(sock, 'user@s.whatsapp.net', 'admin@s.whatsapp.net'), false);
});

test('arithmetic parser handles precedence and rejects code or malformed expressions', () => {
  assert.equal(evaluateArithmetic('(12 + 4) * 3'), 48);
  assert.equal(evaluateArithmetic('-5 % 2'), -1);
  assert.throws(() => evaluateArithmetic('1/0'));
  assert.throws(() => evaluateArithmetic('1+process.exit()'));
  assert.throws(() => evaluateArithmetic('(1+2'));
});

test('SQLite backup produces a readable database file', async () => {
  const target = await backupDatabase(path.join(temp, 'backups'));
  assert.equal(fs.existsSync(target), true);
  const backup = (await import('better-sqlite3')).default;
  const copy = new backup(target, { readonly: true });
  assert.equal(copy.prepare('SELECT COUNT(*) AS count FROM users').get().count, 2);
  copy.close();
});

test.after(() => {
  db.close();
  fs.rmSync(temp, { recursive: true, force: true });
});
