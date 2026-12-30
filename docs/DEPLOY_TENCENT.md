# 腾讯云部署指南 · 找色差 PRO v1.0.0

本游戏是**纯静态站点**（HTML + CSS + JS + 图标，无后端、无数据库、无环境变量），构建产物 `dist/` 可以直接放到任何静态托管上。

腾讯云上有三种常见做法，按你的情况选一种即可：

| 方案 | 适合场景 | 是否需要自己买域名 / 备案 | 费用 | 大致耗时 |
| --- | --- | --- | --- | --- |
| **A. CloudBase 静态网站托管（推荐先试）** | 想尽快上线、手机能直接打开、不想运维服务器 | 平台提供默认访问域名（**有腾讯云安全提示中间页，需点一次「确定访问」**，仅适合测试）；绑定自有域名时按腾讯云要求备案 | 以云开发控制台当前计费说明为准（常有新用户体验套餐 / 免费额度，开通前请确认） | 约 10 分钟 |
| **B. COS 对象存储 + CDN 静态网站** | 正式运营，已有**已备案**域名，希望长期稳定 | 中国内地地域绑定自定义域名需要 ICP 备案 | 存储 + 请求 + 流量/CDN 按量计费 | 30–60 分钟（备案另算） |
| **C. EdgeOne Pages** | 想直接连接 GitHub 仓库自动部署 | 有默认域名；自定义域名按平台要求 | 以 EdgeOne 控制台为准 | 约 10 分钟 |

> 腾讯云控制台菜单名称与计费政策会调整，下文以当前常见路径描述；**开通任何计费资源前，请先在控制台价格页确认，并设置费用告警 / 预算**。

> **实测记录（2026-12-31，环境 `binkay-d2gwdlq5lfe47dfb6`，上海地域，体验版，Active）**
>
> - 已用 `npm run deploy:tcb -- -e binkay-d2gwdlq5lfe47dfb6 --verify` 成功上传并通过一致性校验，线上文件列表与 `index.html` 默认首页正常。
> - 默认域名：<https://binkay-d2gwdlq5lfe47dfb6-1590255838.tcloudbaseapp.com/>
> - **默认域名受腾讯云安全策略限制**：腾讯云对 2025-10-09 之后新建环境的默认域名启用「页面访问提示」——首次打开会显示腾讯云的“风险提醒（测试域名，仅供开发测试使用）”页面（HTTP 404 状态），需要点击 **「确定访问」** 写入一个约 8 小时有效的 Cookie 后才会进入游戏；同一浏览器在有效期内可直接访问。B 端请求还会被附加 `Content-Disposition: attachment`。
> - 实测点击「确定访问」后游戏完全正常：首页加载、开始游戏、答对进入第 2 关并计分，JS/CSS/图标等资源均正常加载。
> - **结论**：默认域名只能用于临时测试与验收；要获得干净、可长期分享的腾讯云网址，必须在静态网站托管控制台绑定已完成 ICP 备案的自定义域名并配置 HTTPS。详见下方 A2 第 6 步。
> - 部署时 `.nojekyll` 等点文件不会被 CloudBase 上传，脚本已自动忽略（`--ignore ".nojekyll"`），避免 `--verify` 误报缺失。

---

## 方案 A：CloudBase 静态网站托管（推荐）

### A1. 准备

1. 注册 / 登录腾讯云并完成实名认证：<https://cloud.tencent.com/>
2. 本地已构建出 `dist/`：在项目根目录执行 `npm run build`（本仓库当前已包含一份最新的 `dist/`，可直接使用）。
3. `dist/` 根目录结构应类似：

```
dist/
├── index.html
├── 404.html
├── favicon.svg
├── manifest.webmanifest
├── og-cover.png
├── robots.txt
├── sitemap.xml
├── assets/        （css + js）
└── icons/         （PNG / SVG 图标）
```

### A2. 控制台手动上传（零命令行）

1. 打开云开发 CloudBase 控制台：<https://console.cloud.tencent.com/tcb>，按提示开通云开发。
2. **新建环境**：名称如 `color-hunter-pro`，地域选离你近的（如上海 / 广州），套餐按页面提示选择（先用体验 / 按量套餐即可）。
3. 进入该环境 → 左侧 **静态网站托管** → 点击开通（若未开通）。
4. 进入 **文件管理**，把本地 `dist` 文件夹**里面的全部内容**上传到根目录：
   - 打开 `dist` 文件夹，全选其中的文件与子文件夹（`index.html`、`assets`、`icons` 等）拖入上传；
   - **不要**把整个 `dist` 文件夹再套一层上传，上传后根目录必须直接看到 `index.html`；
   - `.nojekyll` 是 GitHub Pages 专用点文件，CloudBase 不会上传它，忽略即可；`404.html`、`images/`、`sounds/` 等非必需文件不影响运行。
