CREATE TABLE users (
  jid TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  reputation INTEGER NOT NULL DEFAULT 0,
  preferences TEXT NOT NULL DEFAULT '{}',
  stats TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE groups (
  jid TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE group_settings (
  group_jid TEXT PRIMARY KEY REFERENCES groups(jid) ON DELETE CASCADE,
  welcome_enabled INTEGER NOT NULL DEFAULT 0,
  welcome_text TEXT NOT NULL DEFAULT 'Bem-vindo(a), {user}!',
  goodbye_text TEXT NOT NULL DEFAULT 'Até mais, {user}!',
  rules TEXT NOT NULL DEFAULT '',
  antilink INTEGER NOT NULL DEFAULT 0,
  antispam INTEGER NOT NULL DEFAULT 0,
  antiflood INTEGER NOT NULL DEFAULT 0,
  opened INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE warnings (
  id INTEGER PRIMARY KEY,
  group_jid TEXT NOT NULL REFERENCES groups(jid) ON DELETE CASCADE,
  user_jid TEXT NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  actor_jid TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE banned_users (
  group_jid TEXT NOT NULL REFERENCES groups(jid) ON DELETE CASCADE,
  user_jid TEXT NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
  actor_jid TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_jid, user_jid)
);
CREATE TABLE command_usage (
  id INTEGER PRIMARY KEY,
  command TEXT NOT NULL,
  user_jid TEXT NOT NULL,
  chat_jid TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE stickers (
  id INTEGER PRIMARY KEY,
  owner_jid TEXT NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
  file_hash TEXT NOT NULL,
  pack TEXT NOT NULL DEFAULT 'Favoritos',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(owner_jid, file_hash)
);
CREATE TABLE favorites (
  id INTEGER PRIMARY KEY,
  user_jid TEXT NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_jid, kind, value)
);
CREATE TABLE playlists (
  id INTEGER PRIMARY KEY,
  user_jid TEXT NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
  name TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE game_sessions (
  id TEXT PRIMARY KEY,
  chat_jid TEXT NOT NULL,
  game TEXT NOT NULL,
  state TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE game_scores (
  user_jid TEXT NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
  game TEXT NOT NULL,
  wins INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(user_jid, game)
);
CREATE TABLE user_inventory (
  user_jid TEXT NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
  item TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  PRIMARY KEY(user_jid, item)
);
CREATE TABLE achievements (
  user_jid TEXT NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
  achievement TEXT NOT NULL,
  earned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_jid, achievement)
);
CREATE TABLE reminders (
  id INTEGER PRIMARY KEY,
  user_jid TEXT NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
  chat_jid TEXT NOT NULL,
  message TEXT NOT NULL,
  due_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE TABLE bot_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE scheduled_tasks (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  due_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY,
  actor_jid TEXT NOT NULL,
  group_jid TEXT,
  action TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE dashboard_sessions (
  id TEXT PRIMARY KEY,
  csrf_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_command_usage_created ON command_usage(created_at DESC);
CREATE INDEX idx_command_usage_chat ON command_usage(chat_jid, created_at DESC);
CREATE INDEX idx_reminders_due ON reminders(sent_at, due_at);
CREATE INDEX idx_game_sessions_chat ON game_sessions(chat_jid, status);
CREATE INDEX idx_warnings_group_user ON warnings(group_jid, user_jid);
