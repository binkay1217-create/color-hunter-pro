import { MODE_IDS } from '../core/constants.js';
import { decayDelta, progressiveGrid } from './helpers.js';

/**
 * 生存模式：仅 2 条生命，色差收窄更快；每通过 10 关奖励 1 条生命（上限 3）。
 * 满足设备空间条件且达到 22 关后开放 12×12。
 */
export const survivalMode = {
  id: MODE_IDS.SURVIVAL,
  name: '生存模式',
  nameEn: 'SURVIVAL',
  icon: 'heart',
  accent: 'amber',
  tagline: '两条命，能走多远',
  description: '只有 2 条生命，难度攀升更快。每通过 10 关奖励 1 条生命（最多 3 条）。',
  shortDesc: '2 生命 · 每 10 关回血',
  rules: [
    '初始只有 2 条生命，没有单关倒计时，但色差比经典模式收窄得更快。',
    '每通过 10 关奖励 1 条生命，生命上限为 3 条。',
    '点错扣除 1 条生命并清空连击，生命归零本局结束。',
    '高关卡且屏幕空间充足时，网格会扩展到 12×12。',
  ],
  lives: 2,
  maxLives: 3,
  lifeBonusEvery: 10,
  durationMs: null,
  wrongPenaltyMs: 0,
  scoreMultiplier: 1.2,
  totalLevels: null,
  recordable: true,
  timeForLevel: null,
  gridSizeForLevel: (level, ctx = {}) =>
    progressiveGrid(level, {
      start: 3,
      step: 1,
      maxSize: 10,
      allow12: true,
      canUse12: Boolean(ctx.canUse12),
      twelveFrom: 22,
    }),
  deltaForLevel: (level) => decayDelta(level, { base: 0.22, decay: 0.94, floor: 0.05 }),
};
