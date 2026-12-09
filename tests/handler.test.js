import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-handler-test-'));
process.env.DATABASE_PATH = path.join(temp, 'handler.sqlite');
process.env.LOG_FILE = path.join(temp, 'handler.log');
process.env.OWNER_JIDS = '';
const { handleMessage } = await import('../src/handlers/message.js');
const { db } = await import('../src/database/index.js');

test('owner-only and group-admin commands reject unauthorized senders', async () => {
  const sent = [];
  const sock = {
    user: { id: 'bot@s.whatsapp.net' },
    sendMessage: async (chat, content) => { sent.push({ chat, content }); },
    groupMetadata: async () => ({ subject: 'Test', participants: [] })
  };
  await handleMessage(sock, {
    key: { remoteJid: 'user@s.whatsapp.net', fromMe: false },
    pushName: 'Test user',
    message: { conversation: '.dbstatus' }
  });
  assert.match(sent.at(-1).content.text, /proprietário/i);

  await handleMessage(sock, {
    key: { remoteJid: '123@g.us', participant: 'user@s.whatsapp.net', fromMe: false },
    pushName: 'Test user',
    message: { conversation: '.abrir' }
  });
  assert.match(sent.at(-1).content.text, /administradores/i);
});

test('group moderation applies to ordinary messages and isolates duplicate detection per group', async () => {
  const sent = [];
  const sock = {
    user: { id: 'bot@s.whatsapp.net' },
    sendMessage: async (chat, content) => { sent.push({ chat, content }); },
    groupMetadata: async (jid) => ({
      subject: jid,
      participants: [
        { id: 'bot@s.whatsapp.net', admin: 'admin' },
        { id: 'user@s.whatsapp.net', admin: null }
      ]
    })
  };
  for (const jid of ['one@g.us', 'two@g.us']) {
    db.prepare('INSERT INTO groups(jid, name) VALUES(?, ?)').run(jid, jid);
    db.prepare('INSERT INTO group_settings(group_jid, antilink, antispam) VALUES(?, 1, 1)').run(jid);
  }
  const message = (chat, body) => ({
    key: { remoteJid: chat, participant: 'user@s.whatsapp.net', id: `${chat}-${Math.random()}`, fromMe: false },
    pushName: 'Test user',
    message: { conversation: body }
  });
  const before = sent.length;
  await handleMessage(sock, message('one@g.us', 'https://example.org'));
  assert.equal(sent.length, before + 2);
  assert.ok(sent.slice(before).some((entry) => entry.content.delete));

  await handleMessage(sock, message('one@g.us', 'same repeated content'));
  await handleMessage(sock, message('one@g.us', 'same repeated content'));
  await handleMessage(sock, message('two@g.us', 'same repeated content'));
  const beforeThird = sent.length;
  await handleMessage(sock, message('one@g.us', 'same repeated content'));
  assert.ok(sent.length > beforeThird);
  assert.ok(sent.slice(beforeThird).some((entry) => entry.content.delete));
});

test.after(() => {
  db.close();
  fs.rmSync(temp, { recursive: true, force: true });
});
