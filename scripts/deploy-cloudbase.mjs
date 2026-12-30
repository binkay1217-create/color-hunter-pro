#!/usr/bin/env node
/**
 * 腾讯云 CloudBase（云开发）静态网站托管 · 一键部署脚本
 *
 * 用法：
 *   npm run deploy:tcb -- -e <环境ID>
 *   npm run deploy:tcb -- -e <环境ID> --dir dist
 *   npm run deploy:tcb -- -e <环境ID> --dry-run
 *
 * 前置条件（任选其一完成授权）：
 *   1) 本机执行：npm install -g @cloudbase/cli && tcb login   （浏览器扫码/登录授权）
 *   2) 或已配置环境变量 TENCENTCLOUD_SECRETID / TENCENTCLOUD_SECRETKEY（CI 场景）
 *
 * 说明：
 *   - 脚本不会读取、打印或保存任何腾讯云密钥；
 *   - 只上传 dist/ 目录内的全部文件到静态托管根目录（index.html 位于根）；
 *   - 本项目使用 hash 路由（#/...），无需额外配置重写规则；
 *   - 真实上传依赖你的腾讯云账号与环境，本脚本交付时仅验证了参数解析与 dry-run。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function printHelp() {
  console.log(`
找色差 PRO · 腾讯云 CloudBase 静态托管部署脚本

用法：
  npm run deploy:tcb -- -e <环境ID> [--dir dist] [--dry-run]

参数：
  -e, --env <id>     CloudBase 环境 ID（必填，在云开发控制台 → 环境 → 环境ID 查看）
  --dir <path>       要上传的目录，默认 dist（相对于项目根目录）
  --dry-run          只检查产物并打印将要执行的命令，不真正上传
  -h, --help         显示本帮助

首次使用（三选一）：
  1. 打开 https://console.cloud.tencent.com/tcb 开通云开发并创建环境；
  2. 安装并登录 CLI：npm install -g @cloudbase/cli && tcb login；
  3. 然后运行：npm run deploy:tcb -- -e <环境ID>

更多说明见 docs/DEPLOY_TENCENT.md
`);
}

function parseArgs(argv) {
  const opts = { env: process.env.TCB_ENV_ID || '', dir: 'dist', dryRun: false, help: false, extra: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '-e' || arg === '--env') opts.env = argv[++i] || '';
    else if (arg === '--dir') opts.dir = argv[++i] || 'dist';
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg.startsWith('--env=')) opts.env = arg.slice(6);
    else if (arg.startsWith('--dir=')) opts.dir = arg.slice(6);
    else opts.extra.push(arg);
  }
  return opts;
}

function walkFiles(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, base, out);
    else out.push(path.relative(base, full));
  }
  return out;
}

function quote(value) {
  return `"${String(value).replace(/"/g, '\\"')}"`;
}

function hasCommand(cmd) {
  const probe = process.platform === 'win32' ? `where ${cmd}` : `command -v ${cmd}`;
  const res = spawnSync(probe, { shell: true, encoding: 'utf8', stdio: 'pipe' });
  return res.status === 0;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return 0;
  }

  const distDir = path.resolve(ROOT, opts.dir);
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    console.error(`✗ 找不到构建产物：${indexPath}`);
    console.error('  请先在项目根目录执行：npm run build');
    return 1;
  }

  if (!opts.env) {
    console.error('✗ 缺少 CloudBase 环境 ID。');
    console.error('  用法：npm run deploy:tcb -- -e <环境ID>');
    console.error('  环境 ID 在云开发控制台 → 环境 → 环境ID 查看（形如 color-hunter-pro-1a2b3c）。');
    console.error('  详细步骤见 docs/DEPLOY_TENCENT.md');
    return 1;
  }

  if (!/^[A-Za-z0-9][A-Za-z0-9-_]*$/.test(opts.env)) {
    console.error(`✗ 环境 ID 格式看起来不正确：${opts.env}`);
    console.error('  环境 ID 只包含字母、数字、连字符，例如 color-hunter-pro-1a2b3c。');
    return 1;
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const files = walkFiles(distDir);
  // CloudBase 静态托管不上传点文件（如 GitHub Pages 专用的 .nojekyll），
  // 直接忽略它们，避免 `--verify` 校验时报 missing。
  const dotFiles = files.filter((f) => path.basename(f).startsWith('.'));
  const uploadFiles = files.filter((f) => !path.basename(f).startsWith('.'));
  const bytes = uploadFiles.reduce((sum, f) => sum + fs.statSync(path.join(distDir, f)).size, 0);
  const hasIndexAtRoot = uploadFiles.includes('index.html');
  const hasAssets = uploadFiles.some((f) => f.replace(/\\/g, '/').startsWith('assets/'));

  console.log('找色差 PRO · 腾讯云 CloudBase 静态托管部署');
  console.log(`  版本      : v${pkg.version}`);
  console.log(`  上传目录  : ${distDir}`);
  console.log(`  目标环境  : ${opts.env}`);
  console.log(`  文件数量  : ${uploadFiles.length} 个，共 ${(bytes / 1024).toFixed(1)} kB${dotFiles.length ? `（忽略点文件：${dotFiles.join(', ')}）` : ''}`);
  if (!hasIndexAtRoot || !hasAssets) {
    console.error('✗ 构建产物结构异常：根目录应包含 index.html 与 assets/，请重新执行 npm run build。');
    return 1;
  }
  console.log('  产物检查  : index.html 位于根目录，assets/ 完整 ✓');

  const useLocalTcb = hasCommand('tcb') || hasCommand('cloudbase');
  const cli = hasCommand('tcb') ? 'tcb' : hasCommand('cloudbase') ? 'cloudbase' : null;
  const ignoreArg = dotFiles.length ? ` --ignore ${quote(dotFiles.join(','))}` : '';
  const extraArgs = `${ignoreArg}${opts.extra.map((a) => ` ${quote(a)}`).join('')}`;
  let command;
  if (cli) {
    command = `${quote(cli)} hosting deploy ${quote(distDir)} -e ${quote(opts.env)}${extraArgs}`;
  } else {
    command = `npx --yes @cloudbase/cli hosting deploy ${quote(distDir)} -e ${quote(opts.env)}${extraArgs}`;
  }

  if (opts.dryRun) {
    console.log('\n[dry-run] 将执行：');
    console.log(`  ${command}`);
    if (!useLocalTcb) console.log('  （未检测到全局 tcb 命令，将使用 npx 临时下载 @cloudbase/cli）');
    console.log('  提示：上传前需已通过 `tcb login` 完成授权，或已配置 TENCENTCLOUD_SECRETID / TENCENTCLOUD_SECRETKEY。');
    console.log('\n[dry-run] 未执行任何上传操作。');
    return 0;
  }

  console.log('\n▶ 开始上传（如提示未登录，请先在本机执行一次 `tcb login` 完成授权）…');
  const result = spawnSync(command, { cwd: ROOT, stdio: 'inherit', shell: true });
  if (result.status !== 0) {
    console.error('\n✗ 上传失败或未完成。常见原因：');
    console.error('  1. 尚未登录：请先执行 `tcb login`（或 `npx --yes @cloudbase/cli login`）完成浏览器授权；');
    console.error('  2. 环境 ID 填错：请在云开发控制台 → 环境 → 环境ID 核对；');
    console.error('  3. 尚未开通静态网站托管：请在云开发控制台 → 静态网站托管 中点击开通；');
    console.error('  4. 账号无权限 / 欠费：请检查腾讯云账号状态与云开发套餐。');
    console.error('  详细步骤见 docs/DEPLOY_TENCENT.md');
    return result.status || 1;
  }

  console.log('\n✓ 部署命令执行完成。');
  console.log('  下一步：打开云开发控制台 → 静态网站托管，查看「默认域名」并用手机访问验证。');
  console.log('  正式运营建议绑定已备案的自定义域名并开启 HTTPS（见 docs/DEPLOY_TENCENT.md）。');
  return 0;
}

process.exit(main());
