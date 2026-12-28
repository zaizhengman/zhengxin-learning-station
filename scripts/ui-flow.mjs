// 真实浏览器表单流程测试：注册 → 10 题测评 → 结果页 → 可选学习情况。
// 用法：node scripts/ui-flow.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const BASE = process.argv[2] || 'http://127.0.0.1:8788';
const EDGE = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe') ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9570 + (process.pid % 100);
const PROF = path.join(process.env.TEMP, 'zx_flow_prof_' + process.pid);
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
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/register' });
  await waitFor("document.readyState === 'complete' && window.ZX && document.documentElement.dataset.ready === '1' && document.querySelector('#registerForm')");
  const phone = '137' + String(Date.now()).slice(-8);
  await ev(`(()=>{ const set=(id,v)=>{const el=document.querySelector(id); el.value=v; el.dispatchEvent(new Event('input',{bubbles:true}));}; set('#name','浏览器流程测试'); set('#phone','${phone}'); set('#password','e2e123456'); set('#password2','e2e123456'); set('#source','ui-flow'); document.querySelector('#registerForm').requestSubmit(); return true; })()`);
  await waitFor("location.pathname === '/assessment' && document.querySelectorAll('.option-item').length > 0");
  ok(true, '注册后直接进入 /assessment 并显示第 1 题（无需先填画像）');
  for (let i = 1; i <= 10; i++) {
    await waitFor("document.querySelectorAll('.option-item').length > 0");
    await ev("document.querySelectorAll('.option-item')[0].click()");
    await sleep(80);
    await ev("document.querySelector('#nextBtn').click()");
    if (i < 10) await waitFor(`document.querySelector('#progressText').textContent.includes('第 ${i + 1} / 10 题')`);
  }
  await waitFor("location.pathname === '/result' && document.querySelector('.result-hero')");
  const title = await ev("document.querySelector('.result-hero h1').textContent");
  ok(/先补安全：0\.2 安全规范与防护|建议先学：/.test(title), '10 题提交后进入 /result 并显示首册：' + title);
  ok((await ev("document.querySelectorAll('.review-item').length")) === 10, '结果页显示 10 条逐题解析');
  // 可选画像：从结果页点“补充 20 秒”，补充后回结果页，不强制。
  await send('Page.navigate', { url: BASE + '/onboarding?next=/result' });
  await waitFor("location.pathname === '/onboarding' && window.ZX && document.documentElement.dataset.ready === '1' && document.querySelector('#profileForm')");
  await ev(`(()=>{ for (const [k,v] of [['identity','转行中'],['education','大专'],['major','工科相关'],['experience','做过实验/课程设计'],['goal','就业准备'],['daily_time','1–2 小时']]) { const el=document.querySelector('input[name="'+k+'"][value="'+v+'"]'); if (el) el.checked = true; } document.querySelector('#profileForm').requestSubmit(); return true; })()`);
  await waitFor("location.pathname === '/result' && document.querySelector('.result-hero')");
  ok(true, '可选学习情况：从结果页补充后仍能回到结果页');
  ok(errs.length === 0, '浏览器 JS 无异常' + (errs.length ? ' → ' + errs.join(' | ') : ''));
  console.log('\n浏览器流程测试通过：' + passed + ' 项');
  if (errs.length) process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch { /* ignore */ }
  try { browser.kill(); } catch { /* ignore */ }
  await sleep(400); try { fs.rmSync(PROF, { recursive: true, force: true }); } catch { /* ignore */ }
}
