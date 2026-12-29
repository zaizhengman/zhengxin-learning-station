# 正心工控 · 电气自动化星海 学习站（本地 V1）

本地可运行的学习站：**先看课 / 免注册 1 分钟测评 → 推荐首册 → 想保存再注册 → 51 册课件 → 学习进度/打卡 → 管理后台/CSV 导出**。

> 目标：先在本机跑通「自己网站 + 用户注册 + 测评分流」的完整链路；不接真实短信、不接支付、不部署公网。上线版另做。

**开源仓库**：https://github.com/zaizhengman/zhengxin-learning-station  
代码采用 MIT 许可证（见 `LICENSE`）；课程课件不重复放进本仓库，版权与获取方式见 `NOTICE.md`。

**课件在线版**：https://zaizhengman.github.io/zhengxin-gongkong-ppt/ （V6.1.033，51 册 · 7 个已开放关卡）  
**要把它部署成公网网页版**：看 [docs/网页版部署.md](docs/网页版部署.md)（Docker / Node + Caddy / 上线前检查 / 备份）。  
配套：`Dockerfile`、`compose.yaml`、`deploy/Caddyfile`。

## 一、启动

要求：Node.js 26+（当前开发环境是 Node 26.13.1）。**零第三方依赖、不用 npm install。**

### 第一次克隆：先把课件放到 `course/`

本仓库不包含约 164MB 的 V6.1.033 课件，需要单独拿（只需一次）：

```powershell
git clone https://github.com/zaizhengman/zhengxin-gongkong-ppt.git course
# 或用浏览器下载课件仓库 zip，解压后把里面的 index.html、A星图总览/、第0关/… 放到 course/
```

> 克隆完成后，`course/` 里应能直接看到 `index.html`、`A星图总览/`、`第0关/` … `第7关/`。  
> 注意：`course/`、`data/` 都在 `.gitignore` 里，不会被提交到本仓库。

### 启动

最简单：双击 **`启动学习站.bat`**。  
或者在本目录命令行运行：

```powershell
node server.mjs
```

打开：**http://127.0.0.1:8788/**

默认只监听本机 `127.0.0.1:8788`。要让同一 Wi-Fi 的手机访问（可选）：

```powershell
$env:ZX_HOST='0.0.0.0'; node server.mjs
# 手机访问 http://<这台电脑的局域网IP>:8788/
```

端口占用时：`$env:ZX_PORT='8789'; node server.mjs`。

> 启动后**保持黑窗口开着**；关闭窗口/按 Ctrl+C 就停止网站。数据在 `data/learning.db`，重启不丢。

## 二、账号

| 角色 | 账号 | 密码 | 说明 |
|---|---|---|---|
| 管理员 | `admin` | `zx-admin-2026`（默认） | 登录后顶栏出现「管理后台」，可查看用户/测评/跟进/导出 CSV |
| 演示学员 | `13800000001` | `demo123456` | 需运行 `node scripts/seed-demo.mjs` 创建（带画像、6/10 测评、3 册学习记录、1 次打卡） |

管理员默认密码也写在 `data/管理员初始密码.txt`（首次启动生成）。首次启动前可用环境变量覆盖：

```powershell
$env:ZX_ADMIN_PASSWORD='换成你的密码'; node server.mjs
```

普通注册：首页/登录页 → 注册 → 手机号 + 密码（**本地演示不接真实短信**）→ 直接去做测评。  
**学习情况（画像）是可选填的**：结果页/个人中心/学习中心都能补充，不填也能先测、先看课。

> 开源仓库从无数据开始：`data/` 不入库。第一次 `node server.mjs` 会生成管理员（默认密码 `zx-admin-2026`，同时写入 `data/管理员初始密码.txt`）；要演示数据，网站运行时另开窗口跑 `node scripts/seed-demo.mjs`。

## 三、页面

- `/` 首页：51 册 · 7 个已开放关卡课件入口 + 测评入口 + 微信联系
- `/register` 注册；`/login` 登录
- `/onboarding` 可选：学习情况（身份/学历/专业/基础/目标/每天时间）
- `/assessment` 10 道基础测评（**不登录也能测**）；`/result` 得分/等级/首册/路线/逐题解析；游客结果存当前标签页，注册/登录后可一键保存
- `/learn` 学习中心：7 关 51 册目录、已打开进度、最近学习、今日打卡
- `/me` 个人中心：账号、画像、测评、学习概况
- `/admin` 管理后台：用户列表、搜索/按等级/按跟进状态筛选、详情、跟进状态、CSV 导出
- `/course/...` 现有 V6.1.033 网页版课件（**原文件未改**；本地服务器在返回 HTML 时注入 `tracker.js`，记录访问并显示「← 学习中心」小按钮）

## 四、测评与推荐口径

