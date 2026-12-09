import { config } from '../../config/env.js';
import { getRank } from '../../database/models/users.js';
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
  { name: 'perfil', aliases: ['rank', 'level'], description: 'Mostra nível, XP e posição', category: 'Geral', async execute({ sock, chat, sender, name }) {
    const profile = getRank(sender);
    await sock.sendMessage(chat, { text: `*${name || 'Perfil'}*\nNível ${profile.level} · ${profile.xp} XP · posição #${profile.rank}` });
  } }
];
