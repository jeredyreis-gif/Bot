import sharp from 'sharp';
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { config } from '../../config/env.js';

export const stickerCommands = [
  {
    name: 'sticker', aliases: ['s'], description: 'Converte imagem respondida em figurinha', category: 'Figurinhas',
    async execute({ sock, chat, m }) {
      const context = m.message?.extendedTextMessage?.contextInfo;
      const source = m.message?.imageMessage ? m :
        context?.quotedMessage ? {
          message: context.quotedMessage,
          key: { remoteJid: chat, id: context.stanzaId, participant: context.participant, fromMe: false }
        } : null;
      if (!source) return sock.sendMessage(chat, { text: 'Envie ou responda a uma imagem com .sticker.' });
      const input = await downloadMediaMessage(source, 'buffer', {});
      if (input.length > config.maxMediaBytes) throw new Error('Imagem excede o limite configurado.');
      const output = await sharp(input, { limitInputPixels: 40_000_000 })
        .rotate().resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .webp({ quality: 82, effort: 5 }).toBuffer();
      await sock.sendMessage(chat, { sticker: output });
    }
  }
];
