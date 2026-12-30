# 腾讯云部署指南 · 找色差 PRO v1.0.0

本游戏是**纯静态站点**（HTML + CSS + JS + 图标，无后端、无数据库、无环境变量），构建产物 `dist/` 可以直接放到任何静态托管上。

腾讯云上有三种常见做法，按你的情况选一种即可：

| 方案 | 适合场景 | 是否需要自己买域名 / 备案 | 费用 | 大致耗时 |
| --- | --- | --- | --- | --- |
| **A. CloudBase 静态网站托管（推荐先试）** | 想尽快上线、手机能直接打开、不想运维服务器 | 平台提供默认访问域名，可先用默认域名；绑定自有域名时按腾讯云要求备案 | 以云开发控制台当前计费说明为准（常有新用户体验套餐 / 免费额度，开通前请确认） | 约 10 分钟 |
| **B. COS 对象存储 + CDN 静态网站** | 正式运营，已有**已备案**域名，希望长期稳定 | 中国内地地域绑定自定义域名需要 ICP 备案 | 存储 + 请求 + 流量/CDN 按量计费 | 30–60 分钟（备案另算） |
| **C. EdgeOne Pages** | 想直接连接 GitHub 仓库自动部署 | 有默认域名；自定义域名按平台要求 | 以 EdgeOne 控制台为准 | 约 10 分钟 |

> 腾讯云控制台菜单名称与计费政策会调整，下文以当前常见路径描述；**开通任何计费资源前，请先在控制台价格页确认，并设置费用告警 / 预算**。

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
   - `.nojekyll` 是 GitHub Pages 专用文件，CloudBase 上可忽略，不上传也不影响。
5. 在 **静态网站托管** 页面找到 **默认域名**（形如 `https://<环境ID>-<数字>.tcloudbaseapp.com` 或 `https://<环境ID>.tcloudbaseapp.com`，以控制台显示为准），在电脑和手机浏览器打开验证：
   - 能看到暗黑风首页 → 成功；
   - 若必须访问 `…/dist/index.html` 才能打开，说明多套了一层目录，把文件移到根目录即可；
   - 若显示下载文件或 403，请检查静态网站托管是否已开通、文件是否上传完整、默认域名是否可用。
6. **绑定自有域名（可选，正式运营建议）**：静态网站托管 → 域名管理 → 添加域名 → 按提示完成域名归属验证、CNAME 解析、HTTPS 证书（可申请免费证书，以控制台为准）；使用中国内地接入时需要域名已完成 ICP 备案。
   - 平台默认域名适合先试玩和分享，可能有流量、限速或展示提示等限制，长期运营请绑定自有域名。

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
2. 选择「导入 Git 仓库」，授权并选择 `Binkay99/color-hunter-pro`（或你自己的 fork）。
3. 构建配置：框架选 Vite / 自定义；构建命令 `npm run build`；输出目录 `dist`；Node 版本选 22。
4. 部署完成后使用平台提供的默认域名访问；后续每次 push 自动构建发布。自定义域名、计费与可用地域以 EdgeOne 控制台说明为准。

---

## 重要：更换访问域名后需要同步修改的地方

当前分享元信息里的绝对地址指向 GitHub Pages 预览站（`https://binkay99.github.io/color-hunter-pro/`）。当你在腾讯云获得新域名后，请把它统一替换为 `https://你的域名/`（末尾保留 `/`）：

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

- 本机环境**没有**安装腾讯云 CLI，也没有你的腾讯云登录态，因此**尚未在你的腾讯云账号上实际执行过部署**。
- 已完成并验证：项目构建产物 `dist/` 完整；`npm run deploy:tcb -- -e <环境ID> --dry-run` 产物检查与参数解析通过（单元测试仍为 131/131）；部署脚本与本文档已提交到仓库。
- 如果你想让我直接执行部署：请在你的电脑上先完成一次 `tcb login`（浏览器授权，凭证保存在本机用户目录），或配置好云开发 API 密钥环境变量，然后把**环境 ID** 告诉我（**不要发送 SecretKey 本身**），我就可以在本机执行 `npm run deploy:tcb -- -e <环境ID>` 并帮你验证线上地址。
