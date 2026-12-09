import 'dotenv/config';
import { createBot } from './src/connection/bot.js';
import { startDashboard } from './src/services/dashboard.js';
import { startReminderWorker } from './src/services/reminders.js';
import { logger } from './src/utils/logger.js';
import fs from 'node:fs';

let stopping = false;
const bot = createBot();
const dashboard = startDashboard(bot);
fs.writeFileSync('./bot.pid', String(process.pid), { mode: 0o600 });
const stopReminders = startReminderWorker(() => bot.getSocket());

async function shutdown(signal, exitCode = 0) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'Iniciando encerramento seguro');
  stopReminders();
  await bot.stop();
  await new Promise((resolve) => dashboard.close(resolve));
  fs.rmSync('./bot.pid', { force: true });
  process.exit(exitCode);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (error) => logger.error({ err: error }, 'Rejeição não tratada'));
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Exceção não tratada');
  void shutdown('uncaughtException', 1);
});

await bot.start();
