# 找色差 PRO · Color Hunter PRO

> 暗黑科技风手机端找色差休闲竞技小游戏 —— 在几乎相同的色块中，找到唯一不同的那一个。

## 在线体验（正式地址）

- **正式网址**：<https://game.binkay.cn/>（Vercel 托管 · 自动 HTTPS · 免备案；`main` 分支推送后自动重新部署）
- **备用地址**：
  - GitHub Pages：<https://binkay1217-create.github.io/color-hunter-pro/>（源码仓库 [`binkay1217-create/color-hunter-pro`](https://github.com/binkay1217-create/color-hunter-pro)）
  - 腾讯云 CloudBase 体验地址：<https://binkay-d2gwdlq5lfe47dfb6-1590255838.tcloudbaseapp.com/>（默认域名有安全提示页，首次需点「确定访问」；绑定已备案域名后可去掉，见 [docs/DEPLOY_TENCENT.md](docs/DEPLOY_TENCENT.md)）
- **Vercel 部署**：仓库已内置 `vercel.json` 与 Node 22.x 声明；在 Vercel 导入 GitHub 仓库、添加域名 `game.binkay.cn`（CNAME 指向 Vercel 给出的目标）即可，详见第 2 节「部署到 Vercel」。
- **更换域名**：`npm run site:set-url -- https://新域名/` → `npm run build` → 提交推送，站内 canonical / 分享卡片 / robots / sitemap 会一并更新。

- **版本**：v1.0.0
- **技术栈**：原生 JavaScript（ES Modules）+ Canvas 2D + CSS3 + Vite + Web Audio API + LocalStorage
- **运行时依赖**：**0 个**（打包产物不包含任何第三方运行时库）
- **数据**：全部保存在本机浏览器，不需要登录，不上传任何数据

> 健康提示：本游戏仅用于休闲娱乐和观察力练习，**不用于医疗诊断**，不能检测、诊断或判断色盲、色弱及其他眼科疾病。如有颜色辨识方面的疑问，请咨询专业医疗机构。

---

## 1. 功能总览

| 模块 | 已实现内容 |
| --- | --- |
| 首页 | 品牌 LOGO、找色差 PRO 标题、历史最高关卡 / 最高分数 / 最佳连击、开始游戏、四大模式入口、每日挑战入口、成就入口、设置入口、段位进度卡、每日状态 |
| 经典模式 CLASSIC | 3 条生命，3×3 起步逐关扩格（最高 10×10），色差平缓收窄，答对加分 / 连击 / 答错扣命，归零结算 |
| 限时模式 TIME ATTACK | 60 秒总倒计时、无生命值、每 2 关扩一格、点错清空连击并扣 4 秒、连击倍率、自然超时或惩罚耗尽结束 |
| 生存模式 SURVIVAL | 2 条生命（上限 3），色差收窄更快，每通过 10 关回复 1 条生命，空间足够时第 22 关开放 12×12 |
| 极限模式 EXTREME | 5×5 起步、每 2 关扩一格（最高 10×10 / 12×12）、2 条生命、单关倒计时 7.2s→2.6s、点错或超时扣命、超时同关换题、1.6× 得分倍率 |
| 每日挑战 DAILY | 以本地日期为种子生成 12 关固定题目（网格序列 3,3,4,4,5,5,6,6,7,8,9,10），同一天所有玩家同题；3 条生命；记录每日最佳、尝试次数、通关状态与历史详情 |
| 结算页 | 最终得分、最高关卡、正确点击、错误点击、最佳连击、平均反应、本局用时、纪录刷新徽章 / 未刷新提示、段位晋升、新解锁成就、重新挑战、返回首页、分享海报 |
| 分享海报 | Canvas 本地实时生成 1080×1440 PNG；优先系统文件分享（Web Share），不可用 / 失败时自动下载，弹窗内可再次保存或长按保存；不伪造分享成功 |
| 成就系统 | 21 个成就，全部依据真实游戏数据解锁，永久保存，展示进度与解锁日期，支持全部 / 已解锁 / 未解锁筛选 |
| 段位系统 | 色彩新手 → 观察学徒 → 颜色猎手 → 视觉达人 → 色彩专家 → 色彩大师 → 传奇猎手 → PRO 王者，由段位分实时计算 |
| 设置 | 音效、背景音乐、震动、动态效果、三套色彩主题、游戏规则说明、关于与隐私、清除本地数据（二次确认） |
| 兼容与体验 | 竖屏优先、刘海屏安全区、无横向滚动、Pointer / Touch 输入、切后台自动暂停并冻结计时、Web Audio 实时合成音效、资源加载失败兜底 |

