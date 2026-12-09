#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 22+ não encontrado. Instale Node.js LTS e tente novamente." >&2
  exit 1
fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 22 )); then
  echo "Node.js 22+ é necessário (encontrado: $(node --version))." >&2
  exit 1
fi
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "FFmpeg é obrigatório. Em Ubuntu/Debian: sudo apt install ffmpeg" >&2
  exit 1
fi

mkdir -p auth data temp logs src/database/backups media
chmod 700 auth
npm install
if [[ ! -f .env ]]; then
  cp .env.example .env
  node --input-type=module -e "import fs from 'node:fs'; import crypto from 'node:crypto'; const p='.env'; let s=fs.readFileSync(p,'utf8'); s=s.replace(/^DASHBOARD_PASSWORD=.*$/m,'DASHBOARD_PASSWORD='+crypto.randomBytes(24).toString('base64url')); s=s.replace(/^DASHBOARD_SECRET=.*$/m,'DASHBOARD_SECRET='+crypto.randomBytes(48).toString('base64url')); fs.writeFileSync(p,s,{mode:0o600});"
  echo "Arquivo .env criado com senha de painel aleatória. Obtenha-a com: grep DASHBOARD_PASSWORD .env"
  echo "Guarde a senha em local seguro e configure OWNER_JIDS antes de iniciar."
fi
npm run migrate
npm run install:check
echo
echo "Instalação concluída. Edite .env e inicie com: npm start"
echo "Painel: configure HOST=127.0.0.1 e acesse via túnel SSH ou proxy HTTPS autenticado."
