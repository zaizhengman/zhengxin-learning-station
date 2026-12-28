/* 正心工控学习站 · 本地 V1 公共脚本（无外部依赖） */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function escapeHtml(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmtTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
  }
  function query(name) { return new URLSearchParams(location.search).get(name) || ''; }
  function go(url) { location.href = url; }
  function toast(msg, isError = false) {
    let el = $('#zx-toast');
    if (!el) { el = document.createElement('div'); el.id = 'zx-toast'; document.body.appendChild(el); }
    el.className = 'toast' + (isError ? ' error' : '');
    el.textContent = msg;
    clearTimeout(window.__zxToastTimer);
    window.__zxToastTimer = setTimeout(() => { el.remove(); }, 2600);
  }
  async function copyText(text, okMsg = '已复制') {
    try { await navigator.clipboard.writeText(text); toast(okMsg); }
    catch { toast('复制失败，请手动选择：' + text, true); }
  }
  async function api(url, opts = {}) {
    const init = { credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, ...opts };
    if (init.body && typeof init.body !== 'string') init.body = JSON.stringify(init.body);
    const res = await fetch(url, init);
    let data = null;
    try { data = await res.json(); } catch { /* ignore */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || ('请求失败（' + res.status + '）'));
      err.status = res.status;
      throw err;
    }
    return data;
  }
  function requireLogin(session, pageName = '') {
    if (session && session.user) return true;
    const next = encodeURIComponent(location.pathname + location.search);
    location.href = '/login?next=' + next + (pageName ? '&reason=' + encodeURIComponent(pageName) : '');
    return false;
  }

  const NAV_ITEMS = [
    { page: 'home', label: '首页', href: '/' },
    { page: 'assessment', label: '1 分钟测评', href: '/assessment' },
    { page: 'learn', label: '学习中心', href: '/learn' },
    { page: 'me', label: '个人中心', href: '/me' },
  ];

  function renderChrome(session) {
    const header = $('#site-header');
    if (header) {
      const page = document.body.dataset.page || '';
      const user = session && session.user;
      const items = NAV_ITEMS.map((item) => `<a href="${item.href}" class="${item.page === page || (page === 'result' && item.page === 'assessment') ? 'active' : ''}">${item.label}</a>`).join('');
      const admin = user && user.role === 'admin' ? `<a href="/admin" class="${page === 'admin' ? 'active' : ''}">管理后台</a>` : '';
      const right = user
        ? `<span class="nav-user" title="${escapeHtml(user.name)}">${escapeHtml(user.role === 'admin' ? '管理员' : user.name)}</span><button class="btn ghost" id="logoutBtn" type="button">退出</button>`
        : `<a class="btn ghost" href="/login">登录</a><a class="btn primary" href="/register">注册</a>`;
      header.innerHTML = `<header class="topbar"><div class="container nav">
        <a class="logo" href="/"><span class="logo-mark">正</span><span>正心工控<small>电气自动化星海 · 学习站</small></span></a>
        <nav class="nav-links" aria-label="主导航">${items}${admin}</nav>
        <div class="nav-right">${right}</div>
      </div></header>`;
      const btn = $('#logoutBtn');
      if (btn) btn.addEventListener('click', async () => {
        try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
        location.href = '/';
      });
    }
    document.documentElement.dataset.ready = '1';
  }

  const ready = fetch('/api/session', { credentials: 'same-origin' })
    .then((r) => r.json())
    .then((s) => { window.__session = s; renderChrome(s); return s; })
    .catch((err) => { console.error(err); const s = { user: null }; window.__session = s; renderChrome(s); return s; });

  window.ZX = { $, $$, escapeHtml, fmtTime, fmtDate, query, go, toast, copyText, api, requireLogin, ready };

  // 所有页面的"回首页"之外，不自动做任何跳转；页面自己用 ZX.ready 判断登录。
})();
