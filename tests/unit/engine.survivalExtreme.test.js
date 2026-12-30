import { describe, it, expect } from 'vitest';
import { survivalMode, extremeMode } from '../../src/modes/index.js';
import { ScoreManager } from '../../src/core/ScoreManager.js';
import { TIMING, PHASE, OVER_REASON } from '../../src/core/constants.js';
import { createTestEngine, advanceTick, passLevel, boardSignature } from './engineHelpers.js';

function loseLivesByWrong(engine, clock, count) {
  for (let i = 0; i < count; i++) {
    advanceTick(engine, clock, 400);
    if (engine.phase !== PHASE.PLAYING) break;
    const wrong = (engine.board.targetIndex + 1) % engine.board.cellCount;
    engine.selectCell(wrong, clock.now());
    advanceTick(engine, clock, TIMING.WRONG_FEEDBACK_MS);
  }
}

describe('GameEngine · 生存模式', () => {
  it('开局只有 2 条生命，网格 3×3，无倒计时', () => {
    const { engine } = createTestEngine(survivalMode);
    engine.start();
    expect(engine.lives).toBe(2);
    expect(engine.maxLives).toBe(3);
    expect(engine.hasLives).toBe(true);
    expect(engine.hasLevelTimer).toBe(false);
    expect(engine.hasOverallTimer).toBe(false);
    expect(engine.board.gridSize).toBe(3);
  });

  it('两次点错后生命归零，本局结束', () => {
    const { engine, clock, events } = createTestEngine(survivalMode);
    engine.start();
    passLevel(engine, clock, 500); // 先过一关拿点分
    loseLivesByWrong(engine, clock, 1);
    expect(engine.lives).toBe(1);
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.level).toBe(2);
    loseLivesByWrong(engine, clock, 1);
    expect(engine.lives).toBe(0);
    expect(engine.phase).toBe(PHASE.OVER);
    expect(engine.endedSession.reason).toBe(OVER_REASON.LIVES);
    expect(engine.endedSession.wrong).toBe(2);
    expect(engine.endedSession.levelsCleared).toBe(1);
    expect(engine.endedSession.score).toBeGreaterThan(0);
    expect(events.filter((e) => e.name === 'over')).toHaveLength(1);
  });

  it('每通过 10 关奖励 1 条生命，上限 3 条', () => {
    const { engine, clock, events } = createTestEngine(survivalMode, { seed: 'survival-heal' });
    engine.start();
    for (let i = 1; i <= 9; i++) {
      passLevel(engine, clock, 450);
      expect(engine.lives).toBe(2);
    }
    expect(engine.level).toBe(10);
    passLevel(engine, clock, 450); // 通过第 10 关
    expect(engine.level).toBe(11);
    expect(engine.lives).toBe(3);
    expect(events.filter((e) => e.name === 'lifeGained')).toHaveLength(1);

    // 继续通过到第 20 关：已经满血，不再增加
    for (let i = 11; i <= 20; i++) passLevel(engine, clock, 450);
    expect(engine.level).toBe(21);
    expect(engine.lives).toBe(3);
    expect(engine.lives).toBeLessThanOrEqual(engine.maxLives);
    expect(events.filter((e) => e.name === 'lifeGained')).toHaveLength(1);
  });

  it('奖励生命后被打掉，下一个 10 关节点可以再次回复', () => {
    const { engine, clock, events } = createTestEngine(survivalMode, { seed: 'survival-heal-again' });
    engine.start();
    for (let i = 1; i <= 10; i++) passLevel(engine, clock, 400);
    expect(engine.lives).toBe(3);
    loseLivesByWrong(engine, clock, 1);
    expect(engine.lives).toBe(2);
    for (let i = 11; i <= 20; i++) passLevel(engine, clock, 400);
    expect(engine.level).toBe(21);
    expect(engine.lives).toBe(3);
    expect(events.filter((e) => e.name === 'lifeGained')).toHaveLength(2);
  });

  it('得分使用 1.2 倍模式倍率', () => {
    const { engine, clock } = createTestEngine(survivalMode);
    engine.start();
    advanceTick(engine, clock, 800);
    const res = engine.selectCell(engine.board.targetIndex, clock.now());
    const expected = ScoreManager.calculateCorrect({ level: 1, comboStreak: 1, reactionMs: 800, modeMultiplier: 1.2 });
    expect(res.gained).toBe(expected.gained);
    expect(engine.score).toBe(expected.gained);
  });

  it('默认屏幕空间下最高 10×10；空间足够时第 22 关开放 12×12', () => {
    const small = createTestEngine(survivalMode, { seed: 'survival-grid', context: { canUse12: false } });
    small.engine.start();
    for (let i = 1; i <= 30; i++) {
      expect(small.engine.board.gridSize).toBeLessThanOrEqual(10);
      passLevel(small.engine, small.clock, 400);
    }
    expect(small.engine.level).toBe(31);

    const big = createTestEngine(survivalMode, { seed: 'survival-grid', context: { canUse12: true } });
    big.engine.start();
    for (let lvl = 1; lvl <= 21; lvl++) {
      expect(big.engine.level).toBe(lvl);
      expect(big.engine.board.gridSize).toBe(lvl <= 8 ? lvl + 2 : 10);
      passLevel(big.engine, big.clock, 400);
    }
    expect(big.engine.level).toBe(22);
    expect(big.engine.board.gridSize).toBe(12);
    expect(big.engine.board.cellCount).toBe(144);
    expect(big.engine.board.actualDelta).toBeGreaterThanOrEqual(0.0419);
  });
});

