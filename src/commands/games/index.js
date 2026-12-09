import crypto from 'node:crypto';
import { db } from '../../database/index.js';

export const gameCommands = [
  {
    name: 'adivinha', aliases: ['numero'], description: 'Adivinhe um número de 1 a 10', category: 'Jogos',
    async execute({ sock, chat, sender, args }) {
      const active = db.prepare("SELECT * FROM game_sessions WHERE chat_jid=? AND game='number' AND status='active'").get(chat);
      if (args[0] === 'parar') {
        db.prepare("UPDATE game_sessions SET status='ended' WHERE chat_jid=? AND game='number' AND status='active'").run(chat);
        return sock.sendMessage(chat, { text: 'Partida encerrada.' });
      }
      if (!active) {
        const target = crypto.randomInt(1, 11);
        db.prepare("INSERT INTO game_sessions(id, chat_jid, game, state) VALUES(?, ?, 'number', ?)").run(crypto.randomUUID(), chat, JSON.stringify({ target, tries: 0, owner: sender }));
        return sock.sendMessage(chat, { text: 'Pensei em um número de 1 a 10. Envie .adivinha <número> para tentar!' });
      }
      const guess = Number(args[0]);
      if (!Number.isInteger(guess) || guess < 1 || guess > 10) return sock.sendMessage(chat, { text: 'Uso: .adivinha <número de 1 a 10>' });
      const state = JSON.parse(active.state);
      state.tries++;
      if (guess === state.target) {
        db.prepare("UPDATE game_sessions SET status='ended', state=?, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(JSON.stringify(state), active.id);
        db.prepare('INSERT INTO game_scores(user_jid, game, wins, score) VALUES(?, ?, 1, 1) ON CONFLICT(user_jid,game) DO UPDATE SET wins=wins+1, score=score+1').run(sender, 'number');
        return sock.sendMessage(chat, { text: `Acertou em ${state.tries} tentativa(s)!` });
      }
      db.prepare('UPDATE game_sessions SET state=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(JSON.stringify(state), active.id);
      await sock.sendMessage(chat, { text: guess < state.target ? 'É maior!' : 'É menor!' });
    }
  },
  { name: 'caraoucoroa', aliases: ['moeda'], description: 'Lança uma moeda', category: 'Jogos', async execute({ sock, chat }) {
    await sock.sendMessage(chat, { text: crypto.randomInt(0, 2) ? 'Cara' : 'Coroa' });
  } },
  { name: 'ranking', description: 'Mostra os 10 maiores níveis', category: 'Jogos', async execute({ sock, chat }) {
    const rows = db.prepare('SELECT name, jid, xp, CAST(sqrt(xp / 100.0) AS INTEGER) + 1 AS level FROM users ORDER BY xp DESC LIMIT 10').all();
    const text = rows.map((u, i) => `${i + 1}. ${u.name || u.jid.split('@')[0]} — nível ${u.level}`).join('\n') || 'Ainda não há jogadores.';
    await sock.sendMessage(chat, { text });
  } }
];
