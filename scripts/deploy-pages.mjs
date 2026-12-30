#!/usr/bin/env node
/**
 * GitHub Pages 发布脚本：把 dist/ 的全部内容推送到 gh-pages 分支。
 *
 * 用法：
 *   npm run build
 *   npm run deploy:pages            # 构建后发布到 gh-pages 分支
 *   npm run deploy:pages -- --dry-run
 *
 * 说明：
 *   - 不依赖 GitHub Actions，直接复用本机 git 凭据（gh auth login / credential helper）；
 *   - 在系统临时目录中初始化一个孤立仓库提交 dist/ 内容，再强制推送到 origin 的 gh-pages 分支；
 *   - GitHub Pages 的 Source 需设置为「gh-pages 分支 / (root)」；
 *   - 不会修改当前仓库的工作区、分支或提交历史。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const BRANCH = 'gh-pages';

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} 失败（exit ${res.status}）\n${res.stderr || res.stdout || ''}`);
  }
  return (res.stdout || '').trim();
}

function gitConfig(key, fallback) {
  const res = spawnSync('git', ['config', '--get', key], { cwd: ROOT, encoding: 'utf8' });
  const value = (res.stdout || '').trim();
  return value || fallback;
}

function parseRepo(remoteUrl) {
  const m = String(remoteUrl).match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/);
  if (!m) throw new Error(`无法从 origin 解析 GitHub 仓库地址：${remoteUrl}`);
  return { owner: m[1], repo: m[2] };
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const indexPath = path.join(DIST, 'index.html');
  if (!fs.existsSync(indexPath)) {
    console.error('✗ 找不到 dist/index.html，请先执行 npm run build');
    return 1;
  }

  const remoteUrl = run('git', ['remote', 'get-url', 'origin'], { cwd: ROOT });
  const { owner, repo } = parseRepo(remoteUrl);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const siteUrl = `https://${owner.toLowerCase()}.github.io/${repo}/`;
  const files = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else files.push(path.relative(DIST, full).replace(/\\/g, '/'));
    }
  })(DIST);
  const bytes = files.reduce((sum, f) => sum + fs.statSync(path.join(DIST, f)).size, 0);

  console.log('找色差 PRO · GitHub Pages 发布（gh-pages 分支）');
  console.log(`  版本      : v${pkg.version}`);
  console.log(`  仓库      : ${owner}/${repo}`);
  console.log(`  站点地址  : ${siteUrl}`);
  console.log(`  文件数量  : ${files.length} 个，共 ${(bytes / 1024).toFixed(1)} kB`);
  if (!files.includes('index.html') || !files.some((f) => f.startsWith('assets/'))) {
    console.error('✗ dist 结构异常：根目录应包含 index.html 与 assets/');
    return 1;
  }

  if (dryRun) {
    console.log('\n[dry-run] 将把 dist/ 内容提交到临时仓库并执行：');
    console.log(`  git push --force ${remoteUrl} ${BRANCH}`);
    console.log('\n[dry-run] 未执行任何推送。');
    return 0;
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chp-gh-pages-'));
  let pushed = false;
  try {
    fs.cpSync(DIST, tmp, { recursive: true });
    // GitHub Pages 经典构建需要 .nojekyll，避免忽略以下划线开头的文件
    fs.writeFileSync(path.join(tmp, '.nojekyll'), '');
    const name = gitConfig('user.name', owner);
    const email = gitConfig('user.email', `${owner}@users.noreply.github.com`);
    run('git', ['init', '-q', '-b', BRANCH], { cwd: tmp });
    run('git', ['config', 'user.name', name], { cwd: tmp });
    run('git', ['config', 'user.email', email], { cwd: tmp });
    run('git', ['add', '-A'], { cwd: tmp });
    run('git', ['commit', '-q', '-m', `deploy: v${pkg.version} (${new Date().toISOString()})`], { cwd: tmp });
    const log = spawnSync('git', ['push', '--force', remoteUrl, `HEAD:${BRANCH}`], { cwd: tmp, encoding: 'utf8' });
    if (log.status !== 0) {
      throw new Error(`git push 失败（exit ${log.status}）\n${log.stderr || log.stdout || ''}`);
    }
    pushed = true;
  } catch (err) {
    console.error(`✗ 发布失败：${err.message}`);
    console.error('  常见原因：本机没有该仓库的推送权限（请确认 gh auth status 为仓库所有者账号）。');
    return 1;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  if (pushed) {
    console.log(`\n✓ 已推送到 ${BRANCH} 分支。`);
    console.log(`  GitHub Pages 通常会在 30–90 秒内自动更新：${siteUrl}`);
    console.log('  如长时间未更新，请检查仓库 Settings → Pages → Source 是否为 gh-pages / (root)。');
  }
  return 0;
}

process.exit(main());
