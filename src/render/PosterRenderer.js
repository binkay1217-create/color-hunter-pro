import { roundRectPath } from '../ui/dom.js';
import { formatNumber, formatScore, formatSeconds } from '../utils/format.js';
import { formatDateCN } from '../utils/date.js';

const W = 1080;
const H = 1440;
const FONT_UI = '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const FONT_NUM = '"SF Mono", "Cascadia Mono", "Roboto Mono", Consolas, monospace';

function rrect(ctx, x, y, w, h, r) {
  roundRectPath(ctx, x, y, w, h, r);
}

function formatClock(ms) {
  const total = Math.max(0, Math.round((Number(ms) || 0) / 100) / 10);
  if (total < 60) return `${total.toFixed(1)}s`;
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function drawLogo(ctx, x, y, size) {
  const radius = size * 0.26;
  rrect(ctx, x, y, size, size, radius);
  ctx.fillStyle = '#0b1224';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(120,170,255,0.4)';
  ctx.stroke();

  const pad = size * 0.16;
  const gap = size * 0.045;
  const cell = (size - pad * 2 - gap * 2) / 3;
  const grad = ctx.createLinearGradient(x, y, x + size, y + size);
  grad.addColorStop(0, '#5aa5ff');
  grad.addColorStop(1, '#2fd8ff');
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const cx = x + pad + col * (cell + gap);
      const cy = y + pad + row * (cell + gap);
      rrect(ctx, cx, cy, cell, cell, cell * 0.28);
      if (row === 1 && col === 1) {
        const odd = ctx.createLinearGradient(cx, cy, cx + cell, cy + cell);
        odd.addColorStop(0, '#ffe066');
        odd.addColorStop(1, '#ff9f1c');
        ctx.fillStyle = odd;
      } else {
        ctx.fillStyle = grad;
      }
      ctx.fill();
    }
  }
}

/**
 * 在本地 Canvas 生成 1080×1440 的成绩分享海报（PNG 由 ShareService 导出）。
 * 不请求任何外部图片/字体/接口，离线可用。
 */
