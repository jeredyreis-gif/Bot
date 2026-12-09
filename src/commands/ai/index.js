import axios from 'axios';
import { db } from '../../database/index.js';

export const aiCommands = [
  {
    name: 'ia', aliases: ['ask'], description: 'Pergunta ao provedor OpenAI configurado', category: 'IA',
    async execute({ sock, chat, sender, args }) {
      const prompt = args.join(' ').trim();
      if (!process.env.OPENAI_API_KEY) return sock.sendMessage(chat, { text: 'IA indisponível: configure OPENAI_API_KEY.' });
      if (!prompt || prompt.length > 2000) return sock.sendMessage(chat, { text: 'Uso: .ia <pergunta> (máximo 2000 caracteres)' });
      const userCount = db.prepare("SELECT COUNT(*) AS count FROM command_usage WHERE command IN ('ia','ask') AND user_jid=? AND created_at >= datetime('now','-1 hour')").get(sender).count;
      const groupCount = db.prepare("SELECT COUNT(*) AS count FROM command_usage WHERE command IN ('ia','ask') AND chat_jid=? AND created_at >= datetime('now','-1 hour')").get(chat).count;
      if (userCount > 10 || groupCount > 50) return sock.sendMessage(chat, { text: 'Limite de uso da IA atingido. Tente novamente mais tarde.' });
      const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const { data } = await axios.post(`${base}/chat/completions`, {
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 500,
        temperature: 0.6
      }, {
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        timeout: 30_000,
        maxContentLength: 1024 * 1024,
        maxBodyLength: 16 * 1024
      });
      const answer = data.choices?.[0]?.message?.content?.trim();
      if (!answer) throw new Error('O provedor de IA retornou uma resposta vazia.');
      await sock.sendMessage(chat, { text: answer.slice(0, 4000) });
    }
  }
];
