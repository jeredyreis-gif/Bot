import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pidFile = path.join(root, 'bot.pid');
if (!fs.existsSync(pidFile)) {
  console.log('Nenhum arquivo PID encontrado; o bot pode não estar iniciado.');
  process.exit(0);
}
const pid = Number(fs.readFileSync(pidFile, 'utf8').trim());
try {
  const cwd = fs.realpathSync(`/proc/${pid}/cwd`);
  const args = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8');
  if (cwd !== root || !args.includes('index.js')) throw new Error('PID não corresponde ao processo deste projeto.');
  process.kill(pid, 'SIGTERM');
  console.log(`Sinal de encerramento enviado ao processo ${pid}.`);
} catch (error) {
  if (error.code === 'ENOENT' || error.code === 'ESRCH') {
    fs.unlinkSync(pidFile);
    console.log('PID obsoleto removido.');
  } else {
    console.error(error.message);
    process.exitCode = 1;
  }
}
