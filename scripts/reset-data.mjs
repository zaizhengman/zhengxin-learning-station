// 清空本地 V1 的所有用户、测评、学习记录（保留课件、页面代码）。
// 用法：先按 Ctrl+C 停掉 server.mjs，再执行 node scripts/reset-data.mjs，然后重新启动。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dataDir = path.join(ROOT, 'data');
let removed = 0;
for (const name of ['learning.db', 'learning.db-wal', 'learning.db-shm', '管理员初始密码.txt']) {
  const fp = path.join(dataDir, name);
  try { if (fs.existsSync(fp)) { fs.rmSync(fp, { force: true }); removed++; console.log('已删除', name); } } catch (e) { console.error('删除失败（请先停掉 server.mjs）:', e.message); process.exitCode = 1; }
}
console.log(removed ? '本地数据已清空。重新启动 server.mjs 后会自动重建空库和管理员账号。' : '没有找到要清空的本地数据。');
