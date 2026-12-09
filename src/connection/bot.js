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
