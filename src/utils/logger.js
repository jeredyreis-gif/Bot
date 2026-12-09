import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';

const logFile = process.env.LOG_FILE || './logs/bot.log';
fs.mkdirSync(path.dirname(logFile), { recursive: true });
const destination = pino.destination({ dest: logFile, sync: false });
export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: ['*.password', '*.token', '*.secret', '*.authorization', 'auth', 'creds'],
    censor: '[REDACTED]'
  }
}, pino.multistream([
  { stream: destination },
  { stream: process.stdout }
]));