describe('GameEngine · 极限模式', () => {
  it('开局：5×5、2 条生命、7.2 秒单关倒计时', () => {
    const { engine, clock } = createTestEngine(extremeMode);
    engine.start();
    expect(engine.lives).toBe(2);
    expect(engine.maxLives).toBe(2);
    expect(engine.board.gridSize).toBe(5);
    expect(engine.board.cellCount).toBe(25);
    expect(engine.hasLevelTimer).toBe(true);
    expect(engine.hasOverallTimer).toBe(false);
    expect(engine.levelTimeLimitMs).toBeCloseTo(7200, 6);
    expect(engine.getTimeLeftMs(clock.now())).toBeCloseTo(7200, 6);
  });

  it('单关倒计时逐关递减；答对进入下一关时重置为新关卡时限', () => {
    const { engine, clock } = createTestEngine(extremeMode);
    engine.start();
    expect(passLevel(engine, clock, 2000).result).toBe('correct'); // 答对时用时 2000 < 7200
    expect(engine.level).toBe(2);
    expect(engine.levelTimeLimitMs).toBeCloseTo(6960, 6);
    // 新关卡从进入 PLAYING 的那一刻开始计时
    expect(engine.getTimeLeftMs(clock.now())).toBeCloseTo(6960, 6);
    advanceTick(engine, clock, 1000);
    expect(engine.getTimeLeftMs(clock.now())).toBeCloseTo(5960, 6);
  });

  it('得分使用 1.6 倍模式倍率（全场最高）', () => {
    const { engine, clock } = createTestEngine(extremeMode);
    engine.start();
    advanceTick(engine, clock, 1000);
    const res = engine.selectCell(engine.board.targetIndex, clock.now());
    const expected = ScoreManager.calculateCorrect({ level: 1, comboStreak: 1, reactionMs: 1000, modeMultiplier: 1.6 });
    expect(res.gained).toBe(expected.gained);
    expect(engine.score).toBe(expected.gained);
  });

  it('超时：扣 1 条生命、清空连击、本关换新题并重置倒计时，关卡不推进', () => {
    const { engine, clock, events } = createTestEngine(extremeMode, { seed: 'extreme-timeout' });
    engine.start();
    const firstBoard = { ...engine.board };
    // 建立一次连击，确保超时会清空
    passLevel(engine, clock, 1500);
    expect(engine.combo).toBe(1);
    expect(engine.level).toBe(2);
    const beforeTimeoutBoard = engine.board;
    const limit = engine.levelTimeLimitMs;

    advanceTick(engine, clock, limit - 1);
    expect(engine.phase).toBe(PHASE.PLAYING);
    advanceTick(engine, clock, 1);
    expect(events.filter((e) => e.name === 'timeout')).toHaveLength(1);
    expect(engine.lives).toBe(1);
    expect(engine.timeouts).toBe(1);
    expect(engine.combo).toBe(0);
    expect(engine.wrong).toBe(0); // 超时不计入错误点击
    expect(engine.phase).toBe(PHASE.FEEDBACK);
    expect(engine.level).toBe(2);
    expect(engine.score).toBeGreaterThan(0);
    expect(engine.getTimeLeftMs(clock.now())).toBe(0);

    // 反馈锁定期间不会立刻换题
    advanceTick(engine, clock, TIMING.TIMEOUT_FEEDBACK_MS - 1);
    expect(engine.phase).toBe(PHASE.FEEDBACK);
    expect(engine.board).toBe(beforeTimeoutBoard);

    // 锁定结束后：同一关、全新题目、倒计时重置
    advanceTick(engine, clock, 1);
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.level).toBe(2);
    expect(engine.board).not.toBe(beforeTimeoutBoard);
    expect(boardSignature(engine.board)).not.toBe(boardSignature(beforeTimeoutBoard));
    expect(engine.board.level).toBe(2);
    expect(engine.levelTimeLimitMs).toBeCloseTo(limit, 6);
    expect(engine.getTimeLeftMs(clock.now())).toBeCloseTo(limit, 6);
    expect(firstBoard.level).toBe(1);

    // 再一次超时：生命归零，本局结束
    advanceTick(engine, clock, limit);
    expect(engine.lives).toBe(0);
    expect(engine.phase).toBe(PHASE.FEEDBACK);
    advanceTick(engine, clock, TIMING.TIMEOUT_FEEDBACK_MS);
    expect(engine.phase).toBe(PHASE.OVER);
    expect(engine.endedSession.reason).toBe(OVER_REASON.LIVES);
    expect(engine.endedSession.timeouts).toBe(2);
    expect(engine.endedSession.wrong).toBe(0);
    expect(engine.endedSession.levelsCleared).toBe(1);
    expect(events.filter((e) => e.name === 'over')).toHaveLength(1);
  });

  it('点错与超时同样扣除生命：先点错一次，再超时一次即结束', () => {
    const { engine, clock } = createTestEngine(extremeMode, { seed: 'extreme-mixed' });
    engine.start();
    advanceTick(engine, clock, 3000);
    const wrong = engine.selectCell((engine.board.targetIndex + 1) % engine.board.cellCount, clock.now());
    expect(wrong.result).toBe('wrong');
    expect(engine.lives).toBe(1);
    advanceTick(engine, clock, TIMING.WRONG_FEEDBACK_MS);
    expect(engine.phase).toBe(PHASE.PLAYING);
    // 同一关倒计时不会因为点错而重置：已用时 3000 + 280，剩余 7200 - 3280
    expect(engine.getTimeLeftMs(clock.now())).toBeCloseTo(7200 - 3280, 6);
    advanceTick(engine, clock, 7200 - 3280);
    expect(engine.phase).toBe(PHASE.FEEDBACK);
    expect(engine.lives).toBe(0);
    advanceTick(engine, clock, TIMING.TIMEOUT_FEEDBACK_MS);
    expect(engine.phase).toBe(PHASE.OVER);
    expect(engine.endedSession.reason).toBe(OVER_REASON.LIVES);
    expect(engine.endedSession.wrong).toBe(1);
    expect(engine.endedSession.timeouts).toBe(1);
  });

  it('在倒计时归零的瞬间点击正确格，按超时处理，不得分', () => {
    const { engine, clock } = createTestEngine(extremeMode);
    engine.start();
    clock.advance(7200);
    const res = engine.selectCell(engine.board.targetIndex, clock.now());
    expect(res.result).toBe('ignored');
    expect(res.reason).toBe('time-up');
    expect(engine.score).toBe(0);
    expect(engine.correct).toBe(0);
    expect(engine.timeouts).toBe(1);
    expect(engine.lives).toBe(1);
    expect(engine.phase).toBe(PHASE.FEEDBACK);
  });

  it('暂停/恢复会平移本关截止时间，不会因暂停而超时', () => {
    const { engine, clock } = createTestEngine(extremeMode);
    engine.start();
    advanceTick(engine, clock, 5000);
    expect(engine.getTimeLeftMs(clock.now())).toBeCloseTo(2200, 6);
    engine.pause(clock.now());
    advanceTick(engine, clock, 60_000);
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.getTimeLeftMs(clock.now())).toBeCloseTo(2200, 6);
    engine.resume(clock.now());
    advanceTick(engine, clock, 2199);
    expect(engine.phase).toBe(PHASE.PLAYING);
    advanceTick(engine, clock, 1);
    expect(engine.phase).toBe(PHASE.FEEDBACK);
    expect(engine.timeouts).toBe(1);
  });
});
