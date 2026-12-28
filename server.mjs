import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb, hashPassword, verifyPassword, FOLLOW_STATUSES } from './lib/db.mjs';
import { buildCatalog } from './lib/catalog.mjs';
import { publicQuestions, gradeAssessment } from './lib/assessment.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const COURSE_DIR = path.join(ROOT, 'course');
const DATA_DIR = path.join(ROOT, 'data');
const PORT = Number(process.env.ZX_PORT || process.env.PORT || 8788);
const HOST = process.env.ZX_HOST || '127.0.0.1';
const SESSION_DAYS = 30;

const db = openDb(DATA_DIR);
const catalog = buildCatalog(COURSE_DIR);
const allBooks = catalog.chapters.flatMap((c) => c.books.map((b) => ({ ...b, chapter: c.num, chapterTitle: c.title })));
const bookByKey = new Map(allBooks.map((b) => [b.key, b]));
const bookById = new Map(allBooks.map((b) => [b.id, b]));
const bookByCode = new Map(allBooks.filter((b) => /^\d/.test(String(b.code))).map((b) => [String(b.code), b]));
const chapterByNum = new Map(catalog.chapters.map((c) => [c.num, c]));
const PUBLIC_KEYS = new Set(allBooks.map((b) => b.key));

// 旧版把完整路径当 book_key（含版本号）。升级为 data.js 的永久 key；只迁移一次，旧记录不丢。
try {
  for (const r of db.prepare('SELECT user_id, path, book_key FROM progress').all()) {
    if (!bookById.has(r.book_key)) {
      const b = bookByKey.get(r.path);
      if (b) db.prepare('UPDATE progress SET book_key = ? WHERE user_id = ? AND path = ?').run(b.id, r.user_id, r.path);
    }
  }
} catch { /* ignore migration errors */ }

function enrichResult(result) {
  if (!result || typeof result !== 'object') return result;
  const pick = (code) => {
    const b = bookByCode.get(String(code || ''));
    return b ? { code: b.code, title: b.title, chapter: b.chapter, url: b.url } : null;
  };
  return {
    ...result,
    firstBook: pick(result.firstBookCode),
    mainFirstBook: pick(result.mainFirstBookCode),
  };
}

const FOLLOW_VALUES = new Set(FOLLOW_STATUSES.map((s) => s.value));
const PROFILE_FIELDS = ['identity', 'education', 'major', 'experience', 'goal', 'daily_time'];
const PROFILE_OPTIONS = {
  identity: ['在校生', '应届生', '转行中', '在职人员', '其他'],
  education: ['初中', '高中/中专', '大专', '本科及以上'],
  major: ['工科相关', '非工科'],
  experience: ['零基础', '了解一点', '做过实验/课程设计', '有现场经验'],
  goal: ['转行进阶', '在职提升', '就业准备', '兴趣了解'],
  daily_time: ['30 分钟以内', '30–60 分钟', '1–2 小时', '2 小时以上'],
};

