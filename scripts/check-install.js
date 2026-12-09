import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error('Node.js 22 ou superior é necessário.');
  process.exitCode = 1;
}
const ffmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
if (ffmpeg.error || ffmpeg.status !== 0) {
  console.error('FFmpeg não encontrado. Instale-o para habilitar conversões de mídia.');
  process.exitCode = 1;
}
for (const path of ['node_modules', 'data', 'auth', 'temp', 'logs', 'src/database/backups']) {
  if (!fs.existsSync(path)) {
    console.error(`Diretório ausente: ${path}`);
    process.exitCode = 1;
  }
}
if (process.exitCode !== 1) console.log('Verificações básicas concluídas.');
