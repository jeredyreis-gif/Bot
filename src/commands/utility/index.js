import axios from 'axios';
import QRCode from 'qrcode';
import { db } from '../../database/index.js';
import { evaluateArithmetic } from '../../utils/math.js';

export const utilityCommands = [
  {
    name: 'calc', aliases: ['calcular'], description: 'Calcula uma expressão aritmética segura', category: 'Utilidades',
    async execute({ sock, chat, args }) {
      try {
        await sock.sendMessage(chat, { text: String(evaluateArithmetic(args.join(' '))) });
      } catch {
        await sock.sendMessage(chat, { text: 'Expressão inválida. Use números e + - * / % ( ). Ex.: .calc (12+4)*3' });
      }
    }
  },
  { name: 'hora', aliases: ['time'], description: 'Mostra data e hora UTC', category: 'Utilidades', async execute({ sock, chat }) {
    await sock.sendMessage(chat, { text: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'UTC' }).format(new Date()) + ' (UTC)' });
  } },
  { name: 'clima', aliases: ['weather'], description: 'Consulta o clima via OpenWeather', category: 'Utilidades', async execute({ sock, chat, args }) {
    if (!process.env.OPENWEATHER_API_KEY) return sock.sendMessage(chat, { text: 'Clima indisponível: configure OPENWEATHER_API_KEY.' });
    const city = args.join(' ').trim();
    if (!city) return sock.sendMessage(chat, { text: 'Uso: .clima <cidade>' });
    const { data } = await axios.get('https://api.openweathermap.org/data/2.5/weather', {
      params: { q: city, appid: process.env.OPENWEATHER_API_KEY, units: 'metric', lang: 'pt_br' }, timeout: 8000
    });
    await sock.sendMessage(chat, { text: `${data.name}: ${data.weather[0].description}, ${Math.round(data.main.temp)}°C (sensação ${Math.round(data.main.feels_like)}°C).` });
  } },
  { name: 'qr', description: 'Gera um QR Code para texto ou URL', category: 'Utilidades', async execute({ sock, chat, args }) {
    const value = args.join(' ');
    if (!value || value.length > 1500) return sock.sendMessage(chat, { text: 'Uso: .qr <texto ou URL> (máximo 1500 caracteres)' });
    const image = await QRCode.toBuffer(value, { type: 'png', width: 512, margin: 2 });
    await sock.sendMessage(chat, { image, caption: 'QR Code' });
  } },
  { name: 'moeda', aliases: ['cambio'], description: 'Converte moeda usando taxas Frankfurter', category: 'Utilidades', async execute({ sock, chat, args }) {
    const [amountRaw, fromRaw, toRaw] = args;
    const amount = Number(amountRaw);
    const from = (fromRaw || '').toUpperCase();
    const to = (toRaw || '').toUpperCase();
    if (!Number.isFinite(amount) || amount <= 0 || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
      return sock.sendMessage(chat, { text: 'Uso: .moeda <valor> <moeda origem> <destino> (ex.: .moeda 10 USD BRL)' });
    }
    const { data } = await axios.get('https://api.frankfurter.app/latest', { params: { amount, from, to }, timeout: 8000 });
    await sock.sendMessage(chat, { text: `${amount} ${from} = ${data.rates[to]} ${to} (taxa de ${data.date}; Frankfurter).` });
  } },
  { name: 'traduzir', aliases: ['translate'], description: 'Traduz texto via serviço LibreTranslate configurado', category: 'Utilidades', async execute({ sock, chat, args }) {
    const [language, ...words] = args;
    const text = words.join(' ');
    const endpoint = process.env.LIBRETRANSLATE_URL;
    if (!endpoint) return sock.sendMessage(chat, { text: 'Tradução indisponível: configure LIBRETRANSLATE_URL.' });
    if (!/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(language || '') || !text || text.length > 3000) {
      return sock.sendMessage(chat, { text: 'Uso: .traduzir <idioma destino> <texto>' });
    }
    const { data } = await axios.post(new URL('/translate', endpoint).toString(), { q: text, source: 'auto', target: language, format: 'text' }, { timeout: 10_000 });
    await sock.sendMessage(chat, { text: data.translatedText });
  } },
  { name: 'lembrete', description: 'Agenda um lembrete (ex.: 10m beber água)', category: 'Utilidades', async execute({ sock, chat, sender, args }) {
    const [duration, ...words] = args;
    const match = /^(\d{1,4})(s|m|h|d)$/.exec(duration || '');
    const message = words.join(' ').trim();
    if (!match || !message) return sock.sendMessage(chat, { text: 'Uso: .lembrete <10s|5m|2h|1d> <mensagem>' });
    const amount = Number(match[1]);
    const multiplier = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2]];
    if (amount * multiplier > 30 * 86_400_000) return sock.sendMessage(chat, { text: 'O limite é 30 dias.' });
    const due = new Date(Date.now() + amount * multiplier).toISOString();
    db.prepare('INSERT INTO reminders(user_jid, chat_jid, message, due_at) VALUES(?, ?, ?, ?)').run(sender, chat, message, due);
    await sock.sendMessage(chat, { text: `Lembrete agendado para ${due}.` });
  } }
];
