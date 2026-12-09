import { db } from '../database/index.js';
import { ensureUser, addXp } from '../database/models/users.js';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { commands } from '../commands/index.js';
import { isGroupAdmin } from '../utils/permissions.js';

const recent = new Map();
const getBody = (m) => {
  const msg = m.message || {};
  return msg.conversation || msg.extendedTextMessage?.text ||
    msg.imageMessage?.caption || msg.videoMessage?.caption || msg.documentMessage?.caption || '';
};

export async function handleMessage(sock, message) {
  const m = message;
  const chat = m.key.remoteJid;
  if (!chat || m.key.fromMe || chat === 'status@broadcast') return;
  const sender = m.key.participant || chat;
  const name = m.pushName || '';
  ensureUser(sender, name);
  if (chat.endsWith('@g.us')) {
    const meta = await sock.groupMetadata(chat);
    db.prepare('INSERT INTO groups(jid, name) VALUES(?, ?) ON CONFLICT(jid) DO UPDATE SET name=excluded.name').run(chat, meta.subject);
    db.prepare('INSERT OR IGNORE INTO group_settings(group_jid) VALUES(?)').run(chat);
  }

  const body = getBody(m).trim();
  if (!body.startsWith(config.prefix)) return;
  const [rawName, ...args] = body.slice(config.prefix.length).trim().split(/\s+/);
  if (!rawName) return;
  const commandName = rawName.toLowerCase();
  const command = [...commands.values()].find((item) => item.name === commandName || item.aliases?.includes(commandName));
  db.prepare('INSERT INTO command_usage(command, user_jid, chat_jid) VALUES (?, ?, ?)').run(commandName, sender, chat);
  addXp(sender, 2);
  if (!command || command.enabled === false) return;
  if (command.groupOnly && !chat.endsWith('@g.us')) return sock.sendMessage(chat, { text: 'Esse comando só funciona em grupos.' }, { quoted: m });
  if (command.ownerOnly && !config.owners.includes(sender)) return sock.sendMessage(chat, { text: 'Comando restrito ao proprietário.' }, { quoted: m });
  if (command.adminOnly && !(await isGroupAdmin(sock, chat, sender))) return sock.sendMessage(chat, { text: 'Somente administradores do grupo podem usar esse comando.' }, { quoted: m });

  const settings = chat.endsWith('@g.us')
    ? db.prepare('SELECT * FROM group_settings WHERE group_jid = ?').get(chat)
    : null;
  if (chat.endsWith('@g.us') && settings?.antilink && /https?:\/\/\S+/i.test(body) &&
      !(await isGroupAdmin(sock, chat, sender))) {
    await sock.sendMessage(chat, { delete: m.key });
    return sock.sendMessage(chat, { text: 'Link removido pelas regras do grupo.' });
  }

  const key = `${chat}:${sender}`;
  const now = Date.now();
  const history = (recent.get(key) || []).filter((t) => now - t < 8000);
  history.push(now);
  recent.set(key, history);
  if (history.length > 8) return;

  try {
    await command.execute({ sock, m, chat, sender, args, body, name, settings });
  } catch (error) {
    logger.error({ err: error, command: command.name }, 'Falha ao executar comando');
    await sock.sendMessage(chat, { text: 'O comando falhou. Tente novamente mais tarde.' }, { quoted: m });
  }
}
