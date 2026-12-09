import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-dashboard-test-'));
process.env.DATABASE_PATH = path.join(temp, 'dashboard.sqlite');
process.env.DASHBOARD_USERNAME = 'test-admin';
process.env.DASHBOARD_PASSWORD = 'a-long-dashboard-test-password';
process.env.DASHBOARD_SECRET = 'test-secret-with-more-than-thirty-two-characters';
process.env.HOST = '127.0.0.1';
process.env.PORT = '0';
process.env.BACKUP_DIR = path.join(temp, 'backups');
process.env.LOG_FILE = path.join(temp, 'dashboard.log');

const { startDashboard } = await import('../src/services/dashboard.js');
const { db } = await import('../src/database/index.js');
const server = startDashboard({ getStatus: () => ({ connected: false, qr: null, pairingCode: null }) });
await new Promise((resolve) => server.once('listening', resolve));
const url = `http://127.0.0.1:${server.address().port}`;

test('dashboard requires auth, login creates a CSRF-protected session', async () => {
  const anonymous = await fetch(`${url}/api/stats`);
  assert.equal(anonymous.status, 401);

  const login = await fetch(`${url}/api/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: process.env.DASHBOARD_USERNAME, password: process.env.DASHBOARD_PASSWORD })
  });
  assert.equal(login.status, 200);
  const { csrf } = await login.json();
  const cookie = login.headers.getSetCookie()[0].split(';')[0];

  const noCsrf = await fetch(`${url}/api/backup`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(noCsrf.status, 403);
  const stats = await fetch(`${url}/api/stats`, { headers: { cookie } });
  assert.equal(stats.status, 200);
  const data = await stats.json();
  assert.equal(data.users, 0);

  const backup = await fetch(`${url}/api/backup`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'x-csrf-token': csrf },
    body: '{}'
  });
  assert.equal(backup.status, 200);
  assert.equal((await backup.json()).file.endsWith('.sqlite'), true);
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(temp, { recursive: true, force: true });
});
