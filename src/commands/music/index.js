import axios from 'axios';

export const musicCommands = [
  {
    name: 'spotify', aliases: ['music', 'play'], description: 'Pesquisa faixas oficiais no Spotify (não baixa nem reproduz)', category: 'Música',
    async execute({ sock, chat, args }) {
      const query = args.join(' ').trim();
      if (!query) return sock.sendMessage(chat, { text: 'Uso: .spotify <música ou artista>' });
      if (!process.env.SPOTIFY_CLIENT_ID || !process.env.SPOTIFY_CLIENT_SECRET) {
        return sock.sendMessage(chat, { text: 'Pesquisa Spotify indisponível: configure SPOTIFY_CLIENT_ID e SPOTIFY_CLIENT_SECRET.' });
      }
      const credentials = Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString('base64');
      const token = await axios.post('https://accounts.spotify.com/api/token', 'grant_type=client_credentials', {
        headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 8000
      });
      const result = await axios.get('https://api.spotify.com/v1/search', {
        params: { q: query, type: 'track', limit: 5 },
        headers: { Authorization: `Bearer ${token.data.access_token}` }, timeout: 8000
      });
      const tracks = result.data.tracks.items;
      if (!tracks.length) return sock.sendMessage(chat, { text: 'Nenhuma faixa encontrada.' });
      const text = tracks.map((track) => `*${track.name}* — ${track.artists.map((a) => a.name).join(', ')}\n${track.external_urls.spotify}`).join('\n\n');
      await sock.sendMessage(chat, { text: `${text}\n\nLinks oficiais; nenhuma faixa foi reproduzida ou baixada.` });
    }
  }
];
