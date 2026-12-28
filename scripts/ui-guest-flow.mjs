// 真实浏览器访客流程测试：免注册测评 → 看结果 → 注册并保存 → 结果已保存。
// 用法：node scripts/ui-guest-flow.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const BASE = process.argv[2] || 'http://127.0.0.1:8788';
const EDGE = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe') ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9670 + (process.pid % 100);
const PROF = path.join(process.env.TEMP, 'zx_guest_prof_' + process.pid);
fs.rmSync(PROF, { recursive: true, force: true }); fs.mkdirSync(PROF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--disable-crash-reporter', '--mute-audio', '--remote-debugging-port=' + PORT, '--remote-allow-origins=*', '--user-data-dir=' + PROF, '--window-size=1440,1100', 'about:blank'], { stdio: 'ignore' });
let ws, msgId = 0; const pending = new Map(); const errs = [];
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++msgId; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error('timeout ' + method)); } }, 60000); });
async function ev(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result ? r.result.value : undefined; }
async function waitFor(expr, timeout = 15000) { const t = Date.now(); while (Date.now() - t < timeout) { try { if (await ev(expr)) return true; } catch { /* ignore */ } await sleep(150); } throw new Error('waitFor timeout: ' + expr.slice(0, 100)); }
let passed = 0; function ok(x, name) { if (!x) throw new Error('FAIL: ' + name); passed++; console.log('  ✓ ' + name); }
try {
  for (let i = 0; i < 120; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(300); } }
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const page = list.find((t) => t.type === 'page'); ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(JSON.stringify(d.error))) : p.res(d.result); } else if (d.method === 'Runtime.exceptionThrown') { errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').slice(0, 400)); } };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Network.clearBrowserCookies');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/assessment' });
  await waitFor("location.pathname === '/assessment' && document.querySelectorAll('.option-item').length > 0");
  ok(true, '未登录也能进入 /assessment 并显示题目');
  ok((await ev("document.querySelector('#profileLine').textContent")).includes('不需要先注册'), '测评页提示无需注册');
  const correct = [1, 1, 0, 1, 1, 1, 1, 0, 3, 0];
  for (let i = 0; i < 10; i++) {
    await waitFor("document.querySelectorAll('.option-item').length > 0");
    await ev(`document.querySelectorAll('.option-item')[${correct[i]}].click()`);
    await sleep(70);
    await ev("document.querySelector('#nextBtn').click()");
    if (i < 9) await waitFor(`document.querySelector('#progressText').textContent.includes('第 ${i + 2} / 10 题')`);
  }
  await waitFor("location.pathname === '/result' && document.querySelector('.result-hero')");
  const title = await ev("document.querySelector('.result-hero h1').textContent");
  ok(title.includes('4.1 数据解析'), '访客满分结果首册是 4.1 数据解析：' + title);
  ok((await ev("document.body.innerText")).includes('游客结果 · 未保存'), '结果页标明游客结果未保存');
  ok(await ev("!!document.querySelector('a[href^=\"/register?next=\"]')"), '结果页有注册并保存入口');
  // 点注册并保存（直接导航到链接）
  const href = await ev("document.querySelector('a[href^=\"/register?next=\"]').getAttribute('href')");
  await send('Page.navigate', { url: BASE + href });
  await waitFor("location.pathname === '/register' && window.ZX && document.documentElement.dataset.ready === '1' && document.querySelector('#registerForm')");
  const phone = '136' + String(Date.now()).slice(-8);
  await ev(`(()=>{ const set=(id,v)=>{const el=document.querySelector(id); el.value=v; el.dispatchEvent(new Event('input',{bubbles:true}));}; set('#name','访客保存测试'); set('#phone','${phone}'); set('#password','guest123456'); set('#password2','guest123456'); document.querySelector('#registerForm').requestSubmit(); return true; })()`);
  await waitFor("location.pathname === '/result' && document.querySelector('.result-hero')", 20000);
  ok((await ev("document.body.innerText")).includes('已保存到学习账号'), '注册后自动保存并回到结果页');
  const sess = await ev("fetch('/api/session').then(r=>r.json())");
  ok(sess.user && sess.user.name === '访客保存测试' && sess.assessment && sess.assessment.score === 10, '服务器会话中有已保存的 10 分测评');
  ok((await ev("sessionStorage.getItem('zx_guest_assessment')")) === null, '保存后清除游客临时结果');
  ok(errs.length === 0, '浏览器 JS 无异常' + (errs.length ? ' → ' + errs.join(' | ') : ''));
  console.log('\n访客流程测试通过：' + passed + ' 项');
  if (errs.length) process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch { /* ignore */ }
  try { browser.kill(); } catch { /* ignore */ }
  await sleep(400); try { fs.rmSync(PROF, { recursive: true, force: true }); } catch { /* ignore */ }
}
