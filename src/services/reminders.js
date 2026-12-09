import { db } from '../database/index.js';
import { logger } from '../utils/logger.js';

export function startReminderWorker(getSocket) {
  const poll = async () => {
    const socket = getSocket();
    if (!socket) return;
    const due = db.prepare("SELECT * FROM reminders WHERE sent_at IS NULL AND due_at <= ? ORDER BY due_at LIMIT 20").all(new Date().toISOString());
    for (const reminder of due) {
      try {
        await socket.sendMessage(reminder.chat_jid, { text: `⏰ Lembrete: ${reminder.message}`, mentions: [reminder.user_jid] });
        db.prepare('UPDATE reminders SET sent_at=CURRENT_TIMESTAMP WHERE id=? AND sent_at IS NULL').run(reminder.id);
      } catch (error) {
        logger.error({ err: error, reminderId: reminder.id }, 'Falha ao enviar lembrete');
      }
    }
  };
  const timer = setInterval(() => void poll(), Math.max(5, Number(process.env.REMINDER_POLL_SECONDS || 15)) * 1000);
  timer.unref();
  return () => clearInterval(timer);
}
