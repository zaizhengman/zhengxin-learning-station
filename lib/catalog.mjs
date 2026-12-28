import fs from 'node:fs';
import path from 'node:path';

export const CHAPTER_META = [
  { num: 0, name: '从 0 到 1', title: '第 0 关 · 从 0 到 1', sub: '把电柜认全，建立电气安全感' },
  { num: 1, name: '电气基础搭建', title: '第 1 关 · 电气基础搭建', sub: '元器件、工具、仪表、线缆与电柜工艺' },
  { num: 2, name: 'PLC 入门', title: '第 2 关 · PLC 入门', sub: 'S7-1200、博途 V18、逻辑、通信与排故' },
  { num: 3, name: '核心进阶', title: '第 3 关 · 核心进阶', sub: '模拟量、高速计数、运动控制、PID 与实战' },
  { num: 4, name: '组态联结', title: '第 4 关 · 组态联结', sub: '数据解析、通信组网、SCL、框架与触摸屏' },
  { num: 5, name: '系统集成', title: '第 5 关 · 系统集成', sub: '上位机、WinCC、数据库与项目交付' },
  { num: 7, name: '登峰选修', title: '第 7 关 · 登峰选修', sub: '数学、电学、控制、机电、计算机与工程工具' },
];

export function encodeCoursePath(rel) {
  return '/course/' + rel.split('/').map((part) => encodeURIComponent(part)).join('/');
}

export function buildCatalog(courseRoot) {
  // 星图 data.js 有 51 个带 deck 的册条目：用它的原始 key 做永久 book_id，
  // 用文件名只负责定位当前版本的文件（改版本名不会重置进度）。
  let sectionByFile = new Map();
  try {
    const raw = fs.readFileSync(path.join(courseRoot, 'A星图总览', 'assets', 'data.js'), 'utf8');
    const course = JSON.parse(raw.replace(/^window\.__COURSE__\s*=\s*/, '').replace(/;\s*$/, ''));
    for (const sec of (course.sections || [])) {
      if (!sec || !sec.deck) continue;
      const basename = String(sec.deck).split(/[\\/]/).pop();
      sectionByFile.set(basename, sec);
    }
  } catch { sectionByFile = new Map(); }
  const chapters = [];
  let bookCount = 0;
  let bookPages = 0;
  for (const meta of CHAPTER_META) {
    const dirName = `第${meta.num}关`;
    const dir = path.join(courseRoot, dirName);
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.html')); } catch { files = []; }
    files.sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }));
    const hubFile = files.find((f) => f.includes('合体版-总览'));
    const books = files.filter((f) => f !== hubFile).map((f) => {
      const stem = f.replace(/\.html$/i, '');
      const m = stem.match(new RegExp(`^第${meta.num}关(.+?)-网页版`));
      let label = m ? m[1] : stem;
      let code = '';
      let title = label;
      const idx = label.indexOf('-');
      if (idx > 0) { code = label.slice(0, idx); title = label.slice(idx + 1); }
      if (title.startsWith('附录-')) title = '附录 · ' + title.slice(3);
      const sec = sectionByFile.get(f);
      let id = `code:${meta.num}:${code}`;
      let pages = null;
      if (sec) {
        if (sec.code !== undefined) code = String(sec.code);
        id = String(sec.key || id);
        pages = Number.isFinite(Number(sec.pages)) ? Number(sec.pages) : null;
        if (sec.title && title.startsWith('附录')) title = '附录 · ' + String(sec.title);
      }
      const rel = `${dirName}/${f}`;
      if (pages) bookPages += pages;
      return { id, code, title, pages, file: f, rel, url: encodeCoursePath(rel), key: '/course/' + rel };
    });
    bookCount += books.length;
    chapters.push({
      ...meta,
      dirName,
      hubFile,
      hubUrl: hubFile ? encodeCoursePath(`${dirName}/${hubFile}`) : null,
      hubKey: hubFile ? '/course/' + `${dirName}/${hubFile}` : null,
      books,
      total: books.length,
    });
  }
  return { chapters, bookCount, bookPages };
}
