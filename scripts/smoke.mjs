// 本地 V1 冒烟测试：node scripts/smoke.mjs [baseURL]
// 只使用内置 fetch；测试会创建一条测试用户数据。
import assert from 'node:assert/strict';

const BASE = process.argv[2] || 'http://127.0.0.1:8788';
let pass = 0;
function ok(cond, name, extra = '') {
  if (!cond) throw new Error('FAIL: ' + name + ' ' + extra);
  pass++; console.log('  ✓ ' + name);
}
function cookieFrom(res) {
  const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
  const raw = sc.join(';');
  const m = raw.match(/zx_session=([^;]+)/);
  return m ? 'zx_session=' + m[1] : '';
}
async function call(method, path, body, cookie, raw = false) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await res.text();
  let data = null; try { data = JSON.parse(text); } catch { /* not json */ }
  return { res, text, data };
}

console.log('Base:', BASE);
const phone = '139' + String(Date.now()).slice(-8);
const name = '冒烟测试用户';
let r = await call('GET', '/');
ok(r.res.status === 200 && r.text.includes('电气自动化星海'), '首页可访问');
r = await call('GET', '/style.css'); ok(r.res.status === 200 && r.text.includes('--gold'), 'style.css 可访问');
r = await call('GET', '/app.js'); ok(r.res.status === 200 && r.text.includes('window.ZX'), 'app.js 可访问');
r = await call('GET', '/tracker.js'); ok(r.res.status === 200, 'tracker.js 可访问');
for (const p of ['/login', '/register', '/onboarding', '/assessment', '/result', '/learn', '/me', '/admin']) {
  const x = await call('GET', p); ok(x.res.status === 200 && x.text.includes('<html'), '页面可访问 ' + p);
}

// 访客：不登录也能看题、测评；结果不落库
r = await call('GET', '/api/assessment/questions');
ok(r.res.status === 200 && r.data.questions.length === 10, '访客可获取 10 道测评题');
const correctAnswers = [1, 1, 0, 1, 1, 1, 1, 0, 3, 0];
r = await call('POST', '/api/assessment/preview', { answers: correctAnswers });
ok(r.res.status === 200 && r.data.result.score === 10 && r.data.result.firstBook.code === '4.1', '访客预览：满分首册 4.1 数据解析');
ok(r.data.result.suggestedPath[0].num === 4 && r.data.result.reviewChapters[0].num === 3, '9–10 分主线第一项第 4 关，第 3 关单列可选复习');
ok(decodeURIComponent(r.data.result.firstBook.url).includes('4.1-数据解析'), '首册链接指向 4.1 实际页面');
r = await call('POST', '/api/assessment/preview', { answers: [0, 1, 0, 1, 1, 1, 1, 0, 3, 0] });
ok(r.res.status === 200 && r.data.result.safetyOverride === true && r.data.result.firstBook.code === '0.2', '安全题答错：首册改为 0.2 安全规范与防护');
ok(r.data.result.startChapter === 4 && r.data.result.mainFirstBookCode === '4.1' && r.data.result.suggestedPath[0].num === 4, '安全题答错：主线档位仍保留第 4 关');
r = await call('POST', '/api/assessment/submit', { answers: correctAnswers });
ok(r.res.status === 401, '未登录提交不写库（401）');

r = await call('POST', '/api/auth/register', { name, phone, password: 'test123456', source: 'smoke' });
ok(r.res.status === 201, '注册 201', r.text.slice(0, 200));
const userCookie = cookieFrom(r.res);
ok(!!userCookie, '注册后发放会话 Cookie');
ok(r.data.user.name === name && r.data.user.role === 'user', '注册返回用户');
let r2 = await call('POST', '/api/auth/register', { name: '重复', phone, password: 'test123456' });
ok(r2.res.status === 409, '重复手机号 409');

r = await call('GET', '/api/session', undefined, userCookie);
ok(r.res.status === 200 && r.data.user && r.data.user.name === name && r.data.profile === null, '会话读取：未填画像');

r = await call('GET', '/api/admin/overview', undefined, userCookie);
ok(r.res.status === 403, '普通用户不能进管理后台');
r = await call('GET', '/api/admin/overview');
ok(r.res.status === 401, '未登录不能进管理后台');

r = await call('POST', '/api/profile', { identity: '在职人员', education: '本科及以上', major: '工科相关', experience: '有现场经验', goal: '在职提升', daily_time: '1–2 小时' }, userCookie);
ok(r.res.status === 200 && r.data.profile.identity === '在职人员', '保存学习画像');

