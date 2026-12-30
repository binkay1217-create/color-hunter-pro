import { describe, it, expect } from 'vitest';
import { ScoreManager } from '../../src/core/ScoreManager.js';
import { classicMode, timeAttackMode, survivalMode, extremeMode, dailyMode } from '../../src/modes/index.js';

describe('ScoreManager.calculateCorrect', () => {
  it('关卡 1、首次答对、满 3 秒反应、倍率 1：100 + 10 + 0 = 110', () => {
    const r = ScoreManager.calculateCorrect({ level: 1, comboStreak: 1, reactionMs: 3000, modeMultiplier: 1 });
    expect(r).toEqual({
      base: 100,
      levelBonus: 10,
      speedBonus: 0,
      subtotal: 110,
      comboMultiplier: 1,
      modeMultiplier: 1,
      gained: 110,
    });
  });

  it('关卡 5、3 连击、1 秒反应、倍率 1：183 × 1.2 = 219.6 → 220', () => {
    const r = ScoreManager.calculateCorrect({ level: 5, comboStreak: 3, reactionMs: 1000, modeMultiplier: 1 });
    expect(r.levelBonus).toBe(50);
    expect(r.speedBonus).toBe(33);
    expect(r.subtotal).toBe(183);
    expect(r.comboMultiplier).toBe(1.2);
    expect(r.gained).toBe(220);
  });

  it('极限模式倍率 1.6 参与最终取整：183 × 1.2 × 1.6 = 351.36 → 351', () => {
    const r = ScoreManager.calculateCorrect({ level: 5, comboStreak: 3, reactionMs: 1000, modeMultiplier: 1.6 });
    expect(r.gained).toBe(351);
  });

  it('瞬时反应（0ms）获得最高速度加成 50 分，反应超过 3 秒无速度加成', () => {
    expect(ScoreManager.calculateCorrect({ level: 1, comboStreak: 1, reactionMs: 0 }).speedBonus).toBe(50);
    expect(ScoreManager.calculateCorrect({ level: 1, comboStreak: 1, reactionMs: 3001 }).speedBonus).toBe(0);
    expect(ScoreManager.calculateCorrect({ level: 1, comboStreak: 1, reactionMs: 99999 }).speedBonus).toBe(0);
    expect(ScoreManager.calculateCorrect({ level: 1, comboStreak: 1, reactionMs: -50 }).speedBonus).toBe(50);
  });

  it('连击倍数：首次 1.0，第 2 次 1.1，第 11 次起封顶 2.5', () => {
    const mult = (c) => ScoreManager.calculateCorrect({ level: 1, comboStreak: c, reactionMs: 1500 }).comboMultiplier;
    expect(mult(1)).toBe(1.0);
    expect(mult(2)).toBe(1.1);
    expect(mult(3)).toBe(1.2);
    expect(mult(11)).toBe(2.0);
    expect(mult(16)).toBe(2.5);
    expect(mult(17)).toBe(2.5);
    expect(mult(100)).toBe(2.5);
    expect(ScoreManager.comboMultiplier(0)).toBe(1);
    expect(ScoreManager.comboMultiplier(6)).toBe(1.5);
    expect(ScoreManager.comboMultiplier(50)).toBe(2.5);
  });

  it('关卡加成在 25 关封顶（250 分）', () => {
    expect(ScoreManager.calculateCorrect({ level: 24, comboStreak: 1, reactionMs: 3000 }).levelBonus).toBe(240);
    expect(ScoreManager.calculateCorrect({ level: 25, comboStreak: 1, reactionMs: 3000 }).levelBonus).toBe(250);
    expect(ScoreManager.calculateCorrect({ level: 80, comboStreak: 1, reactionMs: 3000 }).levelBonus).toBe(250);
  });

  it('得分永远是正整数，且随关卡/连击/速度单调不减', () => {
    let prev = 0;
    for (let level = 1; level <= 30; level++) {
      const g = ScoreManager.calculateCorrect({ level, comboStreak: 1, reactionMs: 2000, modeMultiplier: 1 }).gained;
      expect(Number.isInteger(g)).toBe(true);
      if (level <= 25) expect(g).toBeGreaterThan(prev);
      else expect(g).toBe(prev); // 25 关后关卡加成封顶
      prev = g;
    }
    // 连击与速度提升不会降低得分
    const base = ScoreManager.calculateCorrect({ level: 8, comboStreak: 1, reactionMs: 2500 }).gained;
    expect(ScoreManager.calculateCorrect({ level: 8, comboStreak: 1, reactionMs: 1000 }).gained).toBeGreaterThanOrEqual(base);
    expect(ScoreManager.calculateCorrect({ level: 9, comboStreak: 1, reactionMs: 2500 }).gained).toBeGreaterThanOrEqual(base);
    for (let combo = 1; combo <= 25; combo++) {
      const g = ScoreManager.calculateCorrect({ level: 8, comboStreak: combo, reactionMs: 1200, modeMultiplier: 1.2 }).gained;
      expect(Number.isInteger(g)).toBe(true);
      expect(g).toBeGreaterThanOrEqual(1);
    }
  });

  it('相同输入永远得到相同结果（可复现）', () => {
    const input = { level: 13, comboStreak: 7, reactionMs: 842, modeMultiplier: 1.6 };
    const a = ScoreManager.calculateCorrect(input);
    for (let i = 0; i < 10; i++) expect(ScoreManager.calculateCorrect({ ...input })).toEqual(a);
  });

  it('异常输入（缺失/负数/字符串）被兜底为合法数值，不产生 NaN', () => {
    const r = ScoreManager.calculateCorrect({ level: NaN, comboStreak: -5, reactionMs: 'abc', modeMultiplier: 0 });
    expect(Number.isFinite(r.gained)).toBe(true);
    expect(r.gained).toBeGreaterThanOrEqual(1);
    expect(r.comboMultiplier).toBe(1);
  });
});

