import { generalCommands } from './general/index.js';
import { utilityCommands } from './utility/index.js';
import { gameCommands } from './games/index.js';
import { stickerCommands } from './stickers/index.js';
import { musicCommands } from './music/index.js';
import { adminCommands } from './admin/index.js';
import { aiCommands } from './ai/index.js';

export const commands = new Map(
  [...generalCommands, ...utilityCommands, ...gameCommands, ...stickerCommands, ...musicCommands, ...adminCommands, ...aiCommands]
    .map((command) => [command.name, command])
);
