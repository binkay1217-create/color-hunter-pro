import { MODE_IDS } from '../core/constants.js';
import { decayDelta, decayTime, progressiveGrid } from './helpers.js';

/**
 * 极限模式：5×5 起步、密集网格、2 条生命、单关倒计时（7.2s 递减至 2.6s）。
 * 色差下限固定为 0.042 OKLab，不会降到人眼不可辨识的程度。
 */
export const extremeMode = {
  id: MODE_IDS.EXTREME,
  name: '极限模式',
  nameEn: 'EXTREME',
  icon: 'flame',
  accent: 'magenta',
  tagline: '高密度 · 读秒挑战',
  description: '从 5×5 起步，每关都有严格的倒计时，色差更小但始终保持在可辨识范围。',
  shortDesc: '5×5 起步 · 单关读秒',
  rules: [
    '初始 2 条生命，从 5×5 网格起步，每 2 关网格升一档（最高 10×10，空间充足时 12×12）。',
    '每一关都有倒计时：从 7.2 秒逐关递减，最低 2.6 秒。',
    '点错或超时都会扣除 1 条生命；超时后同一关会换题重来。',
    '色差始终不低于安全下限，确保题目可辨识；本模式得分倍率最高。',
  ],
  lives: 2,
  maxLives: 2,
  durationMs: null,
  wrongPenaltyMs: 0,
  scoreMultiplier: 1.6,
  totalLevels: null,
  recordable: true,
  timeForLevel: (level) => decayTime(level, { base: 7.2, step: 0.24, floor: 2.6 }),
  gridSizeForLevel: (level, ctx = {}) =>
    progressiveGrid(level, {
      start: 5,
      step: 2,
      maxSize: 10,
      allow12: true,
      canUse12: Boolean(ctx.canUse12),
      twelveFrom: 21,
    }),
  deltaForLevel: (level) => decayDelta(level, { base: 0.14, decay: 0.955, floor: 0.042 }),
};
