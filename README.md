# Bot WhatsApp modular

Projeto Node.js ES Modules baseado em Baileys. Esta entrega implementa uma base executável (conexão, armazenamento, painel autenticado, comandos indicados abaixo) e mantém indisponíveis as capacidades que ainda não têm integração pronta — não simula resultados nem afirma reproduzir mídia.

## Requisitos

- Node.js 22 LTS ou superior (Baileys 7.x e better-sqlite3 12.x; compatibilidade peer verificada).
- FFmpeg disponível no `PATH` para processamento futuro de mídia; conversão de imagem estática para sticker usa Sharp.
- Linux/Ubuntu/VPS; em Termux use Node.js suportado pelo ambiente e instale `ffmpeg`, `python`, `make` e `clang` para módulos nativos.

Dependências principais instaladas por `npm install`: `@whiskeysockets/baileys` 7.x, `better-sqlite3` 12.x, Express 5, Sharp, Pino, Axios e dotenv.

## Instalação

```sh
cd bot-whatsapp
./install.sh
```

O instalador valida Node.js e FFmpeg, instala dependências, cria diretórios, gera `.env` com senha e segredo aleatórios se ainda não existir e executa as migrações. Ele não sobrescreve `.env`, banco nem sessão existentes. Em Ubuntu/Debian, instale os pré-requisitos com `sudo apt install ffmpeg python3 make g++`.

Edite `.env`: defina `OWNER_JIDS` com JIDs autorizados separados por vírgula; o número usado em `BOT_PHONE` é somente dígitos e habilita o pareamento. O instalador gera uma senha aleatória para o painel; consulte-a localmente com `grep '^DASHBOARD_PASSWORD=' .env`. Não compartilhe esse arquivo.

Inicie com `npm start`; desenvolvimento com `npm run dev`. Na primeira conexão, escaneie o QR exibido no terminal usando WhatsApp → Dispositivos conectados → Conectar dispositivo. Alternativamente, informe `BOT_PHONE` e consulte o código de pareamento no painel autenticado. Credenciais ficam em `auth/`, não são registradas nos logs e não devem ser publicadas ou copiadas para backups externos sem criptografia.

## Painel

Por padrão, escuta apenas em `127.0.0.1:3000`. Abra localmente ou via túnel SSH (`ssh -L 3000:127.0.0.1:3000 usuario@servidor`) e autentique usando os valores do `.env`. O painel usa cookie HttpOnly/SameSite Strict, sessão persistida no SQLite, token CSRF em operações mutáveis, Helmet e rate limit. Para publicar atrás de proxy HTTPS, configure `DASHBOARD_SECURE_COOKIE=true`; nunca exponha a porta diretamente à internet.

O painel apresenta estado, QR/código, estatísticas, grupos, uso recente e backup. O painel ainda não oferece edição de configurações dos grupos, logs ao vivo, gestão de administradores ou toggles de módulos.

## Comandos implementados

- Geral: `.menu`, `.help`, `.ping`, `.info`, `.status`, `.owner`, `.perfil`, `.rank`, `.level`, `.afk`, `.report`, `.feedback`.
- Utilidades: `.calc`, `.hora`, `.clima` (chave OpenWeather), `.qr`, `.lembrete`, `.moeda` (taxas Frankfurter), `.traduzir` (LibreTranslate configurado).
- Jogos: `.adivinha`, `.numero`, `.caraoucoroa`, `.moeda`, `.ranking`.
- Figurinhas: `.sticker`/`.s` converte imagem estática enviada ou citada em WebP. Vídeo, GIF, `.toimg`, pacotes, marca d'água e remoção de fundo ainda não estão implementados.
- Música: `.spotify`/`.music`/`.play` pesquisa no Spotify e retorna links oficiais. Não baixa nem reproduz faixas.
- IA: `.ia`/`.ask` usa endpoint compatível com OpenAI quando configurado, com limites básicos por usuário e conversa.
- Grupo: `.abrir`, `.fechar`, `.promover`, `.rebaixar`, `.kick`, `.ban`, `.unban`, `.add`, `.warn`, `.warnings`, `.unwarn`, `.link`, `.marcar`/`.marcar2`, `.setname`, `.setdesc`, `.setregras`, `.setwelcome`, `.setgoodbye`, `.antilink`, `.antispam`, `.antiflood`, `.bemvindo`, `.regras`. Usuário e bot precisam ter as permissões adequadas; alterações administrativas são auditadas. Boas-vindas/saída e proteção de links, repetição e flood são persistidas por grupo.
- Proprietário: `.dbstatus`, `.backup`, `.stats`, `.users`, `.groups` (restritos ao `OWNER_JIDS`).

Configure `OPENWEATHER_API_KEY` para clima, `SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET` para pesquisa musical, `OPENAI_API_KEY` (e opcionalmente endpoint/modelo) para IA e `LIBRETRANSLATE_URL` para tradução. A pesquisa Spotify exige credenciais do Spotify Developer Dashboard. Sem chave, o comando informa indisponibilidade sem inventar dados.

## Dados e operações

SQLite fica em `data/bot.sqlite`; migrações são versionadas por `PRAGMA user_version`. FK, WAL e consultas preparadas são habilitados. `npm run migrate` aplica o schema e `npm run backup` cria cópia consistente em `src/database/backups/`. `npm run stop` envia SIGTERM apenas ao processo deste projeto. Backups não incluem sessão nem `.env`; proteja os arquivos e defina retenção externa.

Tabelas incluem usuários, grupos e configuração, avisos/banimentos, uso de comandos, stickers/favoritos/playlists, jogos e pontuação, inventário/conquistas, lembretes, tarefas agendadas, configurações, auditoria e sessões do painel.

## Manutenção

```sh
npm test
npm run backup
npm run stop
```

No VPS, use um supervisor (systemd/pm2) com reinício controlado e permissões de usuário restritas. Em Termux, mantenha o processo no foreground ou use `tmux`; Android pode suspender processos em background. Faça backups periódicos e nunca versione `.env`, `auth/`, banco ou logs.

## Escopo e segurança

Esta versão não reivindica implementar toda a lista solicitada. Ainda faltam: áudio/vídeo/GIF e ferramentas avançadas de stickers; catálogo completo de jogos/RPG/conquistas; resumo, tradução e análise/geração de mídia via IA; CEP, encurtador, pesquisa web e download; vários comandos de grupos/avisos; gestão de módulos e API keys pelo painel; logs em tempo real e rotação automática de arquivos de log. Não há downloads por scraping nem execução de comandos de terminal recebidos. Use a automação conforme termos e limites do WhatsApp.
