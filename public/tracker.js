/* 由本地服务器注入到 /course/ 页面：记录学习访问 + 返回学习中心入口。原始课件文件不被修改。 */
(function () {
  'use strict';
  if (!location.pathname.startsWith('/course/')) return;
  function send() {
    try {
      fetch('/api/track', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: location.pathname, title: document.title || '' }),
        keepalive: true,
      }).catch(function () {});
    } catch (e) { /* ignore */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(send, 250); });
  else setTimeout(send, 250);

  window.addEventListener('load', function () {
    if (document.getElementById('zx-return')) return;
    var a = document.createElement('a');
    a.id = 'zx-return';
    a.href = '/learn';
    a.textContent = '← 学习中心';
    a.setAttribute('aria-label', '返回我的学习中心');
    a.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:2147483646;display:inline-flex;align-items:center;padding:8px 12px;border-radius:999px;background:rgba(10,17,29,.86);color:#f5d06a;border:1px solid rgba(245,208,106,.4);font-family:Microsoft YaHei,PingFang SC,sans-serif;font-size:12px;text-decoration:none;box-shadow:0 6px 22px rgba(0,0,0,.35);backdrop-filter:blur(8px);opacity:.8;';
    a.addEventListener('mouseenter', function () { a.style.opacity = '1'; });
    a.addEventListener('mouseleave', function () { a.style.opacity = '.8'; });
    document.body.appendChild(a);
  });
})();
