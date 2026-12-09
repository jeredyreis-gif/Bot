import { backupDatabase, db } from '../../database/index.js';
import { config } from '../../config/env.js';
import { isBotAdmin } from '../../utils/permissions.js';
import { ensureUser } from '../../database/models/users.js';

async function groupAction({ sock, chat, sender, args, m }, action) {
  if (!chat.endsWith('@g.us')) return sock.sendMessage(chat, { text: 'Este comando só funciona em grupos.' });
  if (!(await isBotAdmin(sock, chat))) return sock.sendMessage(chat, { text: 'O bot precisa ser administrador do grupo.' });
  const context = m.message?.extendedTextMessage?.contextInfo;
  let target = context?.mentionedJid?.[0] || context?.participant;
  if (action === 'add') {
    const number = (args[0] || '').replace(/\D/g, '');
    if (number.length < 7 || number.length > 15) return sock.sendMessage(chat, { text: 'Uso: .add <número com código do país>' });
    target = `${number}@s.whatsapp.net`;
  }
  if (['promote', 'demote', 'remove'].includes(action) && !target) {
    return sock.sendMessage(chat, { text: 'Mencione ou responda à pessoa.' });
  }
  if (action === 'ban' || action === 'unban') {
    if (!target) return sock.sendMessage(chat, { text: `Mencione ou responda à pessoa. Uso: .${action} @membro` });
    ensureUser(target);
    if (action === 'unban') {
      db.prepare('DELETE FROM banned_users WHERE group_jid=? AND user_jid=?').run(chat, target);
      db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'unban', target);
      return sock.sendMessage(chat, { text: 'Banimento removido; o convite do grupo ainda é necessário para retornar.' });
    }
  }
  if (action === 'open' || action === 'close') {
    await sock.groupSettingUpdate(chat, action === 'open' ? 'not_announcement' : 'announcement');
    db.prepare('UPDATE group_settings SET opened=? WHERE group_jid=?').run(action === 'open' ? 1 : 0, chat);
  } else {
    const result = await sock.groupParticipantsUpdate(chat, [target], action === 'ban' ? 'remove' : action);
    if (result?.some((entry) => entry.status && entry.status !== '200')) {
      throw new Error(`O WhatsApp recusou a ação de grupo (${result.map((entry) => entry.status).join(', ')}).`);
    }
    if (action === 'ban') {
      db.prepare('INSERT INTO banned_users(group_jid, user_jid, actor_jid, reason) VALUES(?, ?, ?, ?) ON CONFLICT(group_jid,user_jid) DO UPDATE SET actor_jid=excluded.actor_jid, reason=excluded.reason, created_at=CURRENT_TIMESTAMP')
        .run(chat, target, sender, args.slice(1).join(' ').slice(0, 300));
    }
  }
  db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, action, target || '');
  await sock.sendMessage(chat, { text: action === 'ban' ? 'Membro removido e banido; novas entradas serão rejeitadas.' : action === 'add' ? 'Solicitação de inclusão enviada ao WhatsApp.' : 'Ação concluída.' });
}

