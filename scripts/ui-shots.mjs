// UI 冒烟 + 截图：用无头 Edge/Chrome 走一遍已登录页面，收集 JS 异常并输出截图。
// 用法：node scripts/ui-shots.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.argv[2] || 'http://127.0.0.1:8788';
const EDGE = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe') ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9470 + (process.pid % 100);
const PROF = path.join(process.env.TEMP, 'zx_ui_prof_' + process.pid);
fs.rmSync(PROF, { recursive: true, force: true }); fs.mkdirSync(PROF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--disable-crash-reporter', '--mute-audio', '--remote-debugging-port=' + PORT, '--remote-allow-origins=*', '--user-data-dir=' + PROF, '--window-size=1440,1100', 'about:blank'], { stdio: 'ignore' });
let ws, msgId = 0; const pending = new Map(); const errors = [];
function send(method, params = {}) { return new Promise((res, rej) => { const id = ++msgId; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error('timeout ' + method)); } }, 60000); }); }
async function ev(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error('eval ' + JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result ? r.result.value : undefined; }
async function waitFor(expr, timeout = 12000) { const t = Date.now(); while (Date.now() - t < timeout) { try { if (await ev(expr)) return true; } catch { /* navigating */ } await sleep(150); } return false; }
async function setViewport(w, h) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); }
async function nav(url, waitExpr) { await send('Page.navigate', { url: BASE + url }); await sleep(300); await waitFor("document.readyState === 'complete'", 15000); const ok = await waitFor(waitExpr, 12000); await sleep(450); return ok; }
async function shot(name) { const r = await send('Page.captureScreenshot', { format: 'png' }); const fp = path.join(OUT, name); fs.writeFileSync(fp, Buffer.from(r.data, 'base64')); console.log('shot', name); }
async function getCookie(identifier, password) { const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, password }) }); const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie') || '']; const m = sc.join(';').match(/zx_session=([^;]+)/); if (!m) throw new Error('login failed ' + r.status); return m[1]; }
async function setSession(token) { await send('Network.setCookie', { name: 'zx_session', value: token, url: BASE, path: '/', httpOnly: true, sameSite: 'Lax' }); }

try {
  let ver; for (let i = 0; i < 120; i++) { try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(300); } }
  if (!ver) throw new Error('CDP not ready');
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const page = list.find((t) => t.type === 'page'); ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(JSON.stringify(d.error))) : p.res(d.result); } else if (d.method === 'Runtime.exceptionThrown') { errors.push('EXCEPTION ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').slice(0, 500)); } else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') { errors.push('CONSOLE ' + (d.params.args || []).map((a) => a.value || a.description || '').join(' ').slice(0, 500)); } };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await setViewport(1440, 1100);
  await send('Network.clearBrowserCookies');

  // 未登录页面
  await nav('/login', "document.querySelector('#loginForm')");
  await shot('02-login.png');
  await nav('/register', "document.querySelector('#registerForm')");
  await shot('03-register.png');

  // 普通用户
  const userToken = await getCookie('13800000001', 'demo123456');
  await setSession(userToken);
  await nav('/onboarding', "document.querySelector('#profileForm')");
  await shot('04-onboarding.png');
  await nav('/assessment', "document.querySelectorAll('.option-item').length > 0");
  await shot('05-assessment.png');
  await nav('/result', "document.querySelector('.result-hero')");
  await shot('06-result.png');
  await nav('/learn', "document.querySelectorAll('.chapter-card').length >= 7");
  await shot('07-learn.png');
  await nav('/me', "document.querySelectorAll('#meArea .result-section').length > 0");
  await shot('08-me.png');

  // 管理后台
  const adminToken = await getCookie('admin', 'zx-admin-2026');
  await setSession(adminToken);
  await setViewport(1440, 1150);
  await nav('/admin', "document.querySelectorAll('#tbody tr').length > 0");
  await shot('09-admin.png');

  // 课件页注入检查
  await setSession(userToken);
  await nav('/course/A星图总览/index.html', "document.querySelector('#zx-return')");
  await shot('10-course-injected.png');

  // 手机宽度检查
  await setViewport(390, 844);
  await nav('/', "document.querySelector('#site-header .logo')");
  await shot('11-mobile-home.png');
  await nav('/learn', "document.querySelectorAll('.chapter-card').length >= 7");
  await shot('12-mobile-learn.png');

  console.log('JS errors:', errors.length ? errors : 'none');
  if (errors.length) process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch { /* ignore */ }
  try { browser.kill(); } catch { /* ignore */ }
  await sleep(400);
  try { fs.rmSync(PROF, { recursive: true, force: true }); } catch { /* ignore */ }
}