5. 在 **静态网站托管** 页面找到 **默认域名**（形如 `https://<环境ID>-<数字>.tcloudbaseapp.com`，以控制台显示为准），在电脑和手机浏览器打开验证：
   - **首次访问会先看到腾讯云的“页面访问提示（测试域名）”**，点击「确定访问」后进入游戏首页即为成功（同一浏览器约 8 小时内不再提示）；
   - 若必须访问 `…/dist/index.html` 才能打开，说明多套了一层目录，把文件移到根目录即可；
   - 若显示下载文件或 403，请检查静态网站托管是否已开通、文件是否上传完整、默认域名是否可用。
6. **绑定自有域名（正式上线必须做）**：静态网站托管 → 自定义域名 / 域名管理 → 添加域名 → 按提示完成域名归属验证、CNAME 解析、HTTPS 证书（可申请免费证书，以控制台为准）；上海等中国内地地域要求域名已完成 **ICP 备案**。绑定并生效后，访问你的自定义域名不会再出现“页面访问提示”，也没有默认域名的风控与有效期限制。
   - 没有已备案域名时，腾讯云默认域名只能临时测试；可以继续用 GitHub Pages 预览地址，或先购买域名并在腾讯云备案（通常需要数天到数周）。

### A3. 命令行一键部署（后续更新推荐）

项目已内置部署脚本 `scripts/deploy-cloudbase.mjs`，封装了 CloudBase CLI 的 `hosting deploy`：

```bat
:: 1. 安装并登录 CloudBase CLI（只需一次；会打开浏览器完成授权）
npm install -g @cloudbase/cli
tcb login

:: 2. 进入项目，构建并部署（把 <环境ID> 换成你的真实环境 ID）
cd /d "D:\我的AI工作台\抖音小站游戏\找色差PRO"
npm run build
npm run deploy:tcb -- -e <环境ID>
```

- 环境 ID 在 **云开发控制台 → 环境 → 环境ID** 查看（形如 `color-hunter-pro-1a2b3c`）。
- 不想全局安装也可以：
  ```bat
  npx --yes @cloudbase/cli login
  npx --yes @cloudbase/cli hosting deploy ./dist -e <环境ID>
  ```
  或直接用项目脚本（检测不到全局 `tcb` 时会自动改用 `npx @cloudbase/cli`）。
- 先检查不上传：
  ```bat
  npm run deploy:tcb -- -e <环境ID> --dry-run
  ```
- 脚本不会读取或打印任何密钥；上传失败时会列出常见原因（未登录 / 环境 ID 错误 / 未开通静态托管 / 账号权限或欠费）。
- CI 场景可将 `TENCENTCLOUD_SECRETID`、`TENCENTCLOUD_SECRETKEY` 配置为 CI 密钥变量，或先执行 `tcb login --apiKeyId <SecretId> --apiKey <SecretKey>`。**不要**把密钥写进仓库或发给他人。

### A4. 更新发布流程

```bat
:: 修改代码后
npm run build
npm run deploy:tcb -- -e <环境ID>
```

然后在浏览器强制刷新（Ctrl+F5）或用无痕窗口确认；若平台有 CDN 缓存，稍等 1–2 分钟或按控制台提示刷新缓存。

---

## 方案 B：COS 对象存储 + CDN 静态网站

适合已经有**已备案域名**、打算长期正式运营的情况。COS 默认域名通常不适合直接当网站地址（可能被强制下载或受限，具体以腾讯云当前规则为准），生产环境请使用「自定义域名 + CDN + HTTPS」。

1. **前提**：拥有一个域名，并在腾讯云完成 ICP 备案（中国内地地域绑定自定义域名必须备案；备案周期通常数天到数周）。海外 / 中国香港地域可免备案，但访问速度与合规要求不同，以腾讯云规则为准。
2. **创建存储桶**：COS 控制台 → 存储桶列表 → 创建存储桶：
   - 地域：选就近地域（如上海 `ap-shanghai`）；
   - 名称：如 `color-hunter-pro`（完整名形如 `color-hunter-pro-1250000000`，含你的 APPID）；
   - 访问权限：**公有读私有写**；
   - 其余保持默认。
