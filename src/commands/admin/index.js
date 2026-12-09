import { db } from '../../database/index.js';
import { isBotAdmin } from '../../utils/permissions.js';

async function groupAction({ sock, chat, sender, args, m }, action) {
  if (!chat.endsWith('@g.us')) return sock.sendMessage(chat, { text: 'Este comando só funciona em grupos.' });
  if (!(await isBotAdmin(sock, chat))) return sock.sendMessage(chat, { text: 'O bot precisa ser administrador do grupo.' });
  const target = m.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0] ||
    m.message?.extendedTextMessage?.contextInfo?.participant;
  if (['promote', 'demote', 'remove'].includes(action) && !target) {
    return sock.sendMessage(chat, { text: 'Mencione ou responda à pessoa.' });
  }
  if (action === 'open' || action === 'close') {
    await sock.groupSettingUpdate(chat, action === 'open' ? 'not_announcement' : 'announcement');
  } else {
    await sock.groupParticipantsUpdate(chat, [target], action);
  }
  db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, action, target || '');
  await sock.sendMessage(chat, { text: 'Ação concluída.' });
}

export const adminCommands = [
  { name: 'abrir', description: 'Permite mensagens de todos no grupo', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'open'); } },
  { name: 'fechar', description: 'Restringe mensagens a administradores', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'close'); } },
  { name: 'promover', description: 'Promove uma pessoa a administrador', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'promote'); } },
  { name: 'rebaixar', description: 'Remove administração de uma pessoa', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'demote'); } },
  { name: 'kick', aliases: ['ban'], description: 'Remove uma pessoa do grupo', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'remove'); } },
  { name: 'antilink', description: 'Ativa/desativa remoção de links', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, args }) {
    db.prepare('UPDATE group_settings SET antilink=? WHERE group_jid=?').run(args[0] === 'on' ? 1 : 0, chat);
    await sock.sendMessage(chat, { text: `Antilink ${args[0] === 'on' ? 'ativado' : 'desativado'}.` });
  } },
  { name: 'regras', description: 'Mostra regras configuradas pelo painel', category: 'Administração', groupOnly: true, async execute({ sock, chat, settings }) {
    await sock.sendMessage(chat, { text: settings?.rules || 'As regras deste grupo ainda não foram configuradas.' });
  } }
];
