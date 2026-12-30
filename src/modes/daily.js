import { MODE_IDS } from '../core/constants.js';
import { decayDelta } from './helpers.js';

/** 每日挑战固定 12 关的网格序列（顺序固定，玩家之间可比较） */
export const DAILY_GRID_SEQUENCE = [3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 9, 10];
export const DAILY_TOTAL_LEVELS = DAILY_GRID_SEQUENCE.length;
export const DAILY_BASE_DELTA = 0.2;
export const DAILY_DECAY = 0.94;
export const DAILY_FLOOR_DELTA = 0.06;

/**
 * 每日挑战：以本地日期 YYYY-MM-DD 为种子，当天所有玩家面对相同的 12 道题。
 * 3 条生命，答错扣生命，闯过全部 12 关即“通关”。
 */
export const dailyMode = {
  id: MODE_IDS.DAILY,
  name: '每日挑战',
  nameEn: 'DAILY CHALLENGE',
  icon: 'calendar',
  accent: 'violet',
  tagline: '每天一题，同题竞技',
  description: '每天 00:00 更新一组 12 关固定题目，同一天所有玩家面对完全相同的颜色与位置。',
  shortDesc: '每日 12 关 · 全球同题',
  rules: [
    '每天根据本地日期生成 12 关固定题目：颜色、网格尺寸和异色位置在当天对所有玩家完全一致。',
    '初始 3 条生命，点错扣除 1 条生命，没有单关倒计时。',
    '通过全部 12 关即为“今日通关”，生命归零则挑战失败；可以重复挑战刷新今日最佳。',
    '每日最佳成绩保存在本机，可在每日挑战页查看历史记录。',
  ],
  lives: 3,
  maxLives: 3,
  durationMs: null,
  wrongPenaltyMs: 0,
  scoreMultiplier: 1.0,
  totalLevels: DAILY_TOTAL_LEVELS,
  recordable: false,
  timeForLevel: null,
  gridSizeForLevel: (level) => DAILY_GRID_SEQUENCE[Math.min(level, DAILY_TOTAL_LEVELS) - 1] ?? 10,
  deltaForLevel: (level) => decayDelta(level, { base: DAILY_BASE_DELTA, decay: DAILY_DECAY, floor: DAILY_FLOOR_DELTA }),
};