3. **上传文件**：进入存储桶 → 文件列表 → 上传文件 / 文件夹，把 `dist` 文件夹**里面的全部内容**上传到根目录（保持 `assets/`、`icons/` 同级结构，根目录直接有 `index.html`）。
4. **开启静态网站托管**：存储桶 → 基础配置 → 静态网站 → 开启；索引文档填 `index.html`，错误文档填 `404.html`（或 `index.html`）；保存。
5. **绑定自定义域名 + CDN**：域名与传输管理 / CDN → 添加域名（如 `game.example.com`）→ 完成域名归属验证 → 按提示到你的 DNS 服务商添加 CNAME 记录 → 配置 HTTPS 证书（腾讯云提供免费证书申请，以控制台为准）。
6. **命令行上传（可选）**：
   ```bat
   npm install -g coscli
   coscli config init
   :: 按提示填写 SecretId / SecretKey / bucket（含 APPID）/ region
   coscli cp ./dist/ cos://<bucket-appid>/ -r
   ```
   或使用 `coscmd`（`pip install coscmd`）上传 `dist/` 内容；具体参数以腾讯云 COS CLI 官方文档为准。
7. **缓存建议**：`index.html` 设置较短缓存或 no-cache，`assets/*` 文件名带 hash 可设置长缓存；更新后重新上传并在 CDN 控制台刷新缓存。
8. **费用**：存储容量、请求次数、外网下行流量 / CDN 流量均按量计费，建议在费用中心设置预算告警。

---

## 方案 C：EdgeOne Pages（备选）

1. 在腾讯云控制台搜索进入 **EdgeOne Pages**。
2. 选择「导入 Git 仓库」，授权并选择 `binkay1217-create/color-hunter-pro`（或你自己的 fork）。
3. 构建配置：框架选 Vite / 自定义；构建命令 `npm run build`；输出目录 `dist`；Node 版本选 22。
4. 部署完成后使用平台提供的默认域名访问；后续每次 push 自动构建发布。自定义域名、计费与可用地域以 EdgeOne 控制台说明为准。

---

## 附：购买域名并绑定到 CloudBase 的完整流程

> 适用场景：已使用 CloudBase 上海地域环境，希望用自有域名获得无提示页、可长期分享的正式网址。

### 第 1 步：购买域名并完成实名认证（约 10 分钟 + 实名审核 1–3 天）

1. 打开腾讯云域名注册控制台：<https://console.cloud.tencent.com/domain>，登录并完成账号实名（个人或企业）。
2. 搜索想要的域名，例如 `colorhunter.cn`、`findcolor.com`、`chpro.top` 等，未注册的即可加入购物车。
3. 后缀建议：
   - 长期正式使用：`.com` 或 `.cn`（`.cn` 必须实名，国内认可度高）；
   - 预算优先：`.top` / `.xyz` / `.site` 等首年常有促销，但**续费价格通常更高**，结算前看清续费价。
4. 创建「域名信息模板」（持有人须与之后备案主体一致：个人用身份证，企业用营业执照），选择购买年限（1 年起），支付。
5. 购买后按提示上传证件完成**域名实名认证**；未实名或实名失败会导致域名被暂停解析（Serverhold），一般 1–3 天审核通过。
6. 价格提示：以结算页为准，不要只看首年促销价；可顺便开启自动续费提醒，避免到期被释放。

### 第 2 步：ICP 备案（免费，约 7–20 个工作日）

中国内地地域（你的环境在**上海**）绑定自定义域名必须完成 ICP 备案，且备案期间域名不能对外提供网站服务。

1. 打开腾讯云备案控制台：<https://console.tencentcloud.com/beian>（文档：<https://cloud.tencent.com/document/product/243>），选择「开始备案」→ 网站备案。
2. 备案主体：个人或企业。游戏 / 互动娱乐类网站对个人备案可能有限制，若被驳回可按管局要求调整网站名称与备注，或使用企业主体备案。
3. 选择已验证实名的域名；接入资源选择你的腾讯云中国内地资源（云开发 CloudBase / 静态网站托管，按备案页面提示选择），按指引填写主体信息、网站信息、上传证件并进行人脸核验。
4. 流程：腾讯云初审（约 1–2 个工作日）→ 工信部短信核验（收到短信后 24 小时内完成）→ 省通信管理局审核（约 5–20 个工作日，各省不同）→ 通过后获得备案号。
5. 备案通过前继续使用现有预览地址（CloudBase 默认域名或 GitHub Pages），不要把未备案域名解析到境内站点。