---

## 2. 快速开始

### 环境要求

- Node.js ≥ 20.19（开发时使用 v24.19.0）
- npm ≥ 10（开发时使用 11.17.0）
- 端到端测试需要本机安装 Chrome 或 Edge（`playwright-core` 不下载浏览器）

### 安装与运行

```bash
npm install          # 安装开发依赖（vite / vitest / playwright-core）
npm run dev          # 启动开发服务器，默认 http://localhost:5173
npm run build        # 生产构建，输出到 dist/
npm run preview      # 本地预览生产构建，默认 http://localhost:4173
npm test             # 单元测试（Vitest，131 项）
npm run test:e2e     # 端到端测试（自动构建 + vite preview + 本机 Chrome/Edge）
npm run deploy:tcb -- -e <环境ID>   # 部署到腾讯云 CloudBase 静态网站托管（需先 tcb login，详见 docs/DEPLOY_TENCENT.md）
npm run deploy:pages # 发布到 GitHub Pages（需要先 npm run build；推送 dist/ 到 gh-pages 分支）
npm run site:set-url -- https://你的子域名/   # 切换站点对外地址（canonical / 分享图 / sitemap）后再重新构建部署
```

> 端到端测试可用环境变量指定浏览器：`CHROME_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" npm run test:e2e`。

### 部署

`npm run build` 后直接部署 `dist/` 静态目录即可。`vite.config.js` 使用 `base: './'`，产物使用相对路径，可部署在任意子路径下。

- **当前线上站点（正式）**：Vercel，自定义域名 <https://game.binkay.cn/>；`main` 分支 `git push` 后自动构建部署（配置见 `vercel.json`）。
- **备用地址**：GitHub Pages <https://binkay1217-create.github.io/color-hunter-pro/>（从 `gh-pages` 分支发布，`npm run deploy:pages` 更新）。
- **腾讯云 CloudBase（已部署）**：环境 `binkay-d2gwdlq5lfe47dfb6`（上海，体验版），默认域名 <https://binkay-d2gwdlq5lfe47dfb6-1590255838.tcloudbaseapp.com/>。受腾讯云默认域名安全策略影响，首次访问需先点击腾讯云“页面访问提示”里的「确定访问」（约 8 小时有效），仅适合测试；绑定已 ICP 备案的自定义域名后即可去除提示。详见 **[docs/DEPLOY_TENCENT.md](docs/DEPLOY_TENCENT.md)**（含实测记录、控制台步骤、`npm run deploy:tcb -- -e <环境ID>` 脚本、COS + CDN 与 EdgeOne Pages 备选）。
- 仓库根目录的 `release/color-hunter-pro-v1.0.0-dist.zip`（本地生成，不入库）为同一份 `dist/` 的压缩备份。
- **手动部署到其他静态托管**（腾讯云 COS / EdgeOne、Cloudflare Pages、Netlify、Vercel 等）：上传整个 `dist/` 目录即可；站点使用 hash 路由（`#/...`），无需服务器重写规则。
- `public/` 中的 `manifest.webmanifest`、`og-cover.png`、`robots.txt`、`sitemap.xml`、`404.html` 会原样复制进 `dist/`；若更换域名，请同步修改 `index.html` 中 `og:url / og:image / canonical` 与 `robots.txt`、`sitemap.xml` 内的绝对地址。

### 部署到 Vercel（免备案，推荐）