function nowIso() { return new Date().toISOString(); }
function localDay(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function setSessionCookie(res, token, maxAge = SESSION_DAYS * 86400) {
  const secure = process.env.NODE_ENV === 'production' || process.env.ZX_COOKIE_SECURE === '1';
  res.setHeader('Set-Cookie', `zx_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}
function clearSessionCookie(res) { setSessionCookie(res, '', 0); }

function sessionUser(req, res) {
  const token = parseCookies(req).zx_session;
  if (!token) return null;
  const row = db.prepare(`SELECT u.*, s.expires_at AS session_expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`).get(token);
  if (!row) return null;
  if (Date.parse(row.session_expires) < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  // 高频请求不反复写 last_seen_at：最多 5 分钟更新一次，降低 SQLite 写锁压力。
  const lastSeen = Date.parse(row.last_seen_at || '');
  if (!lastSeen || Date.now() - lastSeen > 5 * 60 * 1000) {
    try { db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(nowIso(), row.id); } catch { /* ignore */ }
  }
  return row;
}
function publicUser(row) {
  return { id: row.id, identifier: row.identifier, name: row.name, role: row.role, follow_status: row.follow_status, source: row.source, created_at: row.created_at, last_login_at: row.last_login_at, last_seen_at: row.last_seen_at };
}
function issueSession(userId, res) {
  const token = crypto.randomBytes(32).toString('hex');
  const created = new Date();
  const expires = new Date(created.getTime() + SESSION_DAYS * 86400000);
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(token, userId, created.toISOString(), expires.toISOString());
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(created.toISOString(), userId);
  setSessionCookie(res, token);
}
function cleanText(v, max = 100) { return String(v ?? '').trim().slice(0, max); }
function parseJson(s, fallback = null) { try { return JSON.parse(s); } catch { return fallback; } }

function getProfile(userId) {
  return db.prepare('SELECT user_id, identity, education, major, experience, goal, daily_time, updated_at FROM profiles WHERE user_id = ?').get(userId) || null;
}
function getLatestAssessment(userId) {
  const row = db.prepare('SELECT id, answers, score, total, level, level_label, start_chapter, suggested_class, result_json, created_at FROM assessments WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId);
  if (!row) return null;
  const result = enrichResult(parseJson(row.result_json, null));
  return {
    id: row.id, score: row.score, total: row.total, level: row.level, levelLabel: row.level_label,
    startChapter: row.start_chapter, suggestedClass: row.suggested_class,
    createdAt: row.created_at, result,
  };
}
function getCheckinStats(userId) {
  const days = db.prepare('SELECT COUNT(*) AS c FROM checkins WHERE user_id = ?').get(userId).c;
  const today = db.prepare('SELECT 1 AS ok FROM checkins WHERE user_id = ? AND day = ?').get(userId, localDay());
  return { days, todayChecked: !!today };
}
function getLearnStats(userId) {
  const visited = db.prepare('SELECT COUNT(DISTINCT book_key) AS c FROM progress WHERE user_id = ? AND book_key IS NOT NULL').get(userId).c;
  const rows = db.prepare('SELECT path, title, chapter, book_key, first_seen, last_seen FROM progress WHERE user_id = ? ORDER BY last_seen DESC').all(userId);
  return { visitedBooks: visited, totalBooks: catalog.bookCount, progressRows: rows, ...getCheckinStats(userId) };
}

function sessionPayload(user) {
  const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  const profile = getProfile(user.id);
  const assessment = getLatestAssessment(user.id);
  const ls = getLearnStats(user.id);
  return {
    user: publicUser(fresh),
    profile,
    assessment,
    stats: { visitedBooks: ls.visitedBooks, totalBooks: ls.totalBooks, checkinDays: ls.days, todayChecked: ls.todayChecked },
  };
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('请求内容过大'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('JSON 格式不正确'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
function sendJson(res, status, data, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}
function sendError(res, status, message) { sendJson(res, status, { error: message }); }

function requireUser(req, res) {
  const user = sessionUser(req, res);
  if (!user) { sendError(res, 401, '请先登录'); return null; }
  return user;
}
function requireAdmin(req, res) {
  const user = requireUser(req, res);
  if (!user) return null;
  if (user.role !== 'admin') { sendError(res, 403, '仅管理员可访问'); return null; }
  return user;
}

function adminUserRows() {
  const users = db.prepare(`SELECT u.*, p.identity, p.education, p.major, p.experience, p.goal, p.daily_time FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.role = 'user' ORDER BY u.id DESC`).all();
  // 列表用分组查询，避免按用户逐条查询（N+1）。
  const latestByUser = new Map();
  for (const a of db.prepare('SELECT id, user_id, score, total, level, level_label, start_chapter, suggested_class, result_json, created_at FROM assessments ORDER BY id ASC').all()) {
    latestByUser.set(a.user_id, a);
  }
  const visitedByUser = new Map(db.prepare('SELECT user_id, COUNT(DISTINCT book_key) AS c FROM progress WHERE book_key IS NOT NULL GROUP BY user_id').all().map((r) => [r.user_id, r.c]));
  const checkinsByUser = new Map(db.prepare('SELECT user_id, COUNT(*) AS c FROM checkins GROUP BY user_id').all().map((r) => [r.user_id, r.c]));
  return users.map((u) => {
    const a = latestByUser.get(u.id);
    const latest = a ? { ...a, levelLabel: a.level_label, startChapter: a.start_chapter, suggestedClass: a.suggested_class, createdAt: a.created_at, result: enrichResult(parseJson(a.result_json, null)) } : null;
    const visited = visitedByUser.get(u.id) || 0;
    const checkins = checkinsByUser.get(u.id) || 0;
    return {
      id: u.id, name: u.name, phone: u.identifier, source: u.source,
      created_at: u.created_at, last_login_at: u.last_login_at, last_seen_at: u.last_seen_at,
      follow_status: u.follow_status || 'none',
      profile: { identity: u.identity || '', education: u.education || '', major: u.major || '', experience: u.experience || '', goal: u.goal || '', daily_time: u.daily_time || '' },
      assessment: latest ? {
        score: latest.score, total: latest.total, level: latest.level, levelLabel: latest.levelLabel,
        startChapter: latest.startChapter, suggestedClass: latest.suggestedClass, createdAt: latest.createdAt,
        summary: latest.result?.summary || '', strong: latest.result?.strong || [], weak: latest.result?.weak || [],
      } : null,
      visitedBooks: visited, checkinDays: checkins,
    };
  });
}
function adminOverview() {
  const users = adminUserRows();
  const today = localDay();
  const counts = { total: users.length, assessed: 0, todayNew: 0, activeLearners: 0, active7d: 0, checkinToday: 0, byFollow: {} };
  for (const s of FOLLOW_STATUSES) counts.byFollow[s.value] = 0;
  const todayRows = db.prepare('SELECT user_id FROM checkins WHERE day = ?').all(today);
  const todaySet = new Set(todayRows.map((r) => r.user_id));
  const sevenDaysAgo = Date.now() - 7 * 86400000;
  for (const u of users) {
    if (u.assessment) counts.assessed++;
    if (localDay(new Date(u.created_at)) === today) counts.todayNew++;
    if (u.visitedBooks > 0) counts.activeLearners++;
    if (u.last_seen_at && Date.parse(u.last_seen_at) >= sevenDaysAgo) counts.active7d++;
    if (todaySet.has(u.id)) counts.checkinToday++;
    counts.byFollow[u.follow_status] = (counts.byFollow[u.follow_status] || 0) + 1;
  }
  return { counts, users, followStatuses: FOLLOW_STATUSES, today };
}
function csvEscape(v) {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
function csvForUsers(rows) {
  const headers = ['ID', '姓名', '手机号', '来源', '注册时间', '测评分数', '测评等级', '建议起点关', '建议班型', '身份', '学历', '专业', '电气基础', '目标', '每天学习时间', '跟进状态', '已浏览册数', '打卡天数', '最近登录', '最近访问'];
  const lines = [headers.map(csvEscape).join(',')];
  for (const u of rows) {
    const a = u.assessment;
    lines.push([
      u.id, u.name, u.phone, u.source, u.created_at,
      a ? `${a.score}/${a.total}` : '', a ? a.levelLabel : '', a ? a.startChapter : '', a ? a.suggestedClass : '',
      u.profile.identity, u.profile.education, u.profile.major, u.profile.experience, u.profile.goal, u.profile.daily_time,
      FOLLOW_STATUSES.find((s) => s.value === u.follow_status)?.label || u.follow_status,
      u.visitedBooks, u.checkinDays, u.last_login_at || '', u.last_seen_at || '',
    ].map(csvEscape).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function buildLearnOverview(user) {
  const rows = db.prepare('SELECT path, title, chapter, book_key, first_seen, last_seen FROM progress WHERE user_id = ? ORDER BY last_seen DESC').all(user.id);
  const seen = new Map(rows.filter((r) => r.book_key).map((r) => [r.book_key, r]));
  const assessment = getLatestAssessment(user.id);
  const suggestedStart = assessment ? assessment.startChapter : null;
  const chapters = catalog.chapters.map((c) => {
    const seenCount = c.books.filter((b) => seen.has(b.id)).length;
    return {
      num: c.num, name: c.name, title: c.title, sub: c.sub,
      hubUrl: c.hubUrl, hubVisited: rows.some((r) => r.path === c.hubKey),
      total: c.total, visited: seenCount, percent: c.total ? Math.round((seenCount / c.total) * 100) : 0,
      books: c.books.map((b) => ({ id: b.id, code: b.code, title: b.title, pages: b.pages || null, url: b.url, key: b.key, visited: seen.has(b.id), last_seen: seen.get(b.id)?.last_seen || null })),
    };
  });
  const recent = rows.slice(0, 10).map((r) => ({ path: r.path, title: r.title || bookById.get(r.book_key)?.title || '', url: encodePath(r.path), chapter: r.chapter, last_seen: r.last_seen, isBook: !!r.book_key }));
  return { chapters, stats: { visitedBooks: seen.size, totalBooks: catalog.bookCount, ...getCheckinStats(user.id) }, recent, suggestedStart, assessment: assessment ? { score: assessment.score, total: assessment.total, levelLabel: assessment.levelLabel, startChapter: assessment.startChapter, suggestedClass: assessment.suggestedClass } : null };
}
function encodePath(p) { return p.split('/').map((x) => encodeURIComponent(x)).join('/'); }

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf', '.yaml': 'text/plain; charset=utf-8', '.yml': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.map': 'application/json',
};
function serveFile(res, filePath, { injectTracker = false, status = 200 } = {}) {
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404 · 没有找到这个页面'); return; }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    if (injectTracker && ext === '.html') {
      fs.readFile(filePath, 'utf8', (e2, html) => {
        if (e2) { res.writeHead(500); res.end('读取页面失败'); return; }
        const script = '\n<script src="/tracker.js" defer></script>\n';
        const out = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, script + '</body>') : html + script;
        const buf = Buffer.from(out, 'utf8');
        res.writeHead(status, { 'Content-Type': mime, 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
        res.end(buf);
      });
      return;
    }
    res.writeHead(status, { 'Content-Type': mime, 'Content-Length': st.size, 'Cache-Control': ext === '.html' || ext === '.css' || ext === '.js' ? 'no-store' : 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(filePath).pipe(res);
  });
}
const PAGE_MAP = {
  '/': 'index.html', '/login': 'login.html', '/register': 'register.html', '/onboarding': 'onboarding.html',
  '/assessment': 'assessment.html', '/result': 'result.html', '/learn': 'learn.html', '/me': 'me.html', '/admin': 'admin.html',
};
function servePage(res, pathname) {
  const name = PAGE_MAP[pathname];
  if (!name) return false;
  serveFile(res, path.join(PUBLIC_DIR, name));
  return true;
}

async function handleApi(req, res, url) {
  const p = url.pathname; const method = req.method;
  // 状态变更请求：浏览器带 Origin 时必须同源（防简单跨站提交）；无 Origin 的本地脚本/测试放行。
  if (method !== 'GET' && method !== 'HEAD' && req.headers.origin) {
    let same = false;
    try { same = new URL(req.headers.origin).host === req.headers.host; } catch { /* invalid origin */ }
    if (!same) return sendError(res, 403, '跨站请求被拒绝');
  }
  if (p === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'zhengxin-learning-station', version: 'local-v1', books: catalog.bookCount, bookPages: catalog.bookPages, chapters: catalog.chapters.length, time: nowIso() });
  }
  // Session
  if (p === '/api/session' && method === 'GET') {
    const user = sessionUser(req, res);
    if (!user) return sendJson(res, 200, { user: null });
    return sendJson(res, 200, sessionPayload(user));
  }
  if (p === '/api/auth/register' && method === 'POST') {
    const body = await readBody(req);
    const name = cleanText(body.name, 30);
    const phone = cleanText(body.phone, 20);
    const password = String(body.password || '');
    const source = cleanText(body.source || url.searchParams.get('src') || 'local', 80);
    if (name.length < 1) return sendError(res, 400, '请填写姓名');
    if (!/^1\d{10}$/.test(phone)) return sendError(res, 400, '请输入 11 位手机号');
    if (password.length < 6) return sendError(res, 400, '密码至少 6 位');
    if (db.prepare('SELECT id FROM users WHERE identifier = ?').get(phone)) return sendError(res, 409, '这个手机号已经注册了，直接登录吧');
    const info = db.prepare('INSERT INTO users (identifier, name, password_hash, role, source, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(phone, name, hashPassword(password), 'user', source, nowIso());
    const userId = Number(info.lastInsertRowid);
    issueSession(userId, res);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return sendJson(res, 201, sessionPayload(user));
  }
  if (p === '/api/auth/login' && method === 'POST') {
    const body = await readBody(req);
    const id = cleanText(body.identifier || body.phone || body.account, 60);
    const password = String(body.password || '');
    const u = db.prepare('SELECT * FROM users WHERE identifier = ?').get(id);
    if (!u || !verifyPassword(password, u.password_hash)) return sendError(res, 401, '账号或密码不正确');
    issueSession(u.id, res);
    return sendJson(res, 200, sessionPayload(u));
  }
  if (p === '/api/auth/logout' && method === 'POST') {
    const token = parseCookies(req).zx_session;
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    clearSessionCookie(res);
    return sendJson(res, 200, { ok: true });
  }
  if (p === '/api/profile' && method === 'POST') {
    const user = requireUser(req, res); if (!user) return;
    const body = await readBody(req);
    const values = {};
    for (const k of PROFILE_FIELDS) {
      const v = cleanText(body[k], 60);
      if (v && !PROFILE_OPTIONS[k].includes(v)) return sendError(res, 400, '选项不合法：' + k);
      values[k] = v;
    }
    db.prepare(`INSERT INTO profiles (user_id, identity, education, major, experience, goal, daily_time, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET identity=excluded.identity, education=excluded.education, major=excluded.major, experience=excluded.experience, goal=excluded.goal, daily_time=excluded.daily_time, updated_at=excluded.updated_at`)
      .run(user.id, values.identity, values.education, values.major, values.experience, values.goal, values.daily_time, nowIso());
    return sendJson(res, 200, { ok: true, profile: getProfile(user.id) });
  }
  if (p === '/api/assessment/questions' && method === 'GET') {
    return sendJson(res, 200, { questions: publicQuestions() });
  }
  if (p === '/api/assessment/preview' && method === 'POST') {
    const body = await readBody(req);
    const result = enrichResult(gradeAssessment(body.answers || [], {}));
    return sendJson(res, 200, { result, saved: false });
  }
  if (p === '/api/assessment/submit' && method === 'POST') {
    const user = requireUser(req, res); if (!user) return;
    const body = await readBody(req);
    const profile = getProfile(user.id) || {};
    const result = enrichResult(gradeAssessment(body.answers || [], profile));
    const info = db.prepare(`INSERT INTO assessments (user_id, answers, score, total, level, level_label, start_chapter, suggested_class, result_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(user.id, JSON.stringify(body.answers || []), result.score, result.total, result.level, result.levelLabel, result.startChapter, result.suggestedClass, JSON.stringify(result), nowIso());
    return sendJson(res, 201, { id: Number(info.lastInsertRowid), ...result });
  }
  if (p === '/api/assessment/latest' && method === 'GET') {
    const user = requireUser(req, res); if (!user) return;
    return sendJson(res, 200, { assessment: getLatestAssessment(user.id) });
  }
  if (p === '/api/track' && method === 'POST') {
    const user = sessionUser(req, res);
    if (!user) return sendJson(res, 200, { ok: false, reason: 'not-logged-in' });
    const body = await readBody(req);
    let pathname = String(body.path || '');
    try { pathname = decodeURIComponent(pathname); } catch { /* ignore */ }
    if (!pathname.startsWith('/course/')) return sendJson(res, 200, { ok: false, reason: 'not-course' });
    const key = pathname;
    const book = bookByKey.get(key);
    let chapter = book ? book.chapter : null;
    let title = cleanText(body.title || '', 200);
    if (!chapter) {
      const m = pathname.match(/^\/course\/第(\d+)关\//);
      if (m) { chapter = Number(m[1]); }
    }
    if (book) title = title || `${book.code} ${book.title}`;
    if (!title) title = '课件页面';
    const ts = nowIso();
    db.prepare(`INSERT INTO progress (user_id, path, title, chapter, book_key, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, path) DO UPDATE SET title=excluded.title, chapter=excluded.chapter, book_key=excluded.book_key, last_seen=excluded.last_seen`)
      .run(user.id, pathname, title, chapter, book ? book.id : null, ts, ts);
    return sendJson(res, 200, { ok: true });
  }
  if (p === '/api/learn/overview' && method === 'GET') {
    const user = requireUser(req, res); if (!user) return;
    return sendJson(res, 200, buildLearnOverview(user));
  }
  if (p === '/api/learn/checkin' && method === 'POST') {
    const user = requireUser(req, res); if (!user) return;
    const day = localDay();
    try { db.prepare('INSERT INTO checkins (user_id, day, created_at) VALUES (?, ?, ?)').run(user.id, day, nowIso()); } catch { /* already checked in */ }
    const st = getCheckinStats(user.id);
    return sendJson(res, 200, { ok: true, ...st, day });
  }
  if (p === '/api/admin/overview' && method === 'GET') {
    const user = requireAdmin(req, res); if (!user) return;
    return sendJson(res, 200, adminOverview());
  }
  if (p === '/api/admin/export.csv' && method === 'GET') {
    const user = requireAdmin(req, res); if (!user) return;
    const csv = csvForUsers(adminUserRows());
    const buf = Buffer.from(csv, 'utf8');
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="zhengxin-users-${localDay()}.csv"`,
      'Content-Length': buf.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.end(buf);
  }
  let m = p.match(/^\/api\/admin\/users\/(\d+)\/follow$/);
  if (m && (method === 'PATCH' || method === 'POST')) {
    const admin = requireAdmin(req, res); if (!admin) return;
    const userId = Number(m[1]);
    const body = await readBody(req);
    const status = String(body.follow_status || '');
    if (!FOLLOW_VALUES.has(status)) return sendError(res, 400, '跟进状态不合法');
    const target = db.prepare("SELECT id, role FROM users WHERE id = ?").get(userId);
    if (!target || target.role !== 'user') return sendError(res, 404, '用户不存在');
    db.prepare('UPDATE users SET follow_status = ? WHERE id = ?').run(status, userId);
    return sendJson(res, 200, { ok: true, id: userId, follow_status: status });
  }
  return sendError(res, 404, '接口不存在');
}

function serveCourse(req, res, url) {
  let decoded;
  try { decoded = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end('bad path'); return; }
  // URL may contain leading /course/
  if (!decoded.startsWith('/course/')) { res.writeHead(404); res.end('not found'); return; }
  const rel = decoded.slice('/course/'.length);
  let target = path.resolve(COURSE_DIR, rel);
  if (target !== COURSE_DIR && !target.startsWith(COURSE_DIR + path.sep)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.stat(target, (err, st) => {
    if (!err && st.isDirectory()) {
      const idx = path.join(target, 'index.html');
      if (fs.existsSync(idx)) return serveFile(res, idx, { injectTracker: true });
      res.writeHead(404); res.end('not found'); return;
    }
    if (err) { res.writeHead(404); res.end('404 · 没有找到这个页面'); return; }
    serveFile(res, target, { injectTracker: true });
  });
}

const server = http.createServer((req, res) => {
  // 基础安全头（本地使用）
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  let url;
  try { url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`); } catch { res.writeHead(400); res.end('bad request'); return; }
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((err) => {
      console.error('[api]', req.method, url.pathname, err);
      if (!res.headersSent) sendError(res, err.status || 500, err.status ? err.message : '服务器内部错误');
      else try { res.end(); } catch { /* ignore */ }
    });
    return;
  }
  if (url.pathname.startsWith('/course/')) return serveCourse(req, res, url);
  const staticAssets = new Set(['/style.css', '/app.js', '/tracker.js', '/favicon.svg']);
  if (staticAssets.has(url.pathname)) return serveFile(res, path.join(PUBLIC_DIR, url.pathname.slice(1)));
  if (url.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
  if (servePage(res, url.pathname)) return;
  // 兼容直接访问 .html 文件名
  if (/^\/[A-Za-z0-9_-]+\.html$/.test(url.pathname)) {
    const file = path.join(PUBLIC_DIR, url.pathname.slice(1));
    if (fs.existsSync(file)) return serveFile(res, file);
  }
  res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<meta charset="utf-8"><body style="background:#070b13;color:#f5d06a;font-family:sans-serif;padding:40px">404 · 没有找到这个页面<br><a style="color:#fff" href="/">回首页</a></body>');
});

server.on('error', (err) => {
  console.error('启动失败：', err.message);
  if (err.code === 'EADDRINUSE') console.error(`端口 ${PORT} 已被占用；可设置 ZX_PORT=8789 再启动。`);
  process.exitCode = 1;
});
server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  正心工控 · 电气自动化星海 学习站（本地 V1）');
  console.log(`  打开： http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}/`);
  console.log(`  课件： ${catalog.bookCount} 册 · ${catalog.chapters.length} 关`);
  console.log('  后台： /admin（管理员账号 admin，密码见 README / data/管理员初始密码.txt）');
  console.log('  按 Ctrl+C 停止。');
  console.log('');
});
process.on('SIGINT', () => { try { db.close(); } catch { /* ignore */ } console.log('已停止本地学习站'); process.exit(0); });
