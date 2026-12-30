import { describe, it, expect } from 'vitest';
import { ProgressService } from '../../src/services/ProgressService.js';
import { StorageManager, MemoryStorage } from '../../src/storage/StorageManager.js';
import { ACHIEVEMENTS, ACHIEVEMENT_MAP, bestComboAcross } from '../../src/achievements/definitions.js';
import { RANKS } from '../../src/core/RankSystem.js';

let clockValue = 1000;
function makeProgress() {
  clockValue = 1000;
  const storage = new StorageManager({ storage: new MemoryStorage(), now: () => 100 });
  const progress = new ProgressService(storage, () => (clockValue += 1000));
  return { storage, progress };
}

function session(overrides = {}) {
  return {
    modeId: 'classic',
    seed: 'seed',
    dateKey: null,
    reason: 'lives',
    cleared: false,
    score: 1000,
    level: 6,
    levelsCleared: 5,
    correct: 5,
    wrong: 3,
    timeouts: 0,
    bestCombo: 5,
    lives: 0,
    maxLives: 3,
    avgReactionMs: 600,
    reactionTotalMs: 3000,
    elapsedMs: 8000,
    durationMs: 8000,
    ...overrides,
  };
}

describe('成就定义完整性', () => {
  it('至少 15 个成就，ID 唯一，字段完整', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(15);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.name).toBeTruthy();
      expect(a.desc).toBeTruthy();
      expect(a.hint).toBeTruthy();
      expect(typeof a.progress).toBe('function');
      expect(['bronze', 'silver', 'gold', 'epic']).toContain(a.tier);
      expect(Object.keys(ACHIEVEMENT_MAP)).toContain(a.id);
    }
  });

  it('新存档下全部成就未解锁，进度为 0 或有效初始值', () => {
    const { progress } = makeProgress();
    const states = progress.getAchievementStates();
    expect(states).toHaveLength(ACHIEVEMENTS.length);
    expect(states.every((s) => !s.unlocked && s.unlockedAt === null)).toBe(true);
    expect(states.every((s) => s.current === 0 && s.ratio === 0 && s.target > 0)).toBe(true);
  });
});

