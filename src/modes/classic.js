import { MODE_IDS } from '../core/constants.js';
import { decayDelta, progressiveGrid } from './helpers.js';

/** 经典模式：3 条生命，逐关扩大网格，色差平缓收窄，无单关倒计时 */
export const classicMode = {
  id: MODE_IDS.CLASSIC,
  name: '经典模式',
  nameEn: 'CLASSIC',
  icon: 'diamond',
  accent: 'blue',
  tagline: '稳扎稳打，步步进阶',
  description: '3 条生命，从 3×3 起步。每过一关网格扩大一档，色差逐步收窄。',
  shortDesc: '3 生命 · 从 3×3 起步',
  rules: [
    '初始 3 条生命，从 3×3 网格开始，每通过一关网格升一档（最高 10×10）。',
    '点中唯一不同色的方块得 1 分并进入下一关，连击越高得分倍数越高。',
    '点错扣除 1 条生命并清空连击，生命归零本局结束。',
  ],
  lives: 3,
  maxLives: 3,
  durationMs: null,
  wrongPenaltyMs: 0,
  scoreMultiplier: 1.0,
  totalLevels: null,
  recordable: true,
  timeForLevel: null,
  gridSizeForLevel: (level) => progressiveGrid(level, { start: 3, step: 1, maxSize: 10 }),
  deltaForLevel: (level) => decayDelta(level, { base: 0.22, decay: 0.96, floor: 0.055 }),
};
