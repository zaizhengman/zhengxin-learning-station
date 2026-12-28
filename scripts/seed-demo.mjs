// 给本地 V1 造一个可看的演示学员（已含画像、测评、2 册学习记录、1 次打卡）。需先启动 server.mjs。
const BASE = process.argv[2] || 'http://127.0.0.1:8788';
const PHONE = '13800000001';
const PASSWORD = 'demo123456';
let cookie = '';
async function call(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
  const m = sc.join(';').match(/zx_session=([^;]+)/); if (m) cookie = 'zx_session=' + m[1];
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}
let r = await call('POST', '/api/auth/register', { name: '演示学员', phone: PHONE, password: PASSWORD, source: 'demo-seed' });
if (r.status === 409) r = await call('POST', '/api/auth/login', { identifier: PHONE, password: PASSWORD });
console.log('demo user:', r.status, r.data && r.data.user ? r.data.user.name : '');
if (r.status >= 400) process.exit(1);
r = await call('POST', '/api/profile', { identity: '转行中', education: '大专', major: '非工科', experience: '了解一点', goal: '就业准备', daily_time: '30–60 分钟' });
console.log('profile:', r.status);
r = await call('POST', '/api/assessment/submit', { answers: [1, 1, 0, 1, 1, 1, -1, -1, -1, -1] });
console.log('assessment:', r.status, r.data && (r.data.score + '/' + r.data.total), r.data && r.data.levelLabel);
for (const path of [
  '/course/第0关/第0关0.4-电学基础原理-网页版（V6.1.032）.html',
  '/course/第1关/第1关1.1-常见元器件-网页版（V6.1.032）.html',
  '/course/第2关/第2关2.4-简单逻辑编程-网页版（V6.1.032）.html',
]) console.log('track:', (await call('POST', '/api/track', { path })).status);
console.log('checkin:', (await call('POST', '/api/learn/checkin', {})).status);