### 第 3 步：在 CloudBase 绑定自定义域名 + CNAME + HTTPS（约 10 分钟）

1. 云开发控制台 → 环境 `binkay-d2gwdlq5lfe47dfb6` → **静态网站托管** → **自定义域名 / 域名管理** → 添加域名。
2. 建议使用子域名，如 `game.你的域名`（根域名也可以；根域名做 CNAME 时部分 DNS 服务商需要额外处理，子域名最简单）。
3. 按页面提示完成**域名归属验证**（通常在 DNS 添加一条 TXT 记录，或上传验证文件），验证通过后页面会给出 **CNAME 目标值**（形如 `xxx.cdn.dnsv1.com`，以控制台显示为准）。
4. 打开 DNS 解析控制台（腾讯云 DNSPod：<https://console.dnspod.cn/dns>；域名不在腾讯云则在对应服务商处操作），为域名添加记录：
   - 主机记录：`game`（若用根域名则填 `@`）；
   - 记录类型：`CNAME`；
   - 记录值：粘贴 CloudBase 给出的 CNAME 目标；
   - TTL：默认 600 即可。
5. 在自定义域名页面申请 / 上传 **SSL 证书**（腾讯云提供免费证书申请，以控制台为准），并开启 **强制 HTTPS**。
6. 等待约 5–10 分钟配置下发，访问 `https://game.你的域名/`：
   - 直接显示游戏首页且**不再出现「页面访问提示」** → 成功；
   - 若打不开：用 `nslookup game.你的域名` 检查 CNAME 是否生效；确认证书已签发、域名备案已通过、CNAME 值与控制台一致。

### 第 4 步：更新站内地址并重新部署

1. 把 `index.html` 中 `canonical / og:url / og:image / twitter:image`、`public/robots.txt` 的 `Sitemap`、`public/sitemap.xml` 的 `<loc>` 统一替换为 `https://game.你的域名/`；若绑定的是根域名，同时把 `public/404.html` 的跳转前缀改为 `/`。
2. 重新执行 `npm run build` 并部署（CloudBase：`npm run deploy:tcb -- -e binkay-d2gwdlq5lfe47dfb6`；GitHub Pages：`npm run deploy:pages`）。
3. 用手机（Wi-Fi 与蜂窝网络）无痕窗口打开新域名，按”上线验收清单“逐项确认。

> 拿到域名后可以直接告诉我，我可以帮你完成第 4 步的站内地址替换、重新构建和部署。

### 已有域名时：把游戏挂到子域名的最短路径

假设你的域名是 `example.com`，想用 `game.example.com` 访问游戏：

1. **前提检查**：上海地域要求该域名已完成 ICP 备案（备案主体与域名持有人一致）；如果域名备案在阿里云等其他服务商，通常需要先在腾讯云办理「新增接入」备案；未备案域名无法绑定上海环境的自定义域名（可改用境外地域环境或继续用 GitHub Pages）。
2. **CloudBase 添加域名**：云开发控制台 → 环境 `binkay-d2gwdlq5lfe47dfb6` → 静态网站托管 → 自定义域名 → 添加域名，填写 `game.example.com`。
3. **域名归属验证**：按页面提示在 DNS 添加 TXT 记录（或上传验证文件）；验证通过后页面会给出 **CNAME 目标值**（以控制台为准）。
4. **DNS 添加 CNAME**：在域名解析服务商处添加记录 —— 主机记录 `game`，类型 `CNAME`，记录值粘贴上一步的目标，TTL 默认即可。
5. **HTTPS**：在自定义域名页面申请 / 上传 SSL 证书（可用腾讯云免费证书），开启强制 HTTPS，等待约 5–10 分钟生效。
6. **更新站内地址并部署**（项目已内置脚本，一条命令）：
   ```bat
   npm run site:set-url -- https://game.example.com/
   npm run build
   npm run deploy:tcb -- -e binkay-d2gwdlq5lfe47dfb6
   ```
   `site:set-url` 会同步更新 `index.html`（canonical / og:url / og:image / twitter:image）、`public/robots.txt`、`public/sitemap.xml`；`404.html` 会自动识别根域名或子路径，无需手动修改。
