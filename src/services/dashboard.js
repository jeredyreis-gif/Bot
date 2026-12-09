import crypto from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { db, backupDatabase } from '../database/index.js';
import { validateEnvironment, config } from '../config/env.js';
import { commands } from '../commands/index.js';
import { logger } from '../utils/logger.js';

const SESSION_MS = 8 * 60 * 60 * 1000;
const sessionGet = db.prepare('SELECT * FROM dashboard_sessions WHERE id=? AND expires_at>?');
const sessionInsert = db.prepare('INSERT INTO dashboard_sessions(id, csrf_token, expires_at) VALUES(?, ?, ?)');
const sessionDelete = db.prepare('DELETE FROM dashboard_sessions WHERE id=?');

function hash(value, salt) {
  return crypto.scryptSync(value, salt, 32);
}
function safeEqual(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function startDashboard(bot) {
  validateEnvironment();
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"] } } }));
  app.use(express.json({ limit: '32kb' }));
  app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));
  const secure = process.env.DASHBOARD_SECURE_COOKIE === 'true';
  const cookie = (id, maxAge) => `sid=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

  app.post('/api/login', rateLimit({ windowMs: 15 * 60_000, limit: 8, standardHeaders: true, legacyHeaders: false }), (req, res) => {
    const usernameOK = safeEqual(req.body?.username || '', process.env.DASHBOARD_USERNAME);
    const passwordHash = hash(req.body?.password || '', process.env.DASHBOARD_SECRET);
    const expectedHash = hash(process.env.DASHBOARD_PASSWORD, process.env.DASHBOARD_SECRET);
    if (!usernameOK || !crypto.timingSafeEqual(passwordHash, expectedHash)) {
      return res.status(401).json({ error: 'Credenciais inválidas.' });
    }
    const id = crypto.randomBytes(32).toString('base64url');
    const csrf = crypto.randomBytes(32).toString('base64url');
    sessionInsert.run(id, csrf, Date.now() + SESSION_MS);
    res.setHeader('Set-Cookie', cookie(id, SESSION_MS / 1000));
    res.json({ csrf });
  });

  app.use('/api', (req, res, next) => {
    if (req.path === '/login') return next();
    const id = /(?:^|;\s*)sid=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '')?.[1];
    const session = id && sessionGet.get(id, Date.now());
    if (!session) return res.status(401).json({ error: 'Autenticação necessária.' });
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !safeEqual(req.get('x-csrf-token') || '', session.csrf_token)) {
      return res.status(403).json({ error: 'Token CSRF inválido.' });
    }
    req.sessionId = id;
    next();
  });
  app.get('/api/session', (req, res) => {
    const id = /(?:^|;\s*)sid=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '')?.[1];
    const session = id && sessionGet.get(id, Date.now());
    if (!session) return res.status(401).json({ error: 'Autenticação necessária.' });
    res.json({ csrf: session.csrf_token });
  });
  app.post('/api/logout', (req, res) => {
    sessionDelete.run(req.sessionId);
    res.setHeader('Set-Cookie', cookie('', 0));
    res.status(204).end();
  });
  app.get('/api/status', (req, res) => {
    res.json({ ...bot.getStatus(), botName: config.botName, prefix: config.prefix });
  });
  app.get('/api/qr', async (req, res) => {
    const status = bot.getStatus();
    if (!status.qr && !status.pairingCode) return res.status(404).json({ error: 'QR ou código de pareamento indisponível.' });
    if (status.pairingCode) return res.json({ pairingCode: status.pairingCode });
    const QRCode = (await import('qrcode')).default;
    res.json({ dataUrl: await QRCode.toDataURL(status.qr) });
  });
  app.get('/api/stats', (req, res) => {
    res.json({
      users: db.prepare('SELECT COUNT(*) AS count FROM users').get().count,
      groups: db.prepare('SELECT COUNT(*) AS count FROM groups').get().count,
      commands: db.prepare('SELECT COUNT(*) AS count FROM command_usage').get().count,
      commandsToday: db.prepare("SELECT COUNT(*) AS count FROM command_usage WHERE created_at >= date('now')").get().count
    });
  });
  app.get('/api/groups', (req, res) => {
    res.json(db.prepare(`SELECT g.jid, g.name, s.antilink, s.antispam, s.antiflood, s.welcome_enabled, s.opened
      FROM groups g LEFT JOIN group_settings s ON s.group_jid=g.jid ORDER BY g.name`).all());
  });
  app.get('/api/commands', (req, res) => {
    res.json([...commands.values()].map(({ name, description, category, enabled }) => ({ name, description, category, enabled: enabled !== false })));
  });
  app.get('/api/usage', (req, res) => {
    res.json(db.prepare('SELECT command, user_jid, chat_jid, created_at FROM command_usage ORDER BY id DESC LIMIT 50').all());
  });
  app.post('/api/backup', async (req, res, next) => {
    try {
      const target = await backupDatabase();
      logger.info('Dashboard iniciou backup do banco.');
      res.json({ file: target });
    } catch (error) { next(error); }
  });
  app.use(express.static(new URL('../../dashboard/public', import.meta.url).pathname));
  app.use((error, req, res, next) => {
    logger.error({ err: error }, 'Erro no painel');
    res.status(500).json({ error: 'Erro interno.' });
  });
  const server = app.listen(config.port, config.host, () => {
    logger.info({ host: config.host, port: config.port }, 'Painel administrativo iniciado.');
  });
  return server;
}
