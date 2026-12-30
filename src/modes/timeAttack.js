import { MODE_IDS } from '../core/constants.js';
import { decayDelta, progressiveGrid } from './helpers.js';

/** 限时模式：60 秒总时长，无生命，点错扣除 4 秒 */
export const timeAttackMode = {
  id: MODE_IDS.TIME_ATTACK,
  name: '限时模式',
  nameEn: 'TIME ATTACK',
  icon: 'bolt',
  accent: 'cyan',
  tagline: '60 秒，极限手速',
  description: '60 秒内尽可能多地找出不同色块。没有生命值，但每次点错都会扣除 4 秒。',
  shortDesc: '60 秒 · 点错 -4 秒',
  rules: [
    '每局固定 60 秒，没有生命值限制。',
    '每 2 关网格升一档（最高 10×10），色差随关卡逐步收窄。',
    '点错不扣分但会清空连击，并扣除 4 秒时间；时间归零本局结束。',
    '倒计时在页面切到后台时自动暂停，返回后继续。',
  ],
  lives: 0,
  maxLives: 0,
  durationMs: 60000,
  wrongPenaltyMs: 4000,
  scoreMultiplier: 1.1,
  totalLevels: null,
  recordable: true,
  timeForLevel: null,
  gridSizeForLevel: (level) => progressiveGrid(level, { start: 3, step: 2, maxSize: 10 }),
  deltaForLevel: (level) => decayDelta(level, { base: 0.2, decay: 0.965, floor: 0.06 }),
};
