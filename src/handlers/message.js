import { db } from '../database/index.js';
import { ensureUser, addXp } from '../database/models/users.js';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { commands } from '../commands/index.js';
import { isGroupAdmin } from '../utils/permissions.js';

const recent = new Map();
const afkNoticeTimes = new Map();
const moderationHistory = new Map();
const moderationNoticeTimes = new Map();
const botModerated = (metadata, botJid) => metadata.participants.some(
  (participant) => participant.id === botJid && ['admin', 'superadmin'].includes(participant.admin)
);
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
  let metadata = null;
  let settings = null;
  if (chat.endsWith('@g.us')) {
    metadata = await sock.groupMetadata(chat);
    db.prepare('INSERT INTO groups(jid, name) VALUES(?, ?) ON CONFLICT(jid) DO UPDATE SET name=excluded.name').run(chat, metadata.subject);
    db.prepare('INSERT OR IGNORE INTO group_settings(group_jid) VALUES(?)').run(chat);
    settings = db.prepare('SELECT * FROM group_settings WHERE group_jid=?').get(chat);
  }

  const body = getBody(m).trim();
  const senderIsAdmin = metadata?.participants.some(
    (participant) => participant.id === sender && ['admin', 'superadmin'].includes(participant.admin)
  ) || false;
  if (metadata && !senderIsAdmin) {
    const now = Date.now();
    const key = `${chat}:${sender}`;
    const prior = (moderationHistory.get(key) || []).filter((entry) => now - entry.at < 15_000);
    const fingerprint = body.slice(0, 500);
    prior.push({ at: now, fingerprint });
    moderationHistory.delete(key);
    if (moderationHistory.size >= 5000) moderationHistory.delete(moderationHistory.keys().next().value);
    moderationHistory.set(key, prior);
    const flood = settings.antiflood && prior.filter((entry) => now - entry.at < 10_000).length > 8;
    const repeated = settings.antispam && fingerprint.length >= 4 &&
      prior.filter((entry) => entry.fingerprint === fingerprint).length >= 3;
    const link = settings.antilink && /https?:\/\/\S+/i.test(body);
    const reason = link ? 'Link proibido' : flood ? 'Flood' : repeated ? 'Spam repetido' : null;
    if (reason) {
      const noticeKey = `${key}:${reason}`;
      const shouldNotify = now - (moderationNoticeTimes.get(noticeKey) || 0) > 30_000;
      if (shouldNotify) {
        moderationNoticeTimes.set(noticeKey, now);
        if (moderationNoticeTimes.size >= 2000) moderationNoticeTimes.delete(moderationNoticeTimes.keys().next().value);
        const warning = db.prepare('INSERT INTO warnings(group_jid, user_jid, reason, actor_jid) VALUES(?, ?, ?, ?)').run(chat, sender, reason, sock.user?.id || 'system');
        db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sock.user?.id || 'system', chat, 'moderation', `${reason}:${sender}`);
        const count = db.prepare('SELECT COUNT(*) AS count FROM warnings WHERE group_jid=? AND user_jid=?').get(chat, sender).count;
        if (botModerated(metadata, sock.user?.id)) {
          await sock.sendMessage(chat, { delete: m.key });
          await sock.sendMessage(chat, {
            text: `@${sender.split('@')[0]}: ${reason.toLowerCase()}. Aviso ${count} registrado.`,
            mentions: [sender]
          });
        } else {
          logger.warn({ group: chat, user: sender, warningId: warning.lastInsertRowid }, 'Moderação acionada, mas o bot não é administrador');
        }
      } else if (botModerated(metadata, sock.user?.id)) {
        await sock.sendMessage(chat, { delete: m.key });
      }
      return;
    }
  }

  if (!body.startsWith(config.prefix)) {
    const ownPreferences = JSON.parse(db.prepare('SELECT preferences FROM users WHERE jid=?').get(sender).preferences);
    if (ownPreferences.afk) {
      ownPreferences.afk = null;
      db.prepare('UPDATE users SET preferences=? WHERE jid=?').run(JSON.stringify(ownPreferences), sender);
      await sock.sendMessage(chat, { text: `${name || 'Usuário'} voltou e não está mais AFK.` });
    }
    const context = m.message?.extendedTextMessage?.contextInfo;
    const targets = new Set([...(context?.mentionedJid || []), ...(context?.participant ? [context.participant] : [])]);
    for (const target of targets) {
      const targetUser = db.prepare('SELECT name, preferences FROM users WHERE jid=?').get(target);
      const afkMessage = targetUser && JSON.parse(targetUser.preferences).afk;
      const noticeKey = `${chat}:${target}`;
      if (!afkMessage || Date.now() - (afkNoticeTimes.get(noticeKey) || 0) < 60_000) continue;
      afkNoticeTimes.set(noticeKey, Date.now());
      if (afkNoticeTimes.size > 2000) afkNoticeTimes.delete(afkNoticeTimes.keys().next().value);
      await sock.sendMessage(chat, { text: `@${target.split('@')[0]} está AFK: ${afkMessage}`, mentions: [target] });
    }
    return;
  }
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

  const key = `${chat}:${sender}`;
  const now = Date.now();
  const history = (recent.get(key) || []).filter((t) => now - t < 8000);
  history.push(now);
  recent.delete(key);
  if (recent.size >= 5000) recent.delete(recent.keys().next().value);
  recent.set(key, history);
  if (history.length > 8) return;

  try {
    await command.execute({ sock, m, chat, sender, args, body, name, settings });
  } catch (error) {
    logger.error({ err: error, command: command.name }, 'Falha ao executar comando');
    await sock.sendMessage(chat, { text: 'O comando falhou. Tente novamente mais tarde.' }, { quoted: m });
  }
}
