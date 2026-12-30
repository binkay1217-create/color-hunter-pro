import { describe, it, expect } from 'vitest';
import { timeAttackMode } from '../../src/modes/index.js';
import { ScoreManager } from '../../src/core/ScoreManager.js';
import { TIMING, PHASE, OVER_REASON } from '../../src/core/constants.js';
import { createTestEngine, advanceTick, tapWrong, passLevel } from './engineHelpers.js';

describe('GameEngine · 限时模式', () => {
  it('开局：60 秒总倒计时、无生命值、3×3 网格', () => {
    const { engine, clock } = createTestEngine(timeAttackMode);
    engine.start();
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.hasOverallTimer).toBe(true);
    expect(engine.hasLives).toBe(false);
    expect(engine.lives).toBe(0);
    expect(engine.getTimeLeftMs(clock.now())).toBe(60000);
    expect(engine.hasLevelTimer).toBe(false);
    expect(engine.board.gridSize).toBe(3);
  });

  it('倒计时随活跃时间递减；暂停时冻结，恢复后接着走', () => {
    const { engine, clock } = createTestEngine(timeAttackMode);
    engine.start();
    advanceTick(engine, clock, 1500);
    expect(engine.getTimeLeftMs(clock.now())).toBe(58500);
    engine.pause(clock.now());
    advanceTick(engine, clock, 30_000);
    expect(engine.getTimeLeftMs(clock.now())).toBe(58500);
    expect(engine.phase).toBe(PHASE.PLAYING);
    engine.resume(clock.now());
    advanceTick(engine, clock, 500);
    expect(engine.getTimeLeftMs(clock.now())).toBe(58000);
  });

  it('答对得分包含 1.1 倍模式倍率，并推进关卡（每 2 关网格 +1）', () => {
    const { engine, clock } = createTestEngine(timeAttackMode);
    engine.start();
    expect(passLevel(engine, clock, 1000).result).toBe('correct');
    // 第 1 次答对：发生在 t=1000
    const expected = ScoreManager.calculateCorrect({ level: 1, comboStreak: 1, reactionMs: 1000, modeMultiplier: 1.1 });
    expect(engine.score).toBe(expected.gained);
    expect(engine.level).toBe(2);
    expect(engine.board.gridSize).toBe(3); // 第 2 关仍是 3×3
    passLevel(engine, clock, 1000);
    expect(engine.level).toBe(3);
    expect(engine.board.gridSize).toBe(4); // 第 3 关升为 4×4
    expect(engine.combo).toBe(2);
    // 活跃时间 = 1000 + 300 + 1000 + 300 = 2600ms
    expect(engine.getTimeLeftMs(clock.now())).toBe(60000 - 2600);
  });

  it('点错：不扣生命、清空连击、扣除 4 秒时间；反馈期间点击无效', () => {
    const { engine, clock, events } = createTestEngine(timeAttackMode);
    engine.start();
    passLevel(engine, clock, 1000); // 建立连击；当前 t=1300，处于第 2 关 PLAYING
    expect(engine.combo).toBe(1);
    const before = engine.getTimeLeftMs(clock.now()); // 60000 - 1300
    clock.advance(500);
    engine.tick(clock.now());
    const res = engine.selectCell((engine.board.targetIndex + 1) % engine.board.cellCount, clock.now());
    expect(res.result).toBe('wrong');
    expect(res.livesLost).toBe(0);
    expect(res.timePenaltyMs).toBe(4000);
    expect(engine.lives).toBe(0);
    expect(engine.wrong).toBe(1);
    expect(engine.combo).toBe(0);
    expect(engine.score).toBeGreaterThan(0); // 分数不被扣减
    expect(engine.phase).toBe(PHASE.FEEDBACK);
    // t=1800：剩余 = 60000 - 1800 - 4000 = 54200，比点错前（58700）少了 4000 + 500
    expect(before).toBe(58700);
    expect(engine.getTimeLeftMs(clock.now())).toBe(54200);

    // 反馈期间连点无效
    const wrongRes = engine.selectCell(engine.board.targetIndex, clock.now());
    expect(wrongRes.result).toBe('ignored');
    expect(engine.wrong).toBe(1);
    expect(engine.penaltyTotalMs).toBe(4000);
    expect(engine.score).toBeGreaterThan(0);

    advanceTick(engine, clock, TIMING.WRONG_FEEDBACK_MS);
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.level).toBe(2);
    expect(engine.board.targetIndex).toBeGreaterThanOrEqual(0);

    const wrongEvent = events.find((e) => e.name === 'wrong');
    expect(wrongEvent.payload.timePenaltyMs).toBe(4000);
    expect(wrongEvent.payload.livesLost).toBe(0);
  });

  it('时间自然归零：结束原因 time，且不会提前结束', () => {
    const { engine, clock } = createTestEngine(timeAttackMode);
    engine.start();
    advanceTick(engine, clock, 59999);
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.getTimeLeftMs(clock.now())).toBe(1);
    advanceTick(engine, clock, 1);
    expect(engine.phase).toBe(PHASE.OVER);
    expect(engine.endedSession.reason).toBe(OVER_REASON.TIME);
    expect(engine.endedSession.modeId).toBe('timeAttack');
    expect(engine.endedSession.durationMs).toBe(60000);
    expect(engine.endedSession.elapsedMs).toBe(60000);
    expect(engine.endedSession.cleared).toBe(false);
  });

  it('归零瞬间的点击按超时处理，不会额外得分', () => {
    const { engine, clock } = createTestEngine(timeAttackMode);
    engine.start();
    clock.advance(60000);
    const res = engine.selectCell(engine.board.targetIndex, clock.now());
    expect(res.result).toBe('ignored');
    expect(res.reason).toBe('time-up');
    expect(engine.phase).toBe(PHASE.OVER);
    expect(engine.score).toBe(0);
    expect(engine.correct).toBe(0);
    expect(engine.endedSession.reason).toBe(OVER_REASON.TIME);
  });

  it('错误惩罚会累加：每次点错扣 4 秒，累计惩罚加上已用时间达到 60 秒即结束', () => {
    const { engine, clock, events } = createTestEngine(timeAttackMode);
    engine.start();
    let taps = 0;
    for (let i = 0; i < 20 && engine.phase !== PHASE.OVER; i++) {
      const res = tapWrong(engine, clock, { waitMs: 300 });
      if (res?.result === 'wrong') taps += 1;
      clock.advance(TIMING.WRONG_FEEDBACK_MS);
      engine.tick(clock.now());
    }
    // 每次循环消耗 300 + 280 = 580ms；第 14 次点错时：14×4000 + 13×580 + 300 = 63840ms ≥ 60000ms
    expect(engine.phase).toBe(PHASE.OVER);
    expect(taps).toBe(14);
    expect(engine.wrong).toBe(14);
    expect(engine.penaltyTotalMs).toBe(56000);
    expect(engine.endedSession.reason).toBe(OVER_REASON.TIME);
    // 第 14 次点错发生在 7840ms，经过 280ms 反馈锁定后结算：8120ms，段位/用时包含反馈时间
    expect(engine.endedSession.elapsedMs).toBe(8120);
    expect(engine.endedSession.elapsedMs + engine.penaltyTotalMs).toBeGreaterThanOrEqual(60000);
    expect(engine.score).toBe(0);
    expect(events.filter((e) => e.name === 'over')).toHaveLength(1);
    expect(events.filter((e) => e.name === 'wrong')).toHaveLength(14);
    // 结束后再多点几次也不会继续扣时间或触发事件
    for (let i = 0; i < 3; i++) expect(engine.selectCell(0, clock.now()).result).toBe('ignored');
    expect(engine.wrong).toBe(14);
  });

  it('答错惩罚不会把剩余时间变成负数', () => {
    const { engine, clock } = createTestEngine(timeAttackMode);
    engine.start();
    advanceTick(engine, clock, 58000);
    clock.advance(100);
    engine.tick(clock.now());
    const res = engine.selectCell((engine.board.targetIndex + 1) % engine.board.cellCount, clock.now());
    expect(res.result).toBe('wrong');
    expect(engine.getTimeLeftMs(clock.now())).toBe(0);
    advanceTick(engine, clock, TIMING.WRONG_FEEDBACK_MS);
    expect(engine.phase).toBe(PHASE.OVER);
    expect(engine.endedSession.reason).toBe(OVER_REASON.TIME);
  });

  it('正确得分与连击：连续 5 题分数递增且模式倍率生效', () => {
    const { engine, clock } = createTestEngine(timeAttackMode, { seed: 'time-score' });
    engine.start();
    let prev = 0;
    for (let i = 0; i < 5; i++) {
      const res = passLevel(engine, clock, 600);
      expect(res.result).toBe('correct');
      expect(engine.score).toBeGreaterThan(prev);
      prev = engine.score;
    }
    expect(engine.level).toBe(6);
    // 每 2 关 +1：第 6 关 = 3 + floor(5/2) = 5×5
    expect(engine.board.gridSize).toBe(5);
    expect(engine.board.cellCount).toBe(25);
    expect(engine.bestCombo).toBe(5);
    const snap = engine.getSnapshot(clock.now());
    expect(snap.avgReactionMs).toBe(600);
    expect(snap.correct).toBe(5);
    expect(snap.levelsCleared).toBe(5);
  });
});
