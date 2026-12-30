import { describe, it, expect } from 'vitest';
import { dailyMode, DAILY_GRID_SEQUENCE, DAILY_TOTAL_LEVELS } from '../../src/modes/index.js';
import { buildDailyBaseSeed } from '../../src/core/seeds.js';
import { TIMING, PHASE, OVER_REASON } from '../../src/core/constants.js';
import { createTestEngine, advanceTick, passLevel, boardSignature } from './engineHelpers.js';

const DATE_A = '2026-12-30';
const DATE_B = '2026-12-31';

function playDaily(engine, clock) {
  const boards = [];
  for (let level = 1; level <= DAILY_TOTAL_LEVELS; level++) {
    expect(engine.level).toBe(level);
    expect(engine.phase).toBe(PHASE.PLAYING);
    boards.push(boardSignature(engine.board));
    const res = passLevel(engine, clock, 500);
    expect(res.result).toBe('correct');
  }
  return boards;
}

describe('GameEngine · 每日挑战', () => {
  it('当天 12 关：3 条生命、固定网格序列、无倒计时', () => {
    const { engine, clock } = createTestEngine(dailyMode, { seed: buildDailyBaseSeed(DATE_A), dateKey: DATE_A });
    engine.start();
    expect(engine.lives).toBe(3);
    expect(engine.hasLives).toBe(true);
    expect(engine.hasLevelTimer).toBe(false);
    expect(engine.hasOverallTimer).toBe(false);
    expect(engine.getSnapshot(clock.now()).totalLevels).toBe(12);
    for (let level = 1; level <= 12; level++) {
      expect(engine.board.gridSize).toBe(DAILY_GRID_SEQUENCE[level - 1]);
      expect(engine.board.actualDelta).toBeGreaterThanOrEqual(0.0419);
      passLevel(engine, clock, 500);
    }
    expect(engine.level).toBe(12); // 通关后不再进入第 13 关
  });

  it('同一天、同一日期种子 → 两位玩家 12 关的题目序列完全一致（颜色/位置/网格/色差）', () => {
    const seed = buildDailyBaseSeed(DATE_A);
    const playerA = createTestEngine(dailyMode, { seed, dateKey: DATE_A });
    const playerB = createTestEngine(dailyMode, { seed, dateKey: DATE_A });
    playerA.engine.start();
    playerB.engine.start();
    const boardsA = [];
    const boardsB = [];
    for (let level = 1; level <= DAILY_TOTAL_LEVELS; level++) {
      expect(playerA.engine.board).toEqual(playerB.engine.board);
      boardsA.push(playerA.engine.board);
      boardsB.push(playerB.engine.board);
      // 两人用不同反应时间作答，题目本身不受影响
      passLevel(playerA.engine, playerA.clock, 500);
      passLevel(playerB.engine, playerB.clock, 900);
    }
    expect(boardsA).toEqual(boardsB);
    expect(playerA.engine.endedSession.cleared).toBe(true);
    expect(playerB.engine.endedSession.cleared).toBe(true);
  });

  it('不同日期 → 12 关题目序列不同', () => {
    const a = createTestEngine(dailyMode, { seed: buildDailyBaseSeed(DATE_A), dateKey: DATE_A });
    const b = createTestEngine(dailyMode, { seed: buildDailyBaseSeed(DATE_B), dateKey: DATE_B });
    a.engine.start();
    b.engine.start();
    const seqA = [];
    const seqB = [];
    for (let level = 1; level <= DAILY_TOTAL_LEVELS; level++) {
      seqA.push(boardSignature(a.engine.board));
      seqB.push(boardSignature(b.engine.board));
      passLevel(a.engine, a.clock, 500);
      passLevel(b.engine, b.clock, 500);
    }
    expect(seqA).not.toEqual(seqB);
    expect(seqA.filter((s, i) => s !== seqB[i]).length).toBeGreaterThanOrEqual(10);
  });

  it('通关：完成第 12 关后触发 over(cleared)，成绩数据完整', () => {
    const { engine, clock, events } = createTestEngine(dailyMode, { seed: buildDailyBaseSeed(DATE_A), dateKey: DATE_A });
    engine.start();
    const boards = [];
    // 前 11 关正常通过（含锁定结束）
    for (let level = 1; level <= 11; level++) {
      expect(engine.level).toBe(level);
      expect(engine.phase).toBe(PHASE.PLAYING);
      expect(engine.board.gridSize).toBe(DAILY_GRID_SEQUENCE[level - 1]);
      boards.push(boardSignature(engine.board));
      expect(passLevel(engine, clock, 500).result).toBe('correct');
    }
    // 第 12 关：答对后进入过渡锁定，尚未结算
    expect(engine.level).toBe(12);
    expect(engine.phase).toBe(PHASE.PLAYING);
    boards.push(boardSignature(engine.board));
    advanceTick(engine, clock, 500);
    const last = engine.selectCell(engine.board.targetIndex, clock.now());
    expect(last.result).toBe('correct');
    expect(boards).toHaveLength(12);
    expect(engine.phase).toBe(PHASE.TRANSITION);
    expect(engine.correct).toBe(12);
    expect(engine.level).toBe(12);
    expect(engine.endedSession).toBeNull();
    advanceTick(engine, clock, TIMING.CORRECT_TRANSITION_MS);
    expect(engine.phase).toBe(PHASE.OVER);
    const s = engine.endedSession;
    expect(s.reason).toBe(OVER_REASON.CLEARED);
    expect(s.cleared).toBe(true);
    expect(s.modeId).toBe('daily');
    expect(s.dateKey).toBe(DATE_A);
    expect(s.levelsCleared).toBe(12);
    expect(s.correct).toBe(12);
    expect(s.wrong).toBe(0);
    expect(s.bestCombo).toBe(12);
    expect(s.score).toBeGreaterThan(0);
    expect(s.avgReactionMs).toBe(500);
    expect(events.filter((e) => e.name === 'over')).toHaveLength(1);
    expect(events.filter((e) => e.name === 'correct')).toHaveLength(12);
    expect(events.filter((e) => e.name === 'level')).toHaveLength(11); // 只进入 2~12 关
  });

  it('3 次点错后挑战失败（cleared=false），当天可以重新挑战同一序列', () => {
    const seed = buildDailyBaseSeed(DATE_A);
    const first = createTestEngine(dailyMode, { seed, dateKey: DATE_A });
    first.engine.start();
    const firstBoard = { ...first.engine.board };
    for (let i = 0; i < 3; i++) {
      advanceTick(first.engine, first.clock, 400);
      first.engine.selectCell((first.engine.board.targetIndex + 1) % first.engine.board.cellCount, first.clock.now());
      advanceTick(first.engine, first.clock, TIMING.WRONG_FEEDBACK_MS);
    }
    expect(first.engine.phase).toBe(PHASE.OVER);
    expect(first.engine.endedSession.reason).toBe(OVER_REASON.LIVES);
    expect(first.engine.endedSession.cleared).toBe(false);
    expect(first.engine.endedSession.correct).toBe(0);
    expect(first.engine.endedSession.wrong).toBe(3);

    // 重新挑战：题目与第一次完全相同
    const retry = createTestEngine(dailyMode, { seed, dateKey: DATE_A });
    retry.engine.start();
    expect(retry.engine.board).toEqual(firstBoard);
  });

  it('答错后题目保持不变（同一天同一关不会因为失误而换题）', () => {
    const { engine, clock } = createTestEngine(dailyMode, { seed: buildDailyBaseSeed(DATE_A), dateKey: DATE_A });
    engine.start();
    const before = engine.board;
    advanceTick(engine, clock, 400);
    engine.selectCell((engine.board.targetIndex + 1) % engine.board.cellCount, clock.now());
    expect(engine.phase).toBe(PHASE.FEEDBACK);
    advanceTick(engine, clock, TIMING.WRONG_FEEDBACK_MS);
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.board).toBe(before);
    expect(engine.board).toEqual(before);
    expect(engine.level).toBe(1);
    expect(engine.lives).toBe(2);
  });

  it('每日挑战得分使用 1.0 倍模式倍率', () => {
    const { engine, clock } = createTestEngine(dailyMode, { seed: buildDailyBaseSeed(DATE_A), dateKey: DATE_A });
    engine.start();
    advanceTick(engine, clock, 600);
    const res = engine.selectCell(engine.board.targetIndex, clock.now());
    expect(res.breakdown.modeMultiplier).toBe(1);
    expect(res.gained).toBe(res.breakdown.subtotal);
  });
});