仓库已内置 `vercel.json`（Vite 框架、`npm run build`、输出 `dist`）并在 `package.json` 声明 Node 22.x，可直接被 Vercel 识别：

1. 打开 <https://vercel.com/new>，用 GitHub 登录并授权访问 `binkay1217-create/color-hunter-pro`，点击 **Import**。
2. 构建设置保持默认即可（Framework: Vite；Build Command: `npm run build`；Output Directory: `dist`；无需环境变量），点击 **Deploy**。
3. 部署完成后进入项目 → **Settings → Domains** → 添加 `game.binkay.cn`。
4. 按 Vercel 页面提示到域名 DNS 面板添加 CNAME 记录（主机记录 `game`，记录值粘贴 Vercel 给出的目标），等待 DNS 生效，Vercel 会自动签发 HTTPS 证书。
5. 域名可访问后，执行 `npm run site:set-url -- https://game.binkay.cn/` → `npm run build` → 提交并 `git push`，Vercel 会自动重新部署（也可让 AI 助手代为完成）。

说明：`game.binkay.cn` 子域没有 CAA 限制；原有的 `binkay.cn` / `www` 记录指向现有 Vercel 项目，保持不动即可。Vercel 服务在境外，不需要 ICP 备案；个人非商业用途可用 Hobby 免费套餐（额度与条款以 Vercel 官网为准）。

构建体积（v1.0.0）：

| 文件 | 原始大小 | gzip |
| --- | --- | --- |
| `dist/index.html` | 2.94 kB | 1.61 kB |
| `dist/assets/index-*.css` | 46.27 kB | 9.85 kB |
| `dist/assets/index-*.js` | 124.23 kB | 40.99 kB |

另有 SVG / PNG 图标约 62 kB。无外部字体、无外部图片、无外部音频、无网络请求。

---

## 3. 技术架构

```
找色差PRO/
├── index.html                  入口 HTML（内联首屏样式、OG 分享元信息、加载失败兜底）
├── package.json / package-lock.json
├── vite.config.js              Vite + Vitest 配置（base: './'）
├── scripts/
│   ├── deploy-cloudbase.mjs    腾讯云 CloudBase 静态托管部署脚本（npm run deploy:tcb）
│   └── deploy-pages.mjs        GitHub Pages 发布脚本：推送 dist/ 到 gh-pages 分支（npm run deploy:pages）
├── public/                     favicon、SVG/PNG 图标、manifest、og-cover、robots、sitemap、404
├── src/
│   ├── main.js                 组装依赖并启动 App
│   ├── core/                   与 DOM 无关的核心逻辑
│   │   ├── color.js            OKLCH / OKLab ↔ sRGB、色域映射、色差、方块颜色生成
│   │   ├── rng.js              xmur3 哈希 + mulberry32 可复现随机数
│   │   ├── seeds.js            每日 / 普通对局种子
│   │   ├── LevelGenerator.js   模式 + 关卡 + 种子 → 题目
│   │   ├── ScoreManager.js     独立计分器（纯函数、可复现）
│   │   ├── GameEngine.js       通用状态机：阶段锁定、计时、暂停、生命、结算
│   │   ├── RankSystem.js       段位分与 8 个称号
│   │   ├── EventBus.js         事件总线
│   │   └── constants.js        阶段、结束原因、时序常量
│   ├── modes/                  模块化模式定义（classic / timeAttack / survival / extreme / daily）
│   │   └── helpers.js          渐进网格、色差衰减、时限衰减、12×12 空间判断
│   ├── render/
│   │   ├── BoardRenderer.js    Canvas 2D 棋盘：DPR、布局、命中检测、环/粒子/飘字/抖动
│   │   └── PosterRenderer.js   1080×1440 成绩海报绘制
│   ├── ui/
│   │   ├── App.js              hash 路由、离开守卫、设置应用、全局事件
│   │   ├── screens/            Home / Game / Result / Achievements / Daily / Settings
│   │   ├── components/         Modal、Toast
│   │   ├── icons.js            自绘内联 SVG 图标与 LOGO
│   │   └── dom.js              模板与事件委托工具
│   ├── services/
│   │   ├── ProgressService.js  成绩写入、新纪录、成就解锁、段位变化、首页概要
│   │   └── ShareService.js     系统分享 → 下载降级编排
│   ├── achievements/definitions.js   21 个成就及解锁条件
│   ├── storage/
│   │   ├── StorageManager.js   LocalStorage 封装、数据规整、损坏恢复、内存降级
│   │   └── defaults.js         数据模型默认值、主题列表
│   ├── platform/
│   │   ├── PlatformAdapter.js  平台能力接口
│   │   ├── BrowserAdapter.js   标准浏览器实现（Web Share / 下载 / 震动 / 可见性 / 音频）
│   │   ├── DouyinAdapter.js    抖音容器安全探测与降级（见第 6 节）
│   │   ├── AudioService.js     Web Audio 实时合成音效与背景音乐
│   │   └── index.js            自动选择适配器
│   ├── utils/                  math / date / format
│   └── styles/                 tokens / base / animations / components / screens
├── tests/
│   ├── unit/                   11 个测试文件、131 项单元测试
│   └── e2e/run.mjs             端到端测试（Playwright 驱动真实 Chrome/Edge）
├── docs/                       测试报告、已知问题、腾讯云部署指南
├── release/                    本地打包的 dist 压缩包（.gitignore 忽略）
├── CHANGELOG.md
└── README.md
```