describe('ProgressService.recordGame · 纪录与解锁', () => {
  it('第一局经典模式：写入全部纪录、累计数据，并解锁“初出茅庐”“连击达人”', () => {
    const { storage, progress } = makeProgress();
    const res = progress.recordGame(session());
    const data = storage.getData();
    expect(data.records.classic).toEqual({
      games: 1,
      bestScore: 1000,
      bestLevel: 5,
      bestCombo: 5,
      bestAvgReactionMs: 600,
      totalCorrect: 5,
      totalWrong: 3,
      totalTimeMs: 8000,
    });
    expect(data.totals).toEqual({ games: 1, dailyGames: 0, correct: 5, wrong: 3, timeouts: 0, score: 1000, timePlayedMs: 8000 });
    expect(res.newRecords).toEqual({ score: true, level: true, combo: true, daily: false });
    expect(res.unlocked.map((u) => u.id).sort()).toEqual(['combo_5', 'first_clear']);
    expect(data.achievements.first_clear.unlockedAt).toBeGreaterThan(0);
    // 段位：5×12 = 60 分 + 2 个成就 × 8 = 76 分 → 观察学徒
    expect(res.rankBefore.name).toBe('色彩新手');
    expect(res.rankBefore.points).toBe(0);
    expect(res.rankAfter.name).toBe('观察学徒');
    expect(res.rankAfter.points).toBe(76);
    expect(res.rankUp).toBe(true);
    expect(res.pointsGained).toBe(76);
    expect(res.dailyBest).toBeNull();
  });

  it('较差的一局不会覆盖任何最佳纪录，也不会重复解锁成就', () => {
    const { progress } = makeProgress();
    progress.recordGame(session());
    const before = progress.getHomeSummary();
    const res = progress.recordGame(session({ score: 200, levelsCleared: 2, correct: 2, bestCombo: 1, wrong: 3, level: 3 }));
    const data = progress.data;
    expect(res.newRecords).toEqual({ score: false, level: false, combo: false, daily: false });
    expect(res.unlocked).toEqual([]);
    expect(data.records.classic.games).toBe(2);
    expect(data.records.classic.bestScore).toBe(1000);
    expect(data.records.classic.bestLevel).toBe(5);
    expect(data.records.classic.bestCombo).toBe(5);
    expect(data.records.classic.totalCorrect).toBe(7);
    expect(data.records.classic.totalWrong).toBe(6);
    expect(data.totals.games).toBe(2);
    expect(data.totals.score).toBe(1200);
    expect(progress.getHomeSummary().bestScore).toBe(before.bestScore);
    expect(Object.keys(data.achievements)).toHaveLength(2);
    expect(res.rankUp).toBe(false);
    expect(res.pointsGained).toBe(0);
  });

  it('分数相同不算刷新纪录，更高才算', () => {
    const { progress } = makeProgress();
    progress.recordGame(session({ score: 1000 }));
    const tie = progress.recordGame(session({ score: 1000, levelsCleared: 5, bestCombo: 5 }));
    expect(tie.newRecords).toEqual({ score: false, level: false, combo: false, daily: false });
    const better = progress.recordGame(session({ score: 1001, levelsCleared: 5, bestCombo: 5 }));
    expect(better.newRecords.score).toBe(true);
    expect(better.newRecords.level).toBe(false);
    expect(better.newRecords.combo).toBe(false);
  });

  it('最佳平均反应只统计答对 ≥ 5 题的对局，且取最小值', () => {
    const { progress } = makeProgress();
    progress.recordGame(session({ correct: 3, levelsCleared: 3, avgReactionMs: 100 }));
    expect(progress.data.records.classic.bestAvgReactionMs).toBe(0);
    progress.recordGame(session({ correct: 5, levelsCleared: 5, avgReactionMs: 700 }));
    expect(progress.data.records.classic.bestAvgReactionMs).toBe(700);
    progress.recordGame(session({ correct: 5, levelsCleared: 5, avgReactionMs: 900 }));
    expect(progress.data.records.classic.bestAvgReactionMs).toBe(700);
    progress.recordGame(session({ correct: 6, levelsCleared: 6, avgReactionMs: 450 }));
    expect(progress.data.records.classic.bestAvgReactionMs).toBe(450);
  });

  it('成就进度随真实数据推进：3 连击时“连击达人”显示 3/5、ratio 0.6', () => {
    const { progress } = makeProgress();
    progress.recordGame(session({ correct: 3, levelsCleared: 3, bestCombo: 3, score: 500, wrong: 1 }));
    const states = progress.getAchievementStates();
    const combo5 = states.find((s) => s.id === 'combo_5');
    expect(combo5.unlocked).toBe(false);
    expect(combo5.current).toBe(3);
    expect(combo5.target).toBe(5);
    expect(combo5.ratio).toBeCloseTo(0.6, 6);
    expect(states.find((s) => s.id === 'first_clear').unlocked).toBe(true);
    // 依赖“本局表现”的成就不应因历史数据而自动满足
    const flawless = progress.getAchievementStates(null).find((s) => s.id === 'flawless');
    expect(flawless.current).toBe(0);
    expect(flawless.unlocked).toBe(false);
  });

  it('flawless / lightning / perfect_time 严格按单局条件解锁', () => {
    const { progress } = makeProgress();
    // 15 题但有 1 次超时 → 不算零失误
    let res = progress.recordGame(session({ correct: 15, levelsCleared: 15, bestCombo: 15, wrong: 0, timeouts: 1, avgReactionMs: 500 }));
    expect(res.unlocked.map((u) => u.id)).not.toContain('flawless');
    expect(res.unlocked.map((u) => u.id)).toContain('lightning'); // 15 题、平均 500ms
    // 零失误但只有 14 题 → 不满足 flawless
    res = progress.recordGame(session({ correct: 14, levelsCleared: 14, wrong: 0, timeouts: 0, avgReactionMs: 1500 }));
    expect(res.unlocked.map((u) => u.id)).not.toContain('flawless');
    // 零失误、15 题、平均 1.5s → 解锁 flawless，不满足 lightning
    res = progress.recordGame(session({ correct: 15, levelsCleared: 15, wrong: 0, timeouts: 0, avgReactionMs: 1500 }));
    expect(res.unlocked.map((u) => u.id)).toContain('flawless');
    expect(res.unlocked.map((u) => u.id)).not.toContain('lightning');
    // 限时模式：9 题零失误不够；10 题零失误解锁 perfect_time
    res = progress.recordGame(session({ modeId: 'timeAttack', correct: 9, levelsCleared: 9, wrong: 0, timeouts: 0, avgReactionMs: 1200, score: 800 }));
    expect(res.unlocked.map((u) => u.id)).not.toContain('perfect_time');
    res = progress.recordGame(session({ modeId: 'timeAttack', correct: 10, levelsCleared: 10, wrong: 0, timeouts: 0, avgReactionMs: 1200, score: 900 }));
    expect(res.unlocked.map((u) => u.id)).toContain('perfect_time');
    // 限时模式有失误 → 不满足
    const { progress: p2 } = makeProgress();
    const r2 = p2.recordGame(session({ modeId: 'timeAttack', correct: 12, levelsCleared: 12, wrong: 1, timeouts: 0, avgReactionMs: 1200, score: 900 }));
    expect(r2.unlocked.map((u) => u.id)).not.toContain('perfect_time');
  });

  it('每日挑战：保留历史最佳、累计尝试次数、通关状态不回退', () => {
    const { storage, progress } = makeProgress();
    let res = progress.recordGame(
      session({ modeId: 'daily', dateKey: '2026-12-30', cleared: true, reason: 'cleared', correct: 12, levelsCleared: 12, bestCombo: 9, wrong: 1, score: 2200, avgReactionMs: 800 }),
    );
    expect(res.newRecords).toEqual({ score: true, level: true, combo: true, daily: true });
    expect(res.dailyBest).toMatchObject({ bestScore: 2200, bestLevel: 12, bestCombo: 9, cleared: true, attempts: 1 });
    expect(res.unlocked.map((u) => u.id)).toContain('daily_first');
    expect(storage.getData().totals.dailyGames).toBe(1);
    expect(storage.getData().records.classic.games).toBe(0); // 每日挑战不计入常驻模式纪录

    // 同日第二次：分数更低，不应覆盖最佳
    res = progress.recordGame(session({ modeId: 'daily', dateKey: '2026-12-30', cleared: false, correct: 6, levelsCleared: 6, bestCombo: 4, wrong: 3, score: 900 }));
    expect(res.newRecords).toEqual({ score: false, level: false, combo: false, daily: false });
    expect(res.dailyBest).toMatchObject({ bestScore: 2200, bestLevel: 12, bestCombo: 9, cleared: true, attempts: 2 });
    expect(res.unlocked).toEqual([]);

    // 同日第三次：分数更高但未通关 → 刷新最佳分数，通关标记保留
    res = progress.recordGame(session({ modeId: 'daily', dateKey: '2026-12-30', cleared: false, correct: 9, levelsCleared: 9, bestCombo: 6, wrong: 3, score: 2500 }));
    expect(res.newRecords.daily).toBe(true);
    expect(res.newRecords.score).toBe(true);
    expect(res.dailyBest).toMatchObject({ bestScore: 2500, bestLevel: 12, cleared: true, attempts: 3 });

    // 另一天
    res = progress.recordGame(session({ modeId: 'daily', dateKey: '2026-12-29', cleared: false, correct: 4, levelsCleared: 4, bestCombo: 2, wrong: 3, score: 600 }));
    expect(res.dailyBest).toMatchObject({ bestScore: 600, bestLevel: 4, cleared: false, attempts: 1 });
    expect(progress.getModeRecord('daily')).toEqual({ games: 4, bestScore: 2500, bestLevel: 2, clearedDays: 1 });
    expect(storage.getData().daily['2026-12-29'].attempts).toBe(1);
  });

  it('每日挑战缺少 dateKey 或模式未知时抛出异常', () => {
    const { progress } = makeProgress();
    expect(() => progress.recordGame(session({ modeId: 'daily', dateKey: null }))).toThrow();
    expect(() => progress.recordGame(session({ modeId: 'nope' }))).toThrow();
    expect(() => progress.recordGame(null)).toThrow();
    expect(progress.data.totals.games).toBe(0);
  });
});