7. **验证**：手机 / 电脑打开 `https://game.example.com/`，应直接进入游戏且无「页面访问提示」；分享链接卡片封面应显示 `https://game.example.com/og-cover.png`。

## 重要：更换访问域名后需要同步修改的地方

当前分享元信息里的绝对地址指向 GitHub Pages 预览站（`https://binkay1217-create.github.io/color-hunter-pro/`）。当你在腾讯云获得新域名后，请把它统一替换为 `https://你的域名/`（末尾保留 `/`）：

| 文件 | 需要修改的内容 |
| --- | --- |
| `index.html` | `rel="canonical"`、`og:url`、`og:image`、`twitter:image` |
| `public/robots.txt` | `Sitemap:` 地址 |
| `public/sitemap.xml` | `<loc>` 地址 |
| `public/404.html` | 若绑定的是**根域名**（如 `https://game.example.com/`），把跳转路径从 `/color-hunter-pro/` 改为 `/`；若放在子路径则保持对应前缀 |

修改后重新执行 `npm run build` 并部署。**也可以把最终域名告诉我，我帮你统一改好、重新构建并重新部署。**

> 游戏本身使用 hash 路由（`#/home`、`#/game/classic` 等），除根路径外不需要配置任何 URL 重写规则；所有资源均为相对路径（`base: './'`），放在根域名或子目录都能运行。

---

## 上线验收清单

- [ ] 用 HTTPS 打开新域名，首页正常显示，无白屏、无横向滚动。
- [ ] 依次进入经典 / 限时 / 生存 / 极限 / 每日挑战，各完成至少一关。
- [ ] 手机（同一网络与蜂窝网络各一次）打开并实际点几关，确认触控正常。
- [ ] 刷新页面后成绩、成就、每日记录仍然保留（LocalStorage 正常）。
- [ ] `https://你的域名/manifest.webmanifest`、`icons/icon-192.png`、`og-cover.png` 返回 200。
- [ ] 随意访问一个不存在的路径（如 `/abc`），能回到首页（`404.html` 生效）。
- [ ] 结算页「分享海报」可生成并下载 / 保存。
- [ ] 页面切后台再返回，游戏暂停且计时冻结。
- [ ] 若绑定了自有域名：HTTPS 证书有效、CNAME 生效、`og:image` 能被分享调试工具正确抓取。
- [ ] 腾讯云费用中心已设置预算 / 告警，确认当前套餐与用量符合预期。

---

## 安全提醒

- 不要把 `SecretId / SecretKey` 写进代码、提交到 Git、或发到聊天窗口。
- 优先使用 `tcb login` 的浏览器授权；CI 中用平台密钥变量保存凭证。
- 遵循最小权限原则：只给部署用的子账号授予云开发 / 静态托管（或 COS）所需权限。
- 如密钥曾经泄露，立即在腾讯云访问管理中禁用并轮换。

---

## 本次交付状态（如实说明）

- **已实际部署成功**：2026-12-31 已通过 `npm run deploy:tcb -- -e binkay-d2gwdlq5lfe47dfb6 --verify` 将 15 个文件上传至 CloudBase 环境 `binkay-d2gwdlq5lfe47dfb6`（上海地域，体验版，有效期至 2027-06-30），`tcb hosting detail` 显示 Status: Online，默认首页 `index.html`。
- **线上验证**：默认域名 <https://binkay-d2gwdlq5lfe47dfb6-1590255838.tcloudbaseapp.com/> 首次访问会出现腾讯云“页面访问提示”，点击「确定访问」后游戏首页与完整闯关流程实测正常（进入第 2 关并计分，资源无异常）；该提示是腾讯云默认域名策略，不是站点故障。
- **尚未完成**：绑定自定义域名与 HTTPS（需要你提供一个已完成 ICP 备案的域名，并在控制台完成域名归属验证与 CNAME 解析）。绑定后可彻底去掉提示页；把域名告诉我，我可以协助修改站点内绝对地址并重新部署。
- **当前可长期使用的免费地址**：GitHub Pages 预览站 <https://binkay1217-create.github.io/color-hunter-pro/>（无提示页）。
- 复核命令：
  ```bat
  tcb hosting detail -e binkay-d2gwdlq5lfe47dfb6
  tcb hosting list -e binkay-d2gwdlq5lfe47dfb6
  npm run deploy:tcb -- -e binkay-d2gwdlq5lfe47dfb6 --dry-run
  ```
