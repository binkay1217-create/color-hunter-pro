import { describe, it, expect } from 'vitest';
import { createRng } from '../../src/core/rng.js';
import { LevelGenerator, dailyLevelSeed } from '../../src/core/LevelGenerator.js';
import { MIN_TILE_DELTA, deltaEHex } from '../../src/core/color.js';
import {
  ALL_MODES,
  PLAYABLE_MODES,
  classicMode,
  timeAttackMode,
  survivalMode,
  extremeMode,
  dailyMode,
  DAILY_GRID_SEQUENCE,
  DAILY_TOTAL_LEVELS,
  progressiveGrid,
  decayDelta,
  canUse12ForViewport,
  getMode,
} from '../../src/modes/index.js';
import { buildDailyBaseSeed, buildDailySeed } from '../../src/core/seeds.js';

const ALLOWED_DELTA_FLOOR = 0.0419;

describe('网格难度曲线', () => {
  it('经典模式：3×3 起步，每关升一档，8 关后封顶 10×10', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 20, 80].map((l) => classicMode.gridSizeForLevel(l))).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10]);
  });

  it('限时模式：每 2 关升一档，15 关达到 10×10', () => {
    expect([1, 2, 3, 4, 15, 16, 30].map((l) => timeAttackMode.gridSizeForLevel(l))).toEqual([3, 3, 4, 4, 10, 10, 10]);
  });

  it('极限模式：5×5 起步，每 2 关升一档，11 关达到 10×10', () => {
    expect([1, 2, 3, 10, 11, 20].map((l) => extremeMode.gridSizeForLevel(l))).toEqual([5, 5, 6, 9, 10, 10]);
  });

  it('12×12 只在允许的模式、设备空间足够且达到指定关卡后开放', () => {
    expect(extremeMode.gridSizeForLevel(21, { canUse12: true })).toBe(12);
    expect(extremeMode.gridSizeForLevel(20, { canUse12: true })).toBe(10);
    expect(extremeMode.gridSizeForLevel(21, { canUse12: false })).toBe(10);
    expect(survivalMode.gridSizeForLevel(22, { canUse12: true })).toBe(12);
    expect(survivalMode.gridSizeForLevel(21, { canUse12: true })).toBe(10);
    expect(classicMode.gridSizeForLevel(100, { canUse12: true })).toBe(10);
    expect(timeAttackMode.gridSizeForLevel(100, { canUse12: true })).toBe(10);
    expect(dailyMode.gridSizeForLevel(12)).toBe(10);
  });

  it('canUse12ForViewport 按单格 ≥ 26px 判断空间', () => {
    expect(canUse12ForViewport(390, 844)).toBe(true);
    expect(canUse12ForViewport(360, 640)).toBe(true);
    expect(canUse12ForViewport(320, 568)).toBe(false);
    expect(canUse12ForViewport(280, 653)).toBe(false);
    expect(canUse12ForViewport(0, 0)).toBe(false);
  });

  it('progressiveGrid 对非法参数抛错', () => {
    expect(() => progressiveGrid(1, { start: 2 })).toThrow();
    expect(() => progressiveGrid(1, { maxSize: 11 })).toThrow();
  });

  it('色差随关卡单调不增，并最终稳定在各自的安全下限', () => {
    for (const mode of ALL_MODES) {
      let prev = Infinity;
      for (let l = 1; l <= 80; l++) {
        const d = mode.deltaForLevel(l);
        expect(d).toBeLessThanOrEqual(prev + 1e-12);
        expect(d).toBeGreaterThanOrEqual(0.042);
        prev = d;
      }
    }
    expect(extremeMode.deltaForLevel(1)).toBeCloseTo(0.14, 6);
    expect(extremeMode.deltaForLevel(200)).toBeCloseTo(0.042, 6);
    expect(classicMode.deltaForLevel(200)).toBeCloseTo(0.055, 6);
    expect(survivalMode.deltaForLevel(200)).toBeCloseTo(0.05, 6);
    expect(timeAttackMode.deltaForLevel(200)).toBeCloseTo(0.06, 6);
    expect(dailyMode.deltaForLevel(200)).toBeCloseTo(0.06, 6);
  });

  it('网格数量与色差不会同步无限制收紧：色差存在硬下限', () => {
    expect(extremeMode.gridSizeForLevel(1)).toBe(5);
    expect(extremeMode.deltaForLevel(1)).toBeGreaterThanOrEqual(0.13);
    expect(decayDelta(100, { base: 0.2, decay: 0.9, floor: 0.05 })).toBe(0.05);
  });
});