### 分层原则

1. **逻辑与渲染分离**：`GameEngine` 不引用 DOM / Canvas；`BoardRenderer` 只负责画和命中检测。引擎通过 `EventBus` 发出 `start / level / correct / wrong / timeout / over` 等事件，`GameScreen` 订阅后驱动画面与音效。
2. **数据与页面分离**：所有成绩的写入、纪录比较、成就解锁、段位计算都在 `ProgressService`，页面只读取结果并渲染。
3. **模式模块化**：四种常驻模式与每日挑战各自是一个模式定义对象（生命、时长、惩罚、倍率、网格曲线、色差曲线、单关时限、规则文案），共用同一个 `GameEngine`，规则互不混淆。
4. **时钟可注入**：`GameEngine` 的所有计时基于注入的 `now()`，由外部每帧调用 `tick(now)` 推进。UI 使用 `requestAnimationFrame`，单元测试使用可控时钟，使倒计时、锁定、暂停、超时等逻辑完全确定、可复现。

---

## 4. 玩法与数值设计

### 4.1 模式参数

| 模式 | 生命 | 总时长 | 单关时限 | 网格（关卡 → 尺寸） | 色差曲线（OKLab） | 错误处理 | 得分倍率 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 经典 CLASSIC | 3 | — | — | 每关 +1 档，3→10 | `max(0.055, 0.22×0.96^(L-1))` | 扣 1 命、清空连击 | 1.0 |
| 限时 TIME ATTACK | 无 | 60s | — | 每 2 关 +1 档，3→10 | `max(0.06, 0.20×0.965^(L-1))` | 扣 4 秒、清空连击 | 1.1 |
| 生存 SURVIVAL | 2（上限 3） | — | — | 每关 +1 档，3→10；设备允许且 ≥22 关时 12 | `max(0.05, 0.22×0.94^(L-1))` | 扣 1 命、清空连击；每 10 关 +1 命 | 1.2 |
| 极限 EXTREME | 2 | — | `max(2.6, 7.2−0.24×(L-1))` 秒 | 每 2 关 +1 档，5→10；设备允许且 ≥21 关时 12 | `max(0.042, 0.14×0.955^(L-1))` | 点错扣 1 命；超时扣 1 命并同关换题 | 1.6 |
| 每日 DAILY | 3 | — | — | 固定序列 `[3,3,4,4,5,5,6,6,7,8,9,10]` | `max(0.06, 0.20×0.94^(L-1))` | 扣 1 命、清空连击；同关不换题 | 1.0 |