export const adminCommands = [
  { name: 'abrir', description: 'Permite mensagens de todos no grupo', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'open'); } },
  { name: 'fechar', description: 'Restringe mensagens a administradores', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'close'); } },
  { name: 'promover', description: 'Promove uma pessoa a administrador', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'promote'); } },
  { name: 'rebaixar', description: 'Remove administração de uma pessoa', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'demote'); } },
  { name: 'kick', description: 'Remove uma pessoa do grupo', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'remove'); } },
  { name: 'ban', description: 'Remove e impede a reentrada de uma pessoa', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'ban'); } },
  { name: 'unban', description: 'Retira o bloqueio de reentrada de uma pessoa', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'unban'); } },
  { name: 'add', description: 'Solicita ao WhatsApp a inclusão de um número', category: 'Administração', groupOnly: true, adminOnly: true, async execute(ctx) { await groupAction(ctx, 'add'); } },
  { name: 'antilink', description: 'Ativa/desativa remoção de links', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args }) {
    if (!['on', 'off'].includes(args[0])) return sock.sendMessage(chat, { text: 'Uso: .antilink on|off' });
    db.prepare('UPDATE group_settings SET antilink=? WHERE group_jid=?').run(args[0] === 'on' ? 1 : 0, chat);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'antilink', args[0]);
    await sock.sendMessage(chat, { text: `Antilink ${args[0] === 'on' ? 'ativado' : 'desativado'}.` });
  } },
  { name: 'regras', description: 'Mostra regras configuradas pelo painel', category: 'Administração', groupOnly: true, async execute({ sock, chat, settings }) {
    await sock.sendMessage(chat, { text: settings?.rules || 'As regras deste grupo ainda não foram configuradas.' });
  } },
  { name: 'setregras', description: 'Define as regras do grupo', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args }) {
    const rules = args.join(' ').trim();
    if (!rules || rules.length > 2000) return sock.sendMessage(chat, { text: 'Uso: .setregras <texto com até 2000 caracteres>' });
    db.prepare('UPDATE group_settings SET rules=? WHERE group_jid=?').run(rules, chat);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'setrules', rules.slice(0, 300));
    await sock.sendMessage(chat, { text: 'Regras atualizadas.' });
  } },
  { name: 'setwelcome', description: 'Personaliza a mensagem de boas-vindas', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args }) {
    const text = args.join(' ').trim();
    if (!text || text.length > 500) return sock.sendMessage(chat, { text: 'Uso: .setwelcome <mensagem com até 500 caracteres>. Use {user} para mencionar o membro.' });
    db.prepare('UPDATE group_settings SET welcome_text=? WHERE group_jid=?').run(text, chat);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'setwelcome', text.slice(0, 300));
    await sock.sendMessage(chat, { text: 'Mensagem de boas-vindas atualizada.' });
  } },
  { name: 'setgoodbye', description: 'Personaliza a mensagem de saída', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args }) {
    const text = args.join(' ').trim();
    if (!text || text.length > 500) return sock.sendMessage(chat, { text: 'Uso: .setgoodbye <mensagem com até 500 caracteres>. Use {user} para mencionar o membro.' });
    db.prepare('UPDATE group_settings SET goodbye_text=? WHERE group_jid=?').run(text, chat);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'setgoodbye', text.slice(0, 300));
    await sock.sendMessage(chat, { text: 'Mensagem de saída atualizada.' });
  } },
  { name: 'bemvindo', description: 'Ativa ou desativa boas-vindas', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args }) {
    const enabled = args[0] === 'on' ? 1 : args[0] === 'off' ? 0 : null;
    if (enabled === null) return sock.sendMessage(chat, { text: 'Uso: .bemvindo on|off' });
    db.prepare('UPDATE group_settings SET welcome_enabled=? WHERE group_jid=?').run(enabled, chat);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'welcome', enabled ? 'on' : 'off');
    await sock.sendMessage(chat, { text: `Boas-vindas ${enabled ? 'ativadas' : 'desativadas'}.` });
  } },
  { name: 'antispam', description: 'Ativa ou desativa proteção contra mensagens repetidas', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args }) {
    if (!['on', 'off'].includes(args[0])) return sock.sendMessage(chat, { text: 'Uso: .antispam on|off' });
    db.prepare('UPDATE group_settings SET antispam=? WHERE group_jid=?').run(args[0] === 'on' ? 1 : 0, chat);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'antispam', args[0]);
    await sock.sendMessage(chat, { text: `Antispam ${args[0] === 'on' ? 'ativado' : 'desativado'}.` });
  } },
  { name: 'antiflood', description: 'Ativa ou desativa proteção contra flood', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args }) {
    if (!['on', 'off'].includes(args[0])) return sock.sendMessage(chat, { text: 'Uso: .antiflood on|off' });
    db.prepare('UPDATE group_settings SET antiflood=? WHERE group_jid=?').run(args[0] === 'on' ? 1 : 0, chat);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'antiflood', args[0]);
    await sock.sendMessage(chat, { text: `Antiflood ${args[0] === 'on' ? 'ativado' : 'desativado'}.` });
  } },
  { name: 'warn', description: 'Registra um aviso para um membro', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args, m }) {
    const context = m.message?.extendedTextMessage?.contextInfo;
    const target = context?.mentionedJid?.[0] || context?.participant;
    const reason = args.filter((arg) => !arg.startsWith('@')).join(' ').slice(0, 300) || 'Sem motivo informado';
    if (!target) return sock.sendMessage(chat, { text: 'Mencione ou responda à pessoa. Uso: .warn @membro <motivo>' });
    ensureUser(target);
    const result = db.prepare('INSERT INTO warnings(group_jid, user_jid, reason, actor_jid) VALUES(?, ?, ?, ?)').run(chat, target, reason, sender);
    const count = db.prepare('SELECT COUNT(*) AS count FROM warnings WHERE group_jid=? AND user_jid=?').get(chat, target).count;
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'warn', `${target}:${result.lastInsertRowid}`);
    await sock.sendMessage(chat, { text: `Aviso ${count} registrado para @${target.split('@')[0]}.`, mentions: [target] });
  } },
  { name: 'warnings', aliases: ['avisos'], description: 'Consulta avisos de um membro', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, m }) {
    const context = m.message?.extendedTextMessage?.contextInfo;
    const target = context?.mentionedJid?.[0] || context?.participant;
    if (!target) return sock.sendMessage(chat, { text: 'Mencione ou responda à pessoa.' });
    const rows = db.prepare('SELECT reason, actor_jid, created_at FROM warnings WHERE group_jid=? AND user_jid=? ORDER BY id DESC LIMIT 10').all(chat, target);
    const text = rows.map((row, i) => `${i + 1}. ${row.reason} — ${row.created_at}`).join('\n') || 'Nenhum aviso registrado.';
    await sock.sendMessage(chat, { text: `Avisos de @${target.split('@')[0]}:\n${text}`, mentions: [target] });
  } },
  { name: 'unwarn', description: 'Remove o aviso mais recente de um membro', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, m }) {
    const context = m.message?.extendedTextMessage?.contextInfo;
    const target = context?.mentionedJid?.[0] || context?.participant;
    if (!target) return sock.sendMessage(chat, { text: 'Mencione ou responda à pessoa.' });
    const warning = db.prepare('SELECT id FROM warnings WHERE group_jid=? AND user_jid=? ORDER BY id DESC LIMIT 1').get(chat, target);
    if (!warning) return sock.sendMessage(chat, { text: 'Essa pessoa não tem avisos registrados.' });
    db.prepare('DELETE FROM warnings WHERE id=?').run(warning.id);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'unwarn', `${target}:${warning.id}`);
    await sock.sendMessage(chat, { text: `Aviso removido de @${target.split('@')[0]}.`, mentions: [target] });
  } },
  { name: 'setname', description: 'Altera o nome do grupo', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args }) {
    const subject = args.join(' ').trim();
    if (!subject || subject.length > 100) return sock.sendMessage(chat, { text: 'Informe um nome com até 100 caracteres.' });
    if (!(await isBotAdmin(sock, chat))) return sock.sendMessage(chat, { text: 'O bot precisa ser administrador do grupo.' });
    await sock.groupUpdateSubject(chat, subject);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'setname', subject);
    await sock.sendMessage(chat, { text: 'Nome do grupo atualizado.' });
  } },
  { name: 'setdesc', description: 'Altera a descrição do grupo', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, sender, args }) {
    const description = args.join(' ').trim();
    if (description.length > 2000) return sock.sendMessage(chat, { text: 'A descrição deve ter até 2000 caracteres.' });
    if (!(await isBotAdmin(sock, chat))) return sock.sendMessage(chat, { text: 'O bot precisa ser administrador do grupo.' });
    await sock.groupUpdateDescription(chat, description);
    db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(sender, chat, 'setdesc', description);
    await sock.sendMessage(chat, { text: 'Descrição do grupo atualizada.' });
  } },
  { name: 'link', description: 'Obtém o convite do grupo', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat }) {
    if (!(await isBotAdmin(sock, chat))) return sock.sendMessage(chat, { text: 'O bot precisa ser administrador do grupo.' });
    const invite = await sock.groupInviteCode(chat);
    await sock.sendMessage(chat, { text: `https://chat.whatsapp.com/${invite}` });
  } },
  { name: 'marcar', aliases: ['marcar2'], description: 'Menciona participantes do grupo', category: 'Administração', groupOnly: true, adminOnly: true, async execute({ sock, chat, args }) {
    const { participants } = await sock.groupMetadata(chat);
    if (participants.length > 100) return sock.sendMessage(chat, { text: 'O grupo excede o limite seguro de 100 menções por mensagem.' });
    const mentions = participants.map((participant) => participant.id);
    await sock.sendMessage(chat, { text: args.join(' ') || 'Atenção, grupo!', mentions });
  } },
  { name: 'dbstatus', description: 'Verifica integridade e tamanho do banco', category: 'Administração', ownerOnly: true, async execute({ sock, chat }) {
    const integrity = db.pragma('quick_check', { simple: true });
    const users = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
    const groups = db.prepare('SELECT COUNT(*) AS count FROM groups').get().count;
    await sock.sendMessage(chat, { text: `SQLite: ${integrity}\nUsuários: ${users}\nGrupos: ${groups}` });
  } },
  { name: 'backup', description: 'Cria backup consistente do banco', category: 'Administração', ownerOnly: true, async execute({ sock, chat }) {
    const target = await backupDatabase();
    await sock.sendMessage(chat, { text: `Backup criado: ${target}` });
  } },
  { name: 'stats', description: 'Estatísticas básicas do bot', category: 'Administração', ownerOnly: true, async execute({ sock, chat }) {
    const users = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
    const groups = db.prepare('SELECT COUNT(*) AS count FROM groups').get().count;
    const commandsUsed = db.prepare('SELECT COUNT(*) AS count FROM command_usage').get().count;
    await sock.sendMessage(chat, { text: `Usuários: ${users}\nGrupos: ${groups}\nComandos registrados: ${commandsUsed}` });
  } },
  { name: 'users', description: 'Lista usuários cadastrados', category: 'Administração', ownerOnly: true, async execute({ sock, chat }) {
    const users = db.prepare('SELECT name, jid FROM users ORDER BY name LIMIT 30').all();
    const text = users.map((user) => `${user.name || 'Sem nome'} (${user.jid})`).join('\n') || 'Nenhum usuário cadastrado.';
    await sock.sendMessage(chat, { text });
  } },
  { name: 'groups', description: 'Lista grupos cadastrados', category: 'Administração', ownerOnly: true, async execute({ sock, chat }) {
    const groups = db.prepare('SELECT name, jid FROM groups ORDER BY name LIMIT 30').all();
    const text = groups.map((group) => `${group.name || 'Sem nome'} (${group.jid})`).join('\n') || 'Nenhum grupo cadastrado.';
    await sock.sendMessage(chat, { text });
  } }
];
