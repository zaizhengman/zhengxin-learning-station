import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const FOLLOW_STATUSES = [
  { value: 'none', label: '未跟进' },
  { value: 'added_wechat', label: '已加微信' },
  { value: 'in_group', label: '已进群' },
  { value: 'trial', label: '已试训' },
  { value: 'paid', label: '已报班' },
];

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [salt, expected] = String(stored).split(':');
    const actual = crypto.scryptSync(String(password), salt, 64);
    const exp = Buffer.from(expected, 'hex');
    return exp.length === actual.length && crypto.timingSafeEqual(actual, exp);
  } catch { return false; }
}

export function openDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const dbFile = path.join(dataDir, 'learning.db');
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identifier TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      follow_status TEXT NOT NULL DEFAULT 'none',
      source TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      last_login_at TEXT,
      last_seen_at TEXT
    );
    CREATE TABLE IF NOT EXISTS profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      identity TEXT NOT NULL DEFAULT '',
      education TEXT NOT NULL DEFAULT '',
      major TEXT NOT NULL DEFAULT '',
      experience TEXT NOT NULL DEFAULT '',
      goal TEXT NOT NULL DEFAULT '',
      daily_time TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS assessments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      answers TEXT NOT NULL,
      score INTEGER NOT NULL,
      total INTEGER NOT NULL,
      level INTEGER NOT NULL,
      level_label TEXT NOT NULL DEFAULT '',
      start_chapter INTEGER NOT NULL DEFAULT 0,
      suggested_class TEXT NOT NULL DEFAULT '',
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS progress (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      path TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      chapter INTEGER,
      book_key TEXT,
      first_seen TEXT NOT NULL,
      last_seen TEXT NOT NULL,
      PRIMARY KEY (user_id, path)
    );
    CREATE TABLE IF NOT EXISTS checkins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, day)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_assessments_user ON assessments(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_progress_user ON progress(user_id);
    CREATE INDEX IF NOT EXISTS idx_checkins_user ON checkins(user_id, day);
  `);
  // 首次启动创建管理员。账号 admin；默认密码可用环境变量 ZX_ADMIN_PASSWORD 覆盖。
  const admin = db.prepare("SELECT id FROM users WHERE identifier = 'admin'").get();
  if (!admin) {
    if (!process.env.ZX_ADMIN_PASSWORD && process.env.NODE_ENV === 'production') {
      throw new Error('生产环境首次启动必须设置 ZX_ADMIN_PASSWORD；禁止使用默认管理员密码。');
    }
    const password = process.env.ZX_ADMIN_PASSWORD || 'zx-admin-2026';
    db.prepare(`INSERT INTO users (identifier, name, password_hash, role, source, created_at) VALUES (?, ?, ?, 'admin', 'system', ?)`)
      .run('admin', '管理员', hashPassword(password), new Date().toISOString());
    if (!process.env.ZX_ADMIN_PASSWORD && process.env.NODE_ENV !== 'production') {
      // 仅首次写入提示文件，方便本地找到后台密码
      try {
        fs.writeFileSync(path.join(dataDir, '管理员初始密码.txt'),
          '管理员账号：admin\n初始密码：zx-admin-2026\n\n这是本地 V1 的演示初始密码，仅用于本机访问；上线前请改掉。\n', 'utf8');
      } catch { /* ignore */ }
    }
  }
  return db;
}