- 网格数量与色差**不会同步无限制收紧**：10 关左右网格到顶后，色差仍按指数衰减但始终受安全下限约束。
- 所有模式的色差下限都不低于 **0.042 OKLab**（`MIN_TILE_DELTA`），这是面向小方块、不同屏幕的保守可辨识下限；颜色生成器绝不会产出低于该值的题目。
- 12×12 只在生存 / 极限模式开放，并同时要求：当前关卡达到阈值 **且** `canUse12ForViewport(宽, 高)` 判定单格 ≥ 26 CSS px（例如 390×844 为 30.5px → 允许；320×568 为 24.7px → 不允许）。

### 4.2 计分公式（`src/core/ScoreManager.js`）

```
基础分      = 100
关卡加成    = min(level, 25) × 10
速度加成    = round(100 × 0.5 × clamp((3000 − reactionMs) / 3000, 0, 1))
小计        = 基础分 + 关卡加成 + 速度加成
连击倍数    = 1 + min(comboStreak − 1, 15) × 0.1      // 首次答对 1.0，第 16 连击起封顶 2.5
模式倍数    = 模式定义的 scoreMultiplier
最终得分    = max(1, round(小计 × 连击倍数 × 模式倍数))
```

- 计分器为纯函数，相同输入永远得到相同结果，异常输入会被兜底，不产生 `NaN`。
- 反应时间 = 从题目进入可操作状态（`PLAYING`）到点击正确方块的活跃时间；暂停时间、锁定动画时间均不计入。
- 平均反应时间只统计答对时的反应；纪录页的“最佳平均反应”只统计单局答对 ≥ 5 题的对局，避免偶然值。

### 4.3 难度与反作弊细节

- **阶段状态机**：`IDLE → PLAYING → (TRANSITION | FEEDBACK) → PLAYING / OVER`。只有 `PLAYING` 阶段接受点击；答对后立即锁定 260ms，答错锁定 280ms，超时锁定 360ms。连点、动画期间误触、结束后点击全部被引擎忽略。
- **归零瞬间点击**：倒计时归零的同一帧点击按超时处理，不再计分。
- **精确计时**：所有截止时间都以“活跃时间”计算；暂停时活跃时间冻结，恢复后继续。

---

## 5. 颜色算法（`src/core/color.js`）

1. **OKLCH → OKLab → 线性 sRGB → sRGB**，使用 Björn Ottosson 的标准矩阵与传递函数。
2. **色域映射**：若候选颜色超出 sRGB 色域，保持亮度 L 与色相 h 不变，二分降低彩度 C 直到进入色域，再输出 `#RRGGBB`。这样所有设备上的 Canvas 拿到的都是确定、在色域内的颜色，不会被浏览器二次裁剪而意外缩小色差。
3. **基础色**：在 L∈[0.60, 0.77]、C∈[0.13, 0.21] 内随机取色并映射回色域，要求映射后 L ≥ 0.56、C ≥ 0.085（失败重试，最多 48 次，最后回退到固定安全色）。基础色始终明亮、饱和，与深色背景形成高对比。
4. **异色**：在 OKLab 空间沿随机三维方向（明度、红绿、黄蓝）移动目标色差距离，映射回 sRGB 后**对最终 HEX 复算真实色差**；若色域映射吃掉了色差则放大步长重试。最多 96 次尝试，取最接近目标值且不低于下限的结果；极端兜底沿亮度方向强制产生 ≥ 下限的异色。返回的 `actualDelta` 与对最终 HEX 的独立复算一致。
5. **唯一解保证**：棋盘只存 `baseHex / oddHex / targetIndex`，渲染时 `index === targetIndex ? oddHex : baseHex`，几何参数完全一致，不存在第三色。生成器强制 `baseHex !== oddHex` 且 `actualDelta ≥ 0.042`，否则抛错重试。
6. **确定性**：`generateTileColors(rng, targetDelta)` 只依赖传入的 PRNG；相同种子必然得到相同颜色。

单元测试对 6 档目标色差各 120 组样本进行了独立复算校验（详见 `docs/TEST_REPORT.md`）。

---

## 6. 每日挑战机制