describe('模式倍率与错误惩罚', () => {
  it('模式倍率直接来自模式定义，且极限 > 生存 > 限时 > 经典 = 每日', () => {
    expect(classicMode.scoreMultiplier).toBe(1);
    expect(dailyMode.scoreMultiplier).toBe(1);
    expect(timeAttackMode.scoreMultiplier).toBe(1.1);
    expect(survivalMode.scoreMultiplier).toBe(1.2);
    expect(extremeMode.scoreMultiplier).toBe(1.6);
  });

  it('同一道题在极限模式得分最高，经典/每日最低', () => {
    const input = { level: 6, comboStreak: 4, reactionMs: 900 };
    const classic = ScoreManager.calculateCorrect({ ...input, modeMultiplier: classicMode.scoreMultiplier }).gained;
    const time = ScoreManager.calculateCorrect({ ...input, modeMultiplier: timeAttackMode.scoreMultiplier }).gained;
    const survival = ScoreManager.calculateCorrect({ ...input, modeMultiplier: survivalMode.scoreMultiplier }).gained;
    const extreme = ScoreManager.calculateCorrect({ ...input, modeMultiplier: extremeMode.scoreMultiplier }).gained;
    expect(time).toBeGreaterThan(classic);
    expect(survival).toBeGreaterThan(time);
    expect(extreme).toBeGreaterThan(survival);
  });

  it('限时模式点错扣 4 秒，其他模式无时间惩罚', () => {
    expect(ScoreManager.wrongTimePenalty(timeAttackMode)).toBe(4000);
    expect(ScoreManager.wrongTimePenalty(classicMode)).toBe(0);
    expect(ScoreManager.wrongTimePenalty(survivalMode)).toBe(0);
    expect(ScoreManager.wrongTimePenalty(extremeMode)).toBe(0);
    expect(ScoreManager.wrongTimePenalty(dailyMode)).toBe(0);
    expect(ScoreManager.wrongTimePenalty({ wrongPenaltyMs: 99999 })).toBe(4000);
    expect(ScoreManager.wrongTimePenalty({})).toBe(0);
  });
});