10 道题覆盖电气安全、电工基础、PLC、变频、伺服、模拟量。答完后按 0–10 分给 5 档；**首册、主线起点、按钮三处使用同一个推荐来源**：

| 分数 | 等级 | 主线起点 | 默认第一册 |
|---|---|---|---|
| 0–2 | 刚起步 | 第 0 关 | 0.0 开学第一课：把电柜认全 |
| 3–4 | 有电气基础 | 第 1 关 | 1.1 常见元器件 |
| 5–6 | 可以开始 PLC | 第 2 关 | 2.1 S7-1200 硬件入门 |
| 7–8 | 可以进入核心进阶 | 第 3 关 | 3.1 模拟量处理 |
| 9–10 | 可以挑战高阶 | 第 4 关 | 4.1 数据解析（第 3 关只作可选复习） |

**安全题优先**：前两道安全题只要错一道，首册改为 `0.2 安全规范与防护`，但主线档位保留；补完再接主线第一册。  
班型建议会参考画像（工科/学历/现场经验），只作「先了解/先试训」建议，**不是录取或就业承诺**。页面已写明这一点。

### 稳定册标识

册目录以 `course/A星图总览/assets/data.js` 的 51 条 `deck` 为源；每册保存永久 `book_id`（如 `ch0_04`），文件路径只负责定位当前版本。课件改文件名不会重置已有进度；旧版按路径记的进度启动时会自动迁移。  
“已打开”只证明打开过页面，不等于学完。

## 五、数据与文件

```
正心工控学习站-本地V1/
├─ server.mjs              Node HTTP 服务 + API + 静态课件挂载 + tracker 注入
├─ lib/
│  ├─ db.mjs               SQLite 表 + 管理员初始化 + scrypt 密码哈希
│  ├─ catalog.mjs          扫描 course/ 生成 7 关 51 册目录
│  └─ assessment.mjs       10 道题、评分、推荐
├─ public/                 本地站前端（首页/注册/测评/学习/后台/样式/脚本）
├─ course/                 V6.1.033 静态课件整包（358 文件，约 164MB，原文件未改）
├─ data/learning.db        SQLite：users/profiles/assessments/progress/checkins/sessions
├─ scripts/
│  ├─ smoke.mjs            54 项 API 冒烟测试
│  ├─ ui-shots.mjs         无头浏览器检查 + 页面截图
│  ├─ ui-flow.mjs          浏览器流程：注册→测评→结果→可选画像
│  ├─ ui-guest-flow.mjs    浏览器流程：免注册测评→结果→注册并保存
│  ├─ seed-demo.mjs        造演示学员（演示账号）
│  └─ reset-data.mjs       清空所有用户/测评/记录（先停 server）
├─ screenshots/            验收截图
├─ 启动学习站.bat
└─ README.md
```

### 清空本地数据

先 Ctrl+C 停掉网站，再：

```powershell
node scripts/reset-data.mjs
node server.mjs
```

会删除 `data/learning.db*` 与管理员初始密码文件；重启后自动建空库和管理员（默认密码 `zx-admin-2026`）。

### 跑测试

网站保持运行，在另一个窗口：

```powershell
node scripts/smoke.mjs     # 54 项接口/权限/访客/推荐/稳定ID/CSV 检查；会新增一条冒烟测试用户
node scripts/ui-shots.mjs  # 无头浏览器逐页检查 + 重新生成 screenshots
node scripts/ui-flow.mjs   # 真实浏览器表单流程：注册→10题→结果→可选学习情况
node scripts/ui-guest-flow.mjs # 访客测评→注册→保存结果
```

> 跑完 smoke 后如果不想留测试用户，用上面的 `reset-data.mjs` 清空再 `seed-demo.mjs` 重建演示数据即可。

## 六、V1 的边界（还没做）

- 不接真实短信验证码、微信登录、微信支付、B站支付；不部署公网；
- 不接 AI 聊天/AI 批改；不接企业微信/SCRM；
- 学习进度以「打开过的页面」自动记录，不是「学完/视频看完」的精确进度；
- 管理员密码为本地演示默认值，上线前必须换掉/换成正式认证；
- 用户协议、隐私政策、ICP 备案、域名/云服务器：上公网版时再补。

## 七、下一版建议

1. 云部署 + 域名 + HTTPS + 备案 + 手机号验证码/微信登录；
2. 内容付费（299/499）与订单；
3. 公众号/小程序/服务通知；
4. 从网站测评结果分流到企业微信/群（2000 额度只接高意向）；
5. AI 助教/错题本/学习计划；
6. 管理员角色拆分、操作日志、批量通知。

## 八、开源与版权

- 程序代码：**MIT**，见 [LICENSE](LICENSE)；
- 课件内容：版权归正心工控所有，不在本仓库内；获取与使用说明见 [NOTICE.md](NOTICE.md)；
- 本仓库不含真实用户数据和本地管理员密码。