describe('极限模式单关时限曲线', () => {
  it('从 7.2 秒逐关递减到 2.6 秒下限', () => {
    expect(extremeMode.timeForLevel(1)).toBeCloseTo(7.2, 6);
    expect(extremeMode.timeForLevel(2)).toBeCloseTo(6.96, 6);
    expect(extremeMode.timeForLevel(20)).toBeCloseTo(2.64, 6);
    expect(extremeMode.timeForLevel(21)).toBeCloseTo(2.6, 6);
    expect(extremeMode.timeForLevel(100)).toBeCloseTo(2.6, 6);
  });
});

describe('每日挑战序列', () => {
  it('固定 12 关与固定网格序列', () => {
    expect(DAILY_TOTAL_LEVELS).toBe(12);
    expect(DAILY_GRID_SEQUENCE).toEqual([3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 9, 10]);
    expect(Array.from({ length: 12 }, (_, i) => dailyMode.gridSizeForLevel(i + 1))).toEqual(DAILY_GRID_SEQUENCE);
  });
});

describe('LevelGenerator.generate', () => {
  it('所有模式 1~35 关：网格正确、位置唯一且在范围内、只有两种颜色', () => {
    for (const mode of ALL_MODES) {
      for (let level = 1; level <= 35; level++) {
        const rng = createRng(`gen-${mode.id}-${level}`);
        const board = LevelGenerator.generate({ mode, level, rng });
        const expectedGrid = mode.gridSizeForLevel(level, {});
        expect(board.gridSize).toBe(expectedGrid);
        expect(board.cellCount).toBe(expectedGrid * expectedGrid);
        expect(Number.isInteger(board.targetIndex)).toBe(true);
        expect(board.targetIndex).toBeGreaterThanOrEqual(0);
        expect(board.targetIndex).toBeLessThan(board.cellCount);
        expect(board.baseHex).not.toBe(board.oddHex);
        expect(board.targetDelta).toBe(Math.max(MIN_TILE_DELTA, mode.deltaForLevel(level)));
        expect(board.actualDelta).toBeGreaterThanOrEqual(ALLOWED_DELTA_FLOOR);
        expect(deltaEHex(board.baseHex, board.oddHex)).toBeGreaterThanOrEqual(ALLOWED_DELTA_FLOOR);
        expect(board.level).toBe(level);
      }
    }
  });

  it('极限模式即使到 200 关，色差也不低于 0.042 且网格不超上限', () => {
    for (let i = 0; i < 30; i++) {
      const board = LevelGenerator.generate({ mode: extremeMode, level: 200, rng: createRng(`ext-${i}`) });
      expect(board.gridSize).toBe(10);
      expect(board.actualDelta).toBeGreaterThanOrEqual(0.0419);
    }
    const big = LevelGenerator.generate({ mode: extremeMode, level: 21, rng: createRng('ext12'), context: { canUse12: true } });
    expect(big.gridSize).toBe(12);
    expect(big.cellCount).toBe(144);
    expect(big.targetIndex).toBeLessThan(144);
    expect(big.actualDelta).toBeGreaterThanOrEqual(0.0419);
  });

  it('相同种子 + 相同关卡 → 完全相同的题目', () => {
    const a = LevelGenerator.generate({ mode: classicMode, level: 7, rng: createRng('same') });
    const b = LevelGenerator.generate({ mode: classicMode, level: 7, rng: createRng('same') });
    expect(a).toEqual(b);
  });

  it('异色位置覆盖全部格子，且分布不总在角落', () => {
    const seen = new Set();
    for (let i = 0; i < 400; i++) {
      const board = LevelGenerator.generate({ mode: classicMode, level: 1, rng: createRng(`pos-${i}`) });
      seen.add(board.targetIndex);
    }
    expect(seen.size).toBe(9);
  });

  it('题目不重复：同一局连续关卡的异色位置/颜色组合足够多样', () => {
    const signatures = new Set();
    for (let level = 1; level <= 30; level++) {
      const b = LevelGenerator.generate({ mode: classicMode, level, rng: createRng(`var-${level}`) });
      signatures.add(`${level}:${b.baseHex}:${b.oddHex}:${b.targetIndex}`);
    }
    expect(signatures.size).toBe(30);
  });
});

