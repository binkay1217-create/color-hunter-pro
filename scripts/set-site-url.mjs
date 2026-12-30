#!/usr/bin/env node
/**
 * 一键切换站点对外地址（canonical / OG 分享信息 / robots / sitemap）。
 *
 * 用法：
 *   npm run site:set-url -- https://game.example.com/
 *   npm run site:set-url -- https://game.example.com/ --dry-run
 *
 * 说明：
 *   - 只接受站点根路径（以 / 结尾），例如 https://game.example.com/；
 *     本站使用 hash 路由（#/home、#/game/classic），不需要也不支持子路径部署；
 *   - 修改 index.html、public/robots.txt、public/sitemap.xml 三处；
 *     404.html 已改为自动识别部署根路径，无需随域名修改；
 *   - 修改后请执行 npm run build，再按需要部署（CloudBase：npm run deploy:tcb -- -e <环境ID>）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const FILES = {
  index: path.join(ROOT, 'index.html'),
  robots: path.join(ROOT, 'public', 'robots.txt'),
  sitemap: path.join(ROOT, 'public', 'sitemap.xml'),
};

function parseArgs(argv) {
  const dryRun = argv.includes('--dry-run');
  const raw = argv.find((a) => !a.startsWith('--'));
  return { raw, dryRun };
}

function normalizeSiteUrl(raw) {
  if (!raw) return { error: '缺少站点地址。示例：npm run site:set-url -- https://game.example.com/' };
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { error: `地址格式不正确：${raw}` };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { error: '只支持 http/https 地址' };
  if (url.pathname !== '/' || url.search || url.hash) {
    return { error: '请填写站点根地址并以 / 结尾，例如 https://game.example.com/（不要带子路径、参数或 #）' };
  }
  const host = url.hostname;
  if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)) {
    return { error: `域名看起来不合法：${host}` };
  }
  if (/^(localhost|127\.|0\.0\.0\.0)/i.test(host)) return { error: '请填写公网域名，不要填 localhost' };
  return { siteUrl: `${url.protocol}//${url.host}/` };
}

function replaceOrFail(content, regex, replacement, label) {
  if (!regex.test(content)) throw new Error(`未找到需要替换的内容：${label}`);
  regex.lastIndex = 0;
  return content.replace(regex, replacement);
}

function main() {
  const { raw, dryRun } = parseArgs(process.argv.slice(2));
  const parsed = normalizeSiteUrl(raw);
  if (parsed.error) {
    console.error(`✗ ${parsed.error}`);
    return 1;
  }
  const siteUrl = parsed.siteUrl;
  const ogImage = `${siteUrl}og-cover.png`;

  let index = fs.readFileSync(FILES.index, 'utf8');
  let robots = fs.readFileSync(FILES.robots, 'utf8');
  let sitemap = fs.readFileSync(FILES.sitemap, 'utf8');

  const before = {
    canonical: (index.match(/rel="canonical" href="([^"]+)"/) || [])[1],
    robots: (robots.match(/Sitemap:\s*(\S+)/) || [])[1],
    sitemap: (sitemap.match(/<loc>([^<]+)<\/loc>/) || [])[1],
  };

  try {
    index = replaceOrFail(index, /(rel="canonical" href=")[^"]+(")/, `$1${siteUrl}$2`, 'index.html canonical');
    index = replaceOrFail(index, /(property="og:url" content=")[^"]+(")/, `$1${siteUrl}$2`, 'index.html og:url');
    index = replaceOrFail(index, /(property="og:image" content=")[^"]+(")/, `$1${ogImage}$2`, 'index.html og:image');
    index = replaceOrFail(index, /(name="twitter:image" content=")[^"]+(")/, `$1${ogImage}$2`, 'index.html twitter:image');
    robots = replaceOrFail(robots, /(Sitemap:\s*)\S+/, `$1${siteUrl}sitemap.xml`, 'robots.txt Sitemap');
    sitemap = replaceOrFail(sitemap, /<loc>[^<]+<\/loc>/, `<loc>${siteUrl}</loc>`, 'sitemap.xml loc');
  } catch (err) {
    console.error(`✗ ${err.message}`);
    return 1;
  }

  console.log('找色差 PRO · 切换站点地址');
  console.log(`  旧地址 : ${before.canonical || '(未识别)'}`);
  console.log(`  新地址 : ${siteUrl}`);
  console.log(`  分享图 : ${ogImage}`);
  console.log(`  涉及文件：index.html、public/robots.txt、public/sitemap.xml（404.html 自动适配，无需修改）`);

  if (dryRun) {
    console.log('\n[dry-run] 未写入任何文件。');
    return 0;
  }

  fs.writeFileSync(FILES.index, index);
  fs.writeFileSync(FILES.robots, robots);
  fs.writeFileSync(FILES.sitemap, sitemap);
  console.log('\n✓ 已更新。接下来执行：');
  console.log('  npm run build');
  console.log('  npm run deploy:tcb -- -e <CloudBase 环境ID>      # 部署到腾讯云');
  console.log('  npm run deploy:pages                              # 可选：同步 GitHub Pages（需 Pages Source 为 gh-pages）');
  console.log('  提示：若新域名尚未在 DNS 生效，可先部署，待解析生效后自动可访问。');
  return 0;
}

process.exit(main());
