import { config } from '../../config/env.js';
import { getRank } from '../../database/models/users.js';
import { db } from '../../database/index.js';
import { commands } from '../index.js';

export const generalCommands = [
  {
    name: 'menu', aliases: ['help'], description: 'Lista os comandos disponíveis', category: 'Geral',
    async execute({ sock, chat }) {
      const groups = new Map();
      for (const command of commands.values()) {
        if (command.enabled === false) continue;
        const category = command.category || 'Geral';
        groups.set(category, [...(groups.get(category) || []), `${config.prefix}${command.name}`]);
      }
      const text = [...groups].map(([category, names]) => `*${category}*\n${names.join(' · ')}`).join('\n\n');
      await sock.sendMessage(chat, { text: `*${config.botName}*\n\n${text}` });
    }
  },
  { name: 'ping', description: 'Verifica a resposta do bot', category: 'Geral', async execute({ sock, chat }) {
    await sock.sendMessage(chat, { text: 'Pong!' });
  } },
  { name: 'info', description: 'Informações do bot', category: 'Geral', async execute({ sock, chat }) {
    await sock.sendMessage(chat, { text: `*${config.botName}*\nNode.js ${process.version}\nPrefixo: ${config.prefix}` });
  } },
  { name: 'status', description: 'Mostra o estado da conexão', category: 'Geral', async execute({ sock, chat }) {
    await sock.sendMessage(chat, { text: `${config.botName}: ${sock.user ? 'conectado' : 'desconectado'}\nWhatsApp ID: ${sock.user?.id || 'indisponível'}` });
  } },
  { name: 'owner', description: 'Mostra os contatos de administração configurados', category: 'Geral', async execute({ sock, chat }) {
    const owners = config.owners.map((jid) => `@${jid.split('@')[0].split(':')[0]}`);
    await sock.sendMessage(chat, { text: owners.length ? `Proprietário(s): ${owners.join(', ')}` : 'Nenhum proprietário foi configurado.', mentions: config.owners });
  } },
  { name: 'perfil', aliases: ['rank', 'level'], description: 'Mostra nível, XP e posição', category: 'Geral', async execute({ sock, chat, sender, name }) {
    const profile = getRank(sender);
    await sock.sendMessage(chat, { text: `*${name || 'Perfil'}*\nNível ${profile.level} · ${profile.xp} XP · posição #${profile.rank}` });
  } },
  { name: 'afk', description: 'Define uma mensagem de ausência', category: 'Geral', async execute({ sock, chat, sender, args }) {
    const message = args.join(' ').slice(0, 200);
    const user = db.prepare('SELECT preferences FROM users WHERE jid=?').get(sender);
    const preferences = JSON.parse(user.preferences);
    preferences.afk = message || null;
    db.prepare('UPDATE users SET preferences=? WHERE jid=?').run(JSON.stringify(preferences), sender);
    await sock.sendMessage(chat, { text: message ? `AFK ativado: ${message}` : 'AFK desativado.' });
  } },
  { name: 'report', aliases: ['feedback'], description: 'Envia um relato aos proprietários configurados', category: 'Geral', async execute({ sock, chat, sender, args }) {
    const report = args.join(' ').trim();
    if (!report || report.length > 1000) return sock.sendMessage(chat, { text: 'Uso: .report <mensagem> (máximo 1000 caracteres)' });
    if (!config.owners.length) return sock.sendMessage(chat, { text: 'Envio indisponível: proprietários não foram configurados.' });
    for (const owner of config.owners) {
      await sock.sendMessage(owner, { text: `Relato recebido de ${sender}:\n${report}` });
    }
    await sock.sendMessage(chat, { text: 'Relato enviado aos proprietários.' });
  } }
];
