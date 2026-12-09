import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { handleMessage } from '../handlers/message.js';
import { db } from '../database/index.js';

export function createBot() {
  let socket = null;
  let reconnectTimer = null;
  let retries = 0;
  let stopped = false;
  let connecting = false;
  let pairingRequested = false;
  const state = { connected: false, qr: null, pairingCode: null, lastDisconnect: null, startedAt: null };

  async function connect() {
    if (stopped || connecting || socket) return;
    connecting = true;
    try {
      fs.mkdirSync(config.authDir, { recursive: true, mode: 0o700 });
      const { state: authState, saveCreds } = await useMultiFileAuthState(config.authDir);
      const { version } = await fetchLatestBaileysVersion();
      socket = makeWASocket({
        version,
        auth: authState,
        logger: logger.child({ component: 'baileys' }),
        printQRInTerminal: false,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        connectTimeoutMs: 60_000,
        defaultQueryTimeoutMs: 60_000
      });
      socket.ev.on('creds.update', saveCreds);
      socket.ev.on('connection.update', async (update) => {
        if (update.qr) {
          state.qr = update.qr;
          qrcode.generate(update.qr, { small: true });
          logger.info('Leia o QR acima para conectar o WhatsApp.');
        }
        if (update.connection === 'open') {
          state.connected = true;
          state.qr = null;
          state.pairingCode = null;
          state.startedAt = new Date().toISOString();
          retries = 0;
          logger.info('WhatsApp conectado.');
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        if (update.connection === 'close') {
          const statusCode = update.lastDisconnect?.error?.output?.statusCode;
          state.connected = false;
          state.qr = null;
          state.pairingCode = null;
          pairingRequested = false;
          state.lastDisconnect = new Date().toISOString();
          const loggedOut = statusCode === DisconnectReason.loggedOut;
          logger.warn({ statusCode }, loggedOut ? 'Sessão encerrada; autentique novamente.' : 'Conexão fechada.');
          socket = null;
          if (!stopped && !loggedOut) {
            const delay = Math.min(1000 * (2 ** retries++), 60_000);
            reconnectTimer = setTimeout(() => void connect(), delay);
          }
        }
        if (update.connection === 'connecting' && config.phone && !authState.creds.registered && !pairingRequested) {
          pairingRequested = true;
          try {
            state.pairingCode = await socket.requestPairingCode(config.phone);
            logger.info('Código de pareamento disponível somente no painel autenticado.');
          } catch (error) {
            pairingRequested = false;
            logger.error({ err: error }, 'Não foi possível gerar código de pareamento.');
          }
        }
      });
      socket.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const message of messages) {
          try { await handleMessage(socket, message); }
          catch (error) { logger.error({ err: error }, 'Falha ao processar mensagem'); }
        }
      });
      socket.ev.on('group-participants.update', async (event) => {
        try {
          const settings = db.prepare('SELECT * FROM group_settings WHERE group_jid=?').get(event.id);
          if (event.action !== 'add' && event.action !== 'remove') return;
          if (event.action === 'add') {
            const metadata = await socket.groupMetadata(event.id);
            if (metadata.participants.some((participant) => participant.id === socket.user?.id && ['admin', 'superadmin'].includes(participant.admin))) {
              for (const jid of event.participants) {
                if (db.prepare('SELECT 1 FROM banned_users WHERE group_jid=? AND user_jid=?').get(event.id, jid)) {
                  await socket.groupParticipantsUpdate(event.id, [jid], 'remove');
                  db.prepare('INSERT INTO audit_logs(actor_jid, group_jid, action, details) VALUES(?, ?, ?, ?)').run(socket.user?.id || 'system', event.id, 'blocked_rejoin', jid);
                  continue;
                }
                if (settings?.welcome_enabled) {
                  const text = settings.welcome_text.replaceAll('{user}', `@${jid.split('@')[0]}`);
                  await socket.sendMessage(event.id, { text, mentions: [jid] });
                }
              }
              return;
            }
          }
          if (!settings?.welcome_enabled) return;
          const template = event.action === 'add' ? settings.welcome_text : settings.goodbye_text;
          for (const jid of event.participants) {
            const text = template.replaceAll('{user}', `@${jid.split('@')[0]}`);
            await socket.sendMessage(event.id, { text, mentions: [jid] });
          }
        } catch (error) {
          logger.error({ err: error }, 'Falha ao enviar mensagem automática do grupo');
        }
      });
    } catch (error) {
      logger.error({ err: error }, 'Falha ao iniciar conexão Baileys');
      socket?.end(error);
      socket = null;
      if (!stopped) {
        const delay = Math.min(1000 * (2 ** retries++), 60_000);
        reconnectTimer = setTimeout(() => void connect(), delay);
      }
    } finally {
      connecting = false;
    }
  }

  return {
    start: connect,
    getSocket: () => socket,
    getStatus: () => ({ ...state, connected: Boolean(socket && state.connected), retries }),
    async stop() {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = null;
      if (socket) {
        const current = socket;
        socket = null;
        current.end(undefined);
      }
      state.connected = false;
    }
  };
}