describe('全部 21 个成就均可通过真实对局数据解锁', () => {
  it('按正常玩法累计成绩后，所有成就解锁且段位达到 PRO 王者', () => {
    const { storage, progress } = makeProgress();
    const unlockedOrder = [];

    // 经典：40 题、20 连击、零失误、平均 0.8s、10 万分
    let res = progress.recordGame(
      session({ correct: 40, levelsCleared: 40, level: 41, bestCombo: 20, wrong: 0, timeouts: 0, avgReactionMs: 800, score: 100000, elapsedMs: 320000 }),
    );
    unlockedOrder.push(...res.unlocked.map((u) => u.id));
    for (const id of ['first_clear', 'combo_5', 'combo_10', 'combo_20', 'classic_10', 'classic_25', 'score_10000', 'flawless', 'lightning']) {
      expect(unlockedOrder).toContain(id);
    }

    // 限时：12 题零失误、4200 分
    res = progress.recordGame(
      session({ modeId: 'timeAttack', correct: 12, levelsCleared: 12, level: 13, bestCombo: 12, wrong: 0, timeouts: 0, avgReactionMs: 800, score: 4200, elapsedMs: 60000 }),
    );
    unlockedOrder.push(...res.unlocked.map((u) => u.id));
    for (const id of ['time_first', 'time_1500', 'time_3000', 'perfect_time']) expect(unlockedOrder).toContain(id);

    // 生存：30 关
    res = progress.recordGame(
      session({ modeId: 'survival', correct: 30, levelsCleared: 30, level: 31, bestCombo: 4, wrong: 2, timeouts: 0, score: 30000, elapsedMs: 90000 }),
    );
    unlockedOrder.push(...res.unlocked.map((u) => u.id));
    for (const id of ['survival_10', 'survival_20']) expect(unlockedOrder).toContain(id);

    // 极限：25 关
    res = progress.recordGame(
      session({ modeId: 'extreme', correct: 25, levelsCleared: 25, level: 26, bestCombo: 25, wrong: 2, timeouts: 2, avgReactionMs: 500, score: 50000, elapsedMs: 80000 }),
    );
    unlockedOrder.push(...res.unlocked.map((u) => u.id));
    for (const id of ['extreme_8', 'extreme_15']) expect(unlockedOrder).toContain(id);

    // 每日挑战：连续 7 天
    for (let day = 24; day <= 30; day++) {
      const dateKey = `2026-12-${day}`;
      res = progress.recordGame(
        session({
          modeId: 'daily',
          dateKey,
          cleared: true,
          reason: 'cleared',
          correct: 12,
          levelsCleared: 12,
          level: 12,
          bestCombo: 3,
          wrong: 1,
          score: day === 30 ? 2500 : 500,
          avgReactionMs: 900,
        }),
      );
      unlockedOrder.push(...res.unlocked.map((u) => u.id));
    }

    expect(unlockedOrder).toContain('daily_first');
    expect(unlockedOrder).toContain('daily_7');
    expect(unlockedOrder).toContain('games_10');
    expect(unlockedOrder).toContain('rank_pro');

    const data = storage.getData();
    expect(data.totals.games).toBe(11);
    expect(Object.keys(data.achievements).sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());
    expect(new Set(unlockedOrder).size).toBe(ACHIEVEMENTS.length); // 每个成就恰好解锁一次

    const states = progress.getAchievementStates();
    expect(states.every((s) => s.unlocked && s.current === s.target && s.ratio === 1)).toBe(true);

    const rank = progress.getRank();
    expect(rank.name).toBe('PRO 王者');
    expect(rank.isMax).toBe(true);
    expect(bestComboAcross(data)).toBe(25);
  });

  it('成就一旦解锁不会因之后成绩变差而重新锁定', () => {
    const { storage, progress } = makeProgress();
    progress.recordGame(session({ correct: 40, levelsCleared: 40, bestCombo: 20, wrong: 0, avgReactionMs: 800, score: 100000 }));
    const countBefore = Object.keys(storage.getData().achievements).length;
    expect(countBefore).toBeGreaterThanOrEqual(9);
    const res = progress.recordGame(session({ correct: 0, levelsCleared: 0, level: 1, bestCombo: 0, wrong: 3, score: 0 }));
    expect(res.unlocked).toEqual([]);
    expect(Object.keys(storage.getData().achievements).length).toBe(countBefore);
    expect(res.rankUp).toBe(false);
  });

  it('每个成就的 progress 函数本身都会在满足条件时返回 current ≥ target', () => {
    // 直接针对 rank_pro 验证“乐观 +1 个成就”的边界逻辑
    const rankDef = ACHIEVEMENT_MAP.rank_pro;
    expect(rankDef.progress({ rankIndexOptimistic: 6 })).toEqual([6, 7]);
    expect(rankDef.progress({ rankIndexOptimistic: 7 })).toEqual([7, 7]);
    expect(rankDef.progress({ rankIndexOptimistic: 9 })).toEqual([7, 7]);
    expect(ACHIEVEMENT_MAP.combo_10.progress({ data: { records: { classic: { bestCombo: 9 } }, daily: {} } })).toEqual([9, 10]);
    expect(ACHIEVEMENT_MAP.combo_10.progress({ data: { records: { classic: { bestCombo: 12 } }, daily: {} } })).toEqual([10, 10]);
  });

  it('段位称号共 8 个且与成就页/首页使用同一份数据', () => {
    expect(RANKS).toHaveLength(8);
    const { progress } = makeProgress();
    progress.recordGame(session());
    const summary = progress.getHomeSummary();
    expect(summary.rank.name).toBe(progress.getRank().name);
    expect(summary.achievementsUnlocked).toBe(2);
    expect(summary.achievementsTotal).toBe(ACHIEVEMENTS.length);
    expect(summary.bestLevel).toBe(5);
    expect(summary.bestScore).toBe(1000);
    expect(summary.bestCombo).toBe(5);
    expect(summary.gamesPlayed).toBe(1);
  });
});