- 每一天的种子由**本地日期** `YYYY-MM-DD` 决定：`color-hunter-pro:daily:<date>`；引擎再按 `level` 与 `attempt` 派生子种子：
  `color-hunter-pro:daily:<date>:level:<L>:attempt:0`。
- 因此同一天、同一关卡的颜色、网格、异色位置、目标色差对所有人都完全一致，重复挑战也不会换题；跨过本地 00:00 后自动进入新的一天。
- 成绩按日期记录：今日最佳分、最高关卡、最佳连击、正确 / 错误点击、平均反应、是否通关、尝试次数、最近挑战时间。
- 允许重复挑战：只有更高的分数会刷新最佳分数；最高关卡与最佳连击独立取最大值；通关状态一旦达成不会回退。
- 历史战绩按日期倒序列出，点击任意一天可查看详情。
- **边界说明**：日期取自设备本地时间，没有服务端；修改系统时间 / 时区会改变题目。这是“无后端、纯本地”设计下的有意取舍，详见 `docs/KNOWN_ISSUES.md`。

---

## 7. 本地存档

- 存储键：`color-hunter-pro:v1`（LocalStorage，JSON）。
- 结构：`settings` / `records.{classic,timeAttack,survival,extreme}` / `daily` / `totals` / `achievements` / `meta`。
- 所有读取都经过 `normalizeData`：缺字段补默认值、非法数值归零、未知字段忽略、旧版本结构可平滑升级。
- JSON 损坏时：自动把原始文本备份到 `color-hunter-pro:v1:corrupt:<timestamp>`，重置为默认数据，不白屏。
- LocalStorage 不可用（隐私模式 / 容器限制）时自动降级为内存存储，游戏仍可完整游玩，但刷新后不保留数据，测试会覆盖此路径。
- 清除数据：设置页 → 两次确认弹窗 → 清空成绩、成就、每日记录并恢复默认设置。

---

## 8. 平台适配与抖音小站兼容

### 8.1 适配层

| 能力 | BrowserAdapter（标准浏览器） | DouyinAdapter（探测到 `window.tt` / `window.byteDance` 时） |
| --- | --- | --- |
| 音频 | Web Audio 实时合成，首次手势后创建 / 恢复 | 继承浏览器实现 |
| 系统文件分享 | `navigator.share` + `canShare({files})`，20 秒超时兜底 | 继承浏览器实现 |
| 下载 / 保存 | `<a download>` + Blob URL | 继承浏览器实现 |
| 震动 | `navigator.vibrate`（存在才调用） | 若 `tt.vibrateShort` 存在则调用，否则回退浏览器实现 |
| 可见性 / 暂停 | `visibilitychange` + `pagehide` | 继承浏览器实现 |

### 8.2 已落实的兼容措施

- 纯标准 HTML5 / CSS3 / JavaScript，`build.target = es2020`，CSS 目标 `chrome80 / safari13`。
- 首屏内联暗色底，避免白屏闪烁；脚本 12 秒未启动时显示加载失败提示与“重新加载”按钮。
- 不自动播放声音：音频上下文只在用户首次点击 / 按键后创建或恢复。
- 页面切到后台：游戏计时立即冻结并显示暂停遮罩；回到前台后需点击“继续挑战”，经过 3-2-1 倒数才恢复计时（避免回到前台瞬间超时）。背景音乐同步挂起 / 恢复。
- 触摸优先：棋盘使用 Pointer Events（不支持时回退 `touchstart` / `mousedown`），`touch-action: none`，无 300ms 点击延迟；同一格快速连点只结算一次。
- 布局：`viewport-fit=cover` + `env(safe-area-inset-*)`；`100dvh` 带 `vh` 回退；无横向滚动；极矮横屏单独压缩 HUD。
- 无登录、无第三方统计 / 广告 SDK、无外部请求、无外链跳转、无虚假排行榜。
- 所有图标为自绘 SVG 几何图形，音效 / 音乐为 Web Audio 实时合成，海报在本地 Canvas 生成 —— 不使用任何盗版或外部素材。

