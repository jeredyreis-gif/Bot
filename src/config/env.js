import 'dotenv/config';

const required = ['DASHBOARD_USERNAME', 'DASHBOARD_PASSWORD', 'DASHBOARD_SECRET'];
export function validateEnvironment() {
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Configure as variáveis obrigatórias no .env: ${missing.join(', ')}`);
  }
  if (process.env.DASHBOARD_SECRET.length < 32) {
    throw new Error('DASHBOARD_SECRET precisa ter pelo menos 32 caracteres.');
  }
  if (process.env.DASHBOARD_PASSWORD.length < 12) {
    throw new Error('DASHBOARD_PASSWORD precisa ter pelo menos 12 caracteres.');
  }
}

export const config = {
  botName: process.env.BOT_NAME || 'Bot WhatsApp',
  prefix: process.env.BOT_PREFIX || '.',
  owners: (process.env.OWNER_JIDS || '').split(',').map((x) => x.trim()).filter(Boolean),
  phone: (process.env.BOT_PHONE || '').replace(/\D/g, ''),
  authDir: process.env.AUTH_DIR || './auth',
  databasePath: process.env.DATABASE_PATH || './data/bot.sqlite',
  tempDir: process.env.TEMP_DIR || './temp',
  maxMediaBytes: Number(process.env.MAX_MEDIA_BYTES || 10 * 1024 * 1024),
  maxConcurrentMedia: Math.max(1, Number(process.env.MAX_CONCURRENT_MEDIA || 2)),
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '127.0.0.1'
};