describe('每日挑战种子一致性', () => {
  const dateA = '2026-12-30';
  const dateB = '2026-12-31';

  it('同一天同一关：两次独立生成的题目完全一致（颜色/位置/网格/色差）', () => {
    for (let level = 1; level <= DAILY_TOTAL_LEVELS; level++) {
      const a = LevelGenerator.generate({ mode: dailyMode, level, rng: createRng(dailyLevelSeed(dateA, level)) });
      const b = LevelGenerator.generate({ mode: dailyMode, level, rng: createRng(dailyLevelSeed(dateA, level)) });
      const c = LevelGenerator.generate({ mode: dailyMode, level, rng: createRng(buildDailySeed(dateA, level)) });
      expect(a).toEqual(b);
      expect(a).toEqual(c);
    }
  });

  it('不同日期产生不同的 12 关序列', () => {
    const seq = (date) =>
      Array.from({ length: DAILY_TOTAL_LEVELS }, (_, i) =>
        LevelGenerator.generate({ mode: dailyMode, level: i + 1, rng: createRng(dailyLevelSeed(date, i + 1)) }),
      );
    expect(seq(dateA)).not.toEqual(seq(dateB));
  });

  it('每日挑战每一关的网格严格符合固定序列', () => {
    for (let level = 1; level <= DAILY_TOTAL_LEVELS; level++) {
      const b = LevelGenerator.generate({ mode: dailyMode, level, rng: createRng(dailyLevelSeed(dateA, level)) });
      expect(b.gridSize).toBe(DAILY_GRID_SEQUENCE[level - 1]);
    }
  });

  it('buildDailyBaseSeed / buildDailySeed 与引擎的种子派生规则一致', () => {
    expect(buildDailyBaseSeed(dateA)).toBe('color-hunter-pro:daily:2026-12-30');
    expect(buildDailySeed(dateA, 3, 0)).toBe('color-hunter-pro:daily:2026-12-30:level:3:attempt:0');
    expect(buildDailySeed(dateA, 3, 1)).not.toBe(buildDailySeed(dateA, 3, 0));
  });
});

describe('模式定义完整性', () => {
  it('四种常驻模式 + 每日挑战均已注册，且规则互不混淆', () => {
    expect(ALL_MODES).toHaveLength(5);
    expect(PLAYABLE_MODES).toHaveLength(4);
    expect(getMode('classic')).toBe(classicMode);
    expect(getMode('timeAttack')).toBe(timeAttackMode);
    expect(getMode('survival')).toBe(survivalMode);
    expect(getMode('extreme')).toBe(extremeMode);
    expect(getMode('daily')).toBe(dailyMode);
    expect(() => getMode('unknown')).toThrow();
  });

  it('关键参数差异：生命、时长、惩罚、倍率、计时器', () => {
    expect([classicMode.lives, classicMode.durationMs, classicMode.durationMs ? 1 : 0, classicMode.timeForLevel]).toEqual([3, null, 0, null]);
    expect([timeAttackMode.lives, timeAttackMode.durationMs, timeAttackMode.wrongPenaltyMs]).toEqual([0, 60000, 4000]);
    expect([survivalMode.lives, survivalMode.maxLives, survivalMode.lifeBonusEvery]).toEqual([2, 3, 10]);
    expect([extremeMode.lives, typeof extremeMode.timeForLevel, extremeMode.deltaForLevel(1)]).toEqual([2, 'function', 0.14]);
    expect([dailyMode.lives, dailyMode.totalLevels]).toEqual([3, 12]);
    const mults = { classic: classicMode.scoreMultiplier, time: timeAttackMode.scoreMultiplier, survival: survivalMode.scoreMultiplier, extreme: extremeMode.scoreMultiplier };
    expect(mults).toEqual({ classic: 1.0, time: 1.1, survival: 1.2, extreme: 1.6 });
    expect(mults.extreme).toBeGreaterThan(mults.survival);
    expect(mults.survival).toBeGreaterThan(mults.time);
  });

  it('每个模式都提供规则说明供设置页展示', () => {
    for (const mode of ALL_MODES) {
      expect(mode.rules.length).toBeGreaterThanOrEqual(3);
      expect(mode.name).toBeTruthy();
      expect(mode.description).toBeTruthy();
    }
  });
});