### 8.3 抖音专属能力（明确未接入）

当前**没有**抖音 AppID、开放平台权限、真实容器与官方接口文档，因此：

- 未接入抖音登录、支付、排行榜、云存储、站内分享等任何专属接口；
- `DouyinAdapter` 只做“存在才调用”的安全探测（`window.tt` / `window.byteDance`、`tt.vibrateShort`），探测不到即降级；
- 所有平台相关能力都集中在 `src/platform/`，拿到正式权限与文档后只需在该目录内替换 / 扩展实现；
- **没有伪造**任何接口、密钥、授权状态或审核结果。

### 8.4 测试边界（重要）

| 环境 | 状态 |
| --- | --- |
| 本地桌面 Chrome（Windows 11，Chromium 159，真实 Chrome + Playwright 自动化） | ✅ 已通过（单元测试 + 全量 E2E） |
| 本地桌面 Edge（Windows 11，Chromium，Playwright 自动化） | 见 `docs/TEST_REPORT.md` 的最终结果 |
| 移动端浏览器（Android / iOS 真机） | ❌ **未实测**；仅完成多尺寸视口 + 触摸事件模拟 |
| 抖音实际运行环境（真机容器 / 开发者工具） | ❌ **未实测**；无账号、AppID 与容器条件 |
| iOS Safari 真机 | ❌ **未实测** |

三类环境不能混为一谈。E2E 中的“移动端”只是 Chromium 的移动视口 + 触摸模拟，不等同于真机；上线前仍需按 `docs/TEST_REPORT.md` 的“待办实测清单”在 Android / iOS 真机与抖音容器中回归。

---

## 9. 自动化测试

```bash
npm test            # 单元测试：11 个文件、131 项
npm run test:e2e    # 端到端：17 个场景，自动构建 + 预览 + 真实浏览器点击
```

- **单元测试**（`tests/unit/`）覆盖：颜色转换 / 色域映射 / 色差下限与多样性、可复现随机、网格与色差曲线、12×12 开关、每日种子一致性、计分公式与封顶、段位门槛与进度、五种模式的引擎状态机（连点、锁定、倒计时、惩罚、超时、暂停、通关、结束）、存档规整 / 损坏恢复 / 刷新持久化、全部 21 个成就的真实解锁路径。
- **端到端测试**（`tests/e2e/run.mjs`）在真实 Chrome / Edge 中点击真实按钮并触摸真实棋盘：完整打完经典、限时、生存、极限、每日挑战，验证结算、海报下载、Web Share 四种分支、成就筛选、设置持久化、二次确认清空、刷新后数据保留，以及 6 种视口 / 方向的布局。
- 详细结果、环境、覆盖矩阵、测试过程发现并修复的问题、未覆盖项：见 **[docs/TEST_REPORT.md](docs/TEST_REPORT.md)**。
- 已知限制与待办：见 **[docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md)**。

---

## 10. 隐私与健康提示

- 不要求登录，不采集姓名、手机号、位置、通讯录、设备标识等任何个人信息。
- 无第三方统计、广告、埋点或远程接口；所有成绩、设置、每日记录只写入当前浏览器的 LocalStorage。
- 分享海报完全在本地生成，只有用户主动触发系统分享时才会把图片交给系统分享面板。
- 本游戏是休闲观察力挑战，**不是医疗或体检工具**，不用于检测、诊断或判断色盲、色弱及任何眼科疾病。请勿将其用于健康评估；如有疑虑请咨询专业医疗机构。建议在光线充足的环境下适度游戏。

---

## 11. 许可与素材

- 项目代码为原创实现，可自由用于本项目后续运营与迭代。
- 图标、LOGO、海报、界面图形全部由代码与内联 SVG / Canvas 实时绘制；音效与背景音乐由 Web Audio 实时合成，不包含任何第三方素材。
- 开发依赖：Vite（MIT）、Vitest（MIT）、playwright-core（Apache-2.0），均只用于构建与测试，不进入运行时产物。

## 12. 版本记录

见 [CHANGELOG.md](CHANGELOG.md)。
