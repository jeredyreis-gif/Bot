import { backupDatabase } from '../src/database/index.js';
const file = await backupDatabase();
console.log(`Backup criado: ${file}`);
