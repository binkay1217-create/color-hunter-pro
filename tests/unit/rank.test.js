import { describe, it, expect } from 'vitest';
import { RANKS, computeRankPoints, getRankInfo, getRankFromData } from '../../src/core/RankSystem.js';
import { createDefaultData } from '../../src/storage/defaults.js';

describe('段位系统', () => {
  it('包含 8 个称号，顺序与门槛严格递增', () => {
    expect(RANKS.map((r) => r.name)).toEqual([
      '色彩新手',
      '观察学徒',
      '颜色猎手',
      '视觉达人',
      '色彩专家',
      '色彩大师',
      '传奇猎手',
      'PRO 王者',
    ]);
    for (let i = 1; i < RANKS.length; i++) {
      expect(RANKS[i].minPoints).toBeGreaterThan(RANKS[i - 1].minPoints);
    }
  });

  it('空存档段位分为 0，对应色彩新手', () => {
    const data = createDefaultData();
    expect(computeRankPoints(data, 0)).toBe(0);
    const info = getRankFromData(data, 0);
    expect(info.name).toBe('色彩新手');
    expect(info.index).toBe(0);
    expect(info.progress).toBe(0);
    expect(info.pointsToNext).toBe(60);
    expect(info.isMax).toBe(false);
  });

  it('段位分公式：经典×12 + 生存×15 + 极限×20 + 限时/30 + 每日最佳/50 + 成就×8', () => {
    const data = createDefaultData();
    data.records.classic.bestLevel = 10; // 120
    data.records.survival.bestLevel = 8; // 120
    data.records.extreme.bestLevel = 5; // 100
    data.records.timeAttack.bestScore = 1500; // 50
    data.daily['2026-12-30'] = { bestScore: 1000, bestCombo: 0, bestLevel: 0 };
    data.daily['2026-12-29'] = { bestScore: 200, bestCombo: 0, bestLevel: 0 }; // 只取最高
    // 120 + 120 + 100 + 50 + 20 + 4*8 = 442
    expect(computeRankPoints(data, 4)).toBe(442);
  });

  it('每个段位门槛处恰好晋升，差 1 分仍停留在上一段', () => {
    for (let i = 1; i < RANKS.length; i++) {
      const min = RANKS[i].minPoints;
      expect(getRankInfo(min).index).toBe(i);
      expect(getRankInfo(min).name).toBe(RANKS[i].name);
      expect(getRankInfo(min - 1).index).toBe(i - 1);
    }
  });

  it('进度条与距下一段分数计算正确', () => {
    // 色彩新手 0 → 观察学徒 60，取 30 分 → 进度 0.5，还差 30
    const info = getRankInfo(30);
    expect(info.name).toBe('色彩新手');
    expect(info.progress).toBeCloseTo(0.5, 6);
    expect(info.pointsToNext).toBe(30);
    expect(info.next.name).toBe('观察学徒');
  });

  it('达到最高门槛后为满进度且无下一段', () => {
    const info = getRankInfo(1500);
    expect(info.name).toBe('PRO 王者');
    expect(info.isMax).toBe(true);
    expect(info.next).toBeNull();
    expect(info.progress).toBe(1);
    expect(info.pointsToNext).toBe(0);
    expect(getRankInfo(99999).isMax).toBe(true);
  });

  it('负数/非法分值被安全处理为 0 分', () => {
    expect(getRankInfo(-100).name).toBe('色彩新手');
    expect(getRankInfo(NaN).name).toBe('色彩新手');
    expect(getRankInfo(undefined).points).toBe(0);
  });

  it('数据充分时可以达到 PRO 王者（段位体系可达）', () => {
    const data = createDefaultData();
    data.records.classic.bestLevel = 30;
    data.records.survival.bestLevel = 25;
    data.records.extreme.bestLevel = 20;
    data.records.timeAttack.bestScore = 4500;
    data.daily['2026-12-30'] = { bestScore: 3000 };
    // 360 + 375 + 400 + 150 + 60 + 20×8 = 1505
    const points = computeRankPoints(data, 20);
    expect(points).toBe(1505);
    expect(points).toBeGreaterThanOrEqual(1500);
    expect(getRankFromData(data, 20).name).toBe('PRO 王者');
  });
});