export function renderPoster({ session, progress = null, mode, rank, dateKey = null }) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  /* ---------------- 背景 ---------------- */
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#050913');
  bg.addColorStop(0.5, '#0a142c');
  bg.addColorStop(1, '#060a16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  let glow = ctx.createRadialGradient(140, 80, 0, 140, 80, 620);
  glow.addColorStop(0, 'rgba(60, 140, 255, 0.38)');
  glow.addColorStop(1, 'rgba(60, 140, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  glow = ctx.createRadialGradient(1010, 260, 0, 1010, 260, 560);
  glow.addColorStop(0, 'rgba(160, 100, 255, 0.3)');
  glow.addColorStop(1, 'rgba(160, 100, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  glow = ctx.createRadialGradient(540, 1460, 0, 540, 1460, 620);
  glow.addColorStop(0, 'rgba(30, 110, 220, 0.3)');
  glow.addColorStop(1, 'rgba(30, 110, 220, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 细网格
  ctx.save();
  ctx.strokeStyle = 'rgba(120, 160, 255, 0.055)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 72) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 72) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }
  ctx.restore();

  // 右上装饰光带
  ctx.save();
  ctx.globalAlpha = 0.5;
  const beam = ctx.createLinearGradient(W - 380, 0, W, 420);
  beam.addColorStop(0, 'rgba(47, 216, 255, 0.0)');
  beam.addColorStop(0.5, 'rgba(47, 216, 255, 0.16)');
  beam.addColorStop(1, 'rgba(47, 216, 255, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(W - 300, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 300);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  /* ---------------- 顶部品牌 ---------------- */
  drawLogo(ctx, 72, 62, 84);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4f7ff';
  ctx.font = `900 30px ${FONT_UI}`;
  ctx.fillText('找色差 PRO', 180, 102);
  ctx.fillStyle = '#5fc9ff';
  ctx.font = `700 19px ${FONT_NUM}`;
  ctx.fillText('C O L O R   H U N T E R   P R O', 180, 136);

  // 模式标签（右上）
  const modeLabel = mode.name;
  ctx.font = `800 24px ${FONT_UI}`;
  const chipW = ctx.measureText(modeLabel).width + 44;
  const chipX = W - 72 - chipW;
  rrect(ctx, chipX, 78, chipW, 48, 16);
  ctx.fillStyle = 'rgba(61, 139, 255, 0.16)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(61, 139, 255, 0.5)';
  ctx.stroke();
  ctx.fillStyle = '#9fd6ff';
  ctx.textAlign = 'center';
  ctx.fillText(modeLabel, chipX + chipW / 2, 111);

  /* ---------------- 标题 ---------------- */
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5fc9ff';
  ctx.font = `700 24px ${FONT_NUM}`;
  ctx.fillText(mode.nameEn, W / 2, 258);

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 68px ${FONT_UI}`;
  const headline =
    session.reason === 'cleared' ? '全部通关' : session.modeId === 'daily' ? '每日挑战战报' : '本局战报';
  ctx.fillText(headline, W / 2, 338);

  let subline;
  if (session.modeId === 'daily' && dateKey) {
    subline = `${formatDateCN(dateKey)} · 每日固定题目`;
  } else if (session.reason === 'cleared') {
    subline = '完成全部关卡，观察力拉满';
  } else if (session.reason === 'time') {
    subline = '倒计时结束 · 每一秒都算数';
  } else {
    subline = '生命耗尽 · 下一局再战';
  }
  ctx.fillStyle = '#8b9abc';
  ctx.font = `500 24px ${FONT_UI}`;
  ctx.fillText(subline, W / 2, 384);

  /* ---------------- 得分卡 ---------------- */
  const cardX = 72;
  const cardY = 424;
  const cardW = W - 144;
  const cardH = 300;
  rrect(ctx, cardX, cardY, cardW, cardH, 44);
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardGrad.addColorStop(0, 'rgba(30, 48, 92, 0.92)');
  cardGrad.addColorStop(1, 'rgba(10, 17, 36, 0.92)');
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(61, 139, 255, 0.5)';
  ctx.stroke();

  // 顶部高光
  const topLine = ctx.createLinearGradient(cardX + 160, 0, cardX + cardW - 160, 0);
  topLine.addColorStop(0, 'rgba(47, 216, 255, 0)');
  topLine.addColorStop(0.5, 'rgba(47, 216, 255, 0.9)');
  topLine.addColorStop(1, 'rgba(47, 216, 255, 0)');
  ctx.fillStyle = topLine;
  ctx.fillRect(cardX + 160, cardY + 1, cardW - 320, 3);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#8b9abc';
  ctx.font = `700 24px ${FONT_UI}`;
  ctx.fillText('本 局 得 分', W / 2, cardY + 58);

  ctx.save();
  ctx.shadowColor = 'rgba(47, 150, 255, 0.55)';
  ctx.shadowBlur = 44;
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 136px ${FONT_NUM}`;
  ctx.fillText(formatScore(session.score), W / 2, cardY + 188);
  ctx.restore();

  // 新纪录徽章
  const nr = progress?.newRecords || {};
  const badges = [];
  if (session.modeId === 'daily') {
    if (nr.daily || nr.score) badges.push('今日最佳刷新');
  } else {
    if (nr.score) badges.push('最高分刷新');
    if (nr.level) badges.push('最高关卡刷新');
    if (nr.combo) badges.push('最佳连击刷新');
  }
  if (progress?.rankUp) badges.push('段位晋升');
  if (badges.length) {
    ctx.font = `800 22px ${FONT_UI}`;
    const widths = badges.map((b) => ctx.measureText(b).width + 36);
    const gap = 14;
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * (badges.length - 1);
    let bx = (W - totalW) / 2;
    const by = cardY + 218;
    badges.forEach((b, i) => {
      rrect(ctx, bx, by, widths[i], 44, 14);
      ctx.fillStyle = 'rgba(255, 209, 102, 0.16)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
      ctx.stroke();
      ctx.fillStyle = '#ffe08a';
      ctx.textAlign = 'center';
      ctx.fillText(b, bx + widths[i] / 2, by + 31);
      bx += widths[i] + gap;
    });
  }

  /* ---------------- 数据格子 ---------------- */
  const totalLevels = mode.totalLevels;
  const stats = [
    ['最高关卡', totalLevels ? `${session.levelsCleared}/${totalLevels}` : String(session.levelsCleared)],
    ['正确点击', formatNumber(session.correct)],
    ['错误点击', formatNumber(session.wrong)],
    ['最佳连击', formatNumber(session.bestCombo)],
    ['平均反应', formatSeconds(session.avgReactionMs)],
    ['本局用时', formatClock(session.elapsedMs)],
  ];
  const gridX = 72;
  const gridY = 766;
  const tileW = 296;
  const tileH = 142;
  const tileGap = 24;
  stats.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = gridX + col * (tileW + tileGap);
    const y = gridY + row * (tileH + tileGap);
    rrect(ctx, x, y, tileW, tileH, 30);
    ctx.fillStyle = 'rgba(20, 32, 60, 0.78)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(126, 160, 255, 0.2)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 44px ${FONT_NUM}`;
    ctx.fillText(String(value), x + tileW / 2, y + 72);
    ctx.fillStyle = '#8b9abc';
    ctx.font = `600 23px ${FONT_UI}`;
    ctx.fillText(label, x + tileW / 2, y + 112);
  });

  /* ---------------- 段位卡 ---------------- */
  const rankY = 1104;
  const rankH = 164;
  rrect(ctx, cardX, rankY, cardW, rankH, 38);
  const rankGrad = ctx.createLinearGradient(cardX, rankY, cardX + cardW, rankY + rankH);
  if (progress?.rankUp) {
    rankGrad.addColorStop(0, 'rgba(84, 54, 158, 0.86)');
    rankGrad.addColorStop(1, 'rgba(18, 22, 52, 0.9)');
  } else {
    rankGrad.addColorStop(0, 'rgba(24, 36, 68, 0.86)');
    rankGrad.addColorStop(1, 'rgba(10, 17, 36, 0.86)');
  }
  ctx.fillStyle = rankGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = progress?.rankUp ? 'rgba(180, 140, 255, 0.6)' : 'rgba(126, 160, 255, 0.22)';
  ctx.stroke();

  // 段位徽章
  const emX = cardX + 36;
  const emY = rankY + 36;
  rrect(ctx, emX, emY, 64, 64, 20);
  const emGrad = ctx.createLinearGradient(emX, emY, emX + 64, emY + 64);
  emGrad.addColorStop(0, '#8f7bff');
  emGrad.addColorStop(1, '#3d9bff');
  ctx.fillStyle = emGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 皇冠简笔
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(emX + 16, emY + 42);
  ctx.lineTo(emX + 13, emY + 24);
  ctx.lineTo(emX + 23, emY + 32);
  ctx.lineTo(emX + 32, emY + 19);
  ctx.lineTo(emX + 41, emY + 32);
  ctx.lineTo(emX + 51, emY + 24);
  ctx.lineTo(emX + 48, emY + 42);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#8b9abc';
  ctx.font = `600 20px ${FONT_UI}`;
  ctx.fillText(progress?.rankUp ? '段位晋升' : '当前段位', emX + 86, rankY + 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 38px ${FONT_UI}`;
  ctx.fillText(rank?.name || '色彩新手', emX + 86, rankY + 98);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#6fb1ff';
  ctx.font = `800 34px ${FONT_NUM}`;
  ctx.fillText(`${formatNumber(rank?.points ?? 0)} 分`, cardX + cardW - 36, rankY + 84);

  // 进度条
  const barX = cardX + 36;
  const barY = rankY + 122;
  const barW = cardW - 72;
  rrect(ctx, barX, barY, barW, 12, 6);
  ctx.fillStyle = 'rgba(120, 160, 255, 0.14)';
  ctx.fill();
  const p = Math.max(0.03, Math.min(1, rank?.progress ?? 0));
  rrect(ctx, barX, barY, barW * p, 12, 6);
  const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  barGrad.addColorStop(0, '#56a2ff');
  barGrad.addColorStop(1, '#2fd8ff');
  ctx.fillStyle = barGrad;
  ctx.fill();

  /* ---------------- 页脚 ---------------- */
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9d4ec';
  ctx.font = `700 28px ${FONT_UI}`;
  ctx.fillText('来找色差 PRO，挑战你的观察力', W / 2, 1336);
  ctx.fillStyle = '#5d6b8c';
  ctx.font = `500 21px ${FONT_UI}`;
  ctx.fillText('每日同题竞技 · 成绩仅保存在本机 · 不上传任何数据', W / 2, 1378);

  return canvas;
}