r = await call('GET', '/api/assessment/questions', undefined, userCookie);
ok(r.res.status === 200 && r.data.questions.length === 10, '10 道测评题');
r = await call('POST', '/api/assessment/submit', { answers: [1, 1, 0, 1, 1, 1, 1, 0, 3, 0] }, userCookie);
ok(r.res.status === 201 && r.data.score === 10 && r.data.total === 10, '满分答案得 10/10', JSON.stringify(r.data && r.data.score));
ok(r.data.startChapter === 4 && r.data.level === 4, '满分推荐起点第 4 关', JSON.stringify({start: r.data.startChapter, level: r.data.level}));
ok(r.data.review.length === 10 && r.data.review.every((q) => q.correct), '逐题解析 10 条');
ok(r.data.firstBookCode === '4.1' && r.data.firstBook.code === '4.1' && r.data.suggestedPath[0].num === 4, '保存后的结果首册/路线一致（4.1）');
r = await call('GET', '/api/session', undefined, userCookie);
ok(r.data.assessment && r.data.assessment.score === 10 && r.data.profile.identity === '在职人员', '会话带出最新测评');

r = await call('POST', '/api/learn/checkin', {}, userCookie);
ok(r.res.status === 200 && r.data.days === 1 && r.data.todayChecked === true, '今日打卡成功');
r = await call('POST', '/api/learn/checkin', {}, userCookie);
ok(r.res.status === 200 && r.data.days === 1, '重复打卡不重复计数');

const bookPath = '/course/第0关/第0关0.4-电学基础原理-网页版（V6.1.032）.html';
r = await call('POST', '/api/track', { path: bookPath, title: '0.4 电学基础原理' }, userCookie);
ok(r.res.status === 200 && r.data.ok === true, '记录课件访问');
r = await call('GET', '/api/learn/overview', undefined, userCookie);
ok(r.res.status === 200 && r.data.stats.visitedBooks === 1 && r.data.chapters.find((c) => c.num === 0).visited === 1, '学习中心显示 1 册已看');
ok(r.data.chapters.length === 7 && r.data.chapters.reduce((n, c) => n + c.total, 0) === 51, '课程目录 7 关 / 51 册');
ok(r.data.suggestedStart === 4, '学习中心带出建议起点');
ok(r.data.chapters[0].books.find((b) => b.code === '0.4').visited === true, '进度按稳定册 ID 命中 0.4');

const courseUrl = encodeURI('/course/第0关/第0关0.4-电学基础原理-网页版（V6.1.032）.html');
r = await call('GET', courseUrl, undefined, userCookie);
ok(r.res.status === 200 && r.text.includes('/tracker.js'), '课件页面可打开且注入 tracker');
ok(r.text.includes('</body>'), '课件 HTML 完整');

r = await call('POST', '/api/auth/login', { identifier: phone, password: 'wrong-password' });
ok(r.res.status === 401, '错误密码 401');
r = await call('POST', '/api/auth/login', { identifier: phone, password: 'test123456' });
ok(r.res.status === 200 && !!cookieFrom(r.res), '重新登录成功');
const newUserCookie = cookieFrom(r.res);
ok(newUserCookie !== userCookie, '新登录发放新会话');

r = await call('POST', '/api/auth/login', { identifier: 'admin', password: 'zx-admin-2026' });
ok(r.res.status === 200 && r.data.user.role === 'admin', '管理员登录成功');
const adminCookie = cookieFrom(r.res);
r = await call('GET', '/api/admin/overview', undefined, adminCookie);
ok(r.res.status === 200 && r.data.users.some((u) => u.phone === phone), '后台能看到测试用户');
const testUser = r.data.users.find((u) => u.phone === phone);
ok(testUser.assessment && testUser.assessment.score === 10 && testUser.visitedBooks === 1 && testUser.checkinDays === 1, '后台行含测评/学习/打卡');
r = await call('PATCH', '/api/admin/users/' + testUser.id + '/follow', { follow_status: 'in_group' }, adminCookie);
ok(r.res.status === 200 && r.data.follow_status === 'in_group', '后台更新跟进状态');
r = await call('GET', '/api/admin/overview', undefined, adminCookie);
ok(r.data.users.find((u) => u.phone === phone).follow_status === 'in_group', '跟进状态已保存');
r = await call('GET', '/api/admin/export.csv', undefined, adminCookie);
ok(r.res.status === 200 && r.text.includes('"ID"') && r.text.includes('姓名') && r.text.includes(name), 'CSV 导出正常（含表头与用户）');
ok(r.res.headers.get('content-type')?.includes('text/csv'), 'CSV Content-Type 正确');

r = await call('POST', '/api/auth/logout', {}, adminCookie);
ok(r.res.status === 200, '退出登录');
r = await call('GET', '/api/admin/overview', undefined, adminCookie);
ok(r.res.status === 401, '退出后旧会话失效');

console.log('\n全部通过：' + pass + ' 项检查');
