import { describe, it, expect } from 'vitest';
import { classicMode } from '../../src/modes/index.js';
import { ScoreManager } from '../../src/core/ScoreManager.js';
import { TIMING, PHASE, OVER_REASON } from '../../src/core/constants.js';
import { createTestEngine, createClock, advanceTick, solveCurrent, tapWrong, passLevel, boardSignature } from './engineHelpers.js';

describe('GameEngine · 经典模式', () => {
  it('开局状态：第 1 关 3×3、3 条生命、0 分、无倒计时', () => {
    const { engine } = createTestEngine(classicMode);
    expect(engine.phase).toBe(PHASE.IDLE);
    expect(engine.start()).toBe(true);
    expect(engine.start()).toBe(false); // 不可重复开局
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.level).toBe(1);
    expect(engine.lives).toBe(3);
    expect(engine.maxLives).toBe(3);
    expect(engine.score).toBe(0);
    expect(engine.combo).toBe(0);
    expect(engine.board.gridSize).toBe(3);
    expect(engine.board.cellCount).toBe(9);
    expect(engine.board.targetIndex).toBeGreaterThanOrEqual(0);
    expect(engine.board.targetIndex).toBeLessThan(9);
    expect(engine.getTimeLeftMs()).toBeNull();
    expect(engine.hasLives).toBe(true);
    expect(engine.hasOverallTimer).toBe(false);
    expect(engine.hasLevelTimer).toBe(false);
  });

  it('答对：加分、连击 +1、进入锁定；锁定期间连点无效，锁定结束后才进入下一关', () => {
    const { engine, clock } = createTestEngine(classicMode);
    engine.start();
    clock.advance(500);
    engine.tick(clock.now());
    const target = engine.board.targetIndex;
    const result = engine.selectCell(target, clock.now());
    expect(result.result).toBe('correct');
    expect(result.reactionMs).toBe(500);
    expect(result.combo).toBe(1);
    const expected = ScoreManager.calculateCorrect({ level: 1, comboStreak: 1, reactionMs: 500, modeMultiplier: 1 });
    expect(result.gained).toBe(expected.gained);
    expect(engine.score).toBe(expected.gained);
    expect(engine.correct).toBe(1);
    expect(engine.combo).toBe(1);
    expect(engine.bestCombo).toBe(1);
    expect(engine.phase).toBe(PHASE.TRANSITION);
    expect(engine.level).toBe(1); // 锁定结束前关卡不变

    // 动画期间连点 5 次：全部忽略，不重复计分/升级
    for (let i = 0; i < 5; i++) {
      const again = engine.selectCell(target, clock.now());
      expect(again).toEqual({ result: 'ignored', reason: PHASE.TRANSITION });
    }
    expect(engine.score).toBe(expected.gained);
    expect(engine.correct).toBe(1);
    expect(engine.level).toBe(1);

    // 锁定未结束（仅过 259ms）仍不升级
    advanceTick(engine, clock, TIMING.CORRECT_TRANSITION_MS - 1);
    expect(engine.phase).toBe(PHASE.TRANSITION);
    expect(engine.level).toBe(1);

    // 到达锁定结束时间：进入第 2 关，网格升为 4×4
    advanceTick(engine, clock, 1);
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.level).toBe(2);
    expect(engine.board.level).toBe(2);
    expect(engine.board.gridSize).toBe(4);
    expect(engine.board.cellCount).toBe(16);
    expect(engine.correct).toBe(1); // 通过关卡数
  });

  it('反应时间从题目可操作的那一刻开始计算，跨关重新计时', () => {
    const { engine, clock } = createTestEngine(classicMode);
    engine.start();
    clock.advance(700);
    engine.tick(clock.now());
    expect(engine.selectCell(engine.board.targetIndex, clock.now()).reactionMs).toBe(700);
    clock.advance(300); // 锁定结束于 960，实际 tick 在 1000
    engine.tick(clock.now());
    expect(engine.phase).toBe(PHASE.PLAYING);
    clock.advance(250);
    engine.tick(clock.now());
    const second = engine.selectCell(engine.board.targetIndex, clock.now());
    expect(second.reactionMs).toBe(250);
    expect(engine.getSnapshot(clock.now()).avgReactionMs).toBe(Math.round((700 + 250) / 2));
  });

  it('答错：扣 1 条生命、清空连击、不加分；错误反馈期间连点无效', () => {
    const { engine, clock } = createTestEngine(classicMode);
    engine.start();
    // 先答对一题建立连击
    passLevel(engine, clock, 500);
    expect(engine.combo).toBe(1);
    advanceTick(engine, clock, 400);
    const scoreBefore = engine.score;
    const wrongIndex = (engine.board.targetIndex + 1) % engine.board.cellCount;
    const res = engine.selectCell(wrongIndex, clock.now());
    expect(res.result).toBe('wrong');
    expect(res.livesLost).toBe(1);
    expect(res.lives).toBe(2);
    expect(engine.lives).toBe(2);
    expect(engine.wrong).toBe(1);
    expect(engine.combo).toBe(0);
    expect(engine.score).toBe(scoreBefore);
    expect(engine.phase).toBe(PHASE.FEEDBACK);
    expect(engine.level).toBe(2);

    // 反馈期间重复点击同一格与正确格都无效
    expect(engine.selectCell(wrongIndex, clock.now()).result).toBe('ignored');
    expect(engine.selectCell(engine.board.targetIndex, clock.now()).result).toBe('ignored');
    expect(engine.lives).toBe(2);
    expect(engine.wrong).toBe(1);
    expect(engine.correct).toBe(1);

    advanceTick(engine, clock, TIMING.WRONG_FEEDBACK_MS);
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.level).toBe(2);
    expect(engine.board.targetIndex).toBeGreaterThanOrEqual(0);
  });

  it('答错后连击从 0 重新开始，连击倍率随之重置', () => {
    const { engine, clock } = createTestEngine(classicMode);
    engine.start();
    passLevel(engine, clock, 500);
    passLevel(engine, clock, 500);
    expect(engine.combo).toBe(2);
    const before = engine.combo;
    advanceTick(engine, clock, 400);
    engine.selectCell((engine.board.targetIndex + 1) % engine.board.cellCount, clock.now());
    expect(before).toBe(2);
    expect(engine.combo).toBe(0);
    advanceTick(engine, clock, 300);
    const res = solveCurrent(engine, clock, 400);
    expect(res.result).toBe('correct');
    expect(engine.combo).toBe(1);
    expect(res.breakdown.comboMultiplier).toBe(1);
  });

  it('生命归零后本局结束：只触发一次 over，之后所有点击被忽略', () => {
    const { engine, clock, events } = createTestEngine(classicMode);
    engine.start();
    for (let i = 0; i < 3; i++) {
      advanceTick(engine, clock, 400);
      expect(engine.phase).toBe(PHASE.PLAYING);
      const res = engine.selectCell((engine.board.targetIndex + 1) % engine.board.cellCount, clock.now());
      expect(res.result).toBe('wrong');
      expect(engine.lives).toBe(2 - i);
      advanceTick(engine, clock, TIMING.WRONG_FEEDBACK_MS);
    }
    expect(engine.phase).toBe(PHASE.OVER);
    expect(engine.lives).toBe(0);
    expect(engine.endedSession).not.toBeNull();
    expect(engine.endedSession.reason).toBe(OVER_REASON.LIVES);
    expect(engine.endedSession.wrong).toBe(3);
    expect(engine.endedSession.correct).toBe(0);
    expect(engine.endedSession.score).toBe(0);
    expect(engine.endedSession.levelsCleared).toBe(0);
    expect(events.filter((e) => e.name === 'over')).toHaveLength(1);

    // 结束后继续点击：不计分、不扣命、不再触发 over
    const snapshot = { score: engine.score, lives: engine.lives, wrong: engine.wrong };
    for (let i = 0; i < 5; i++) {
      expect(engine.selectCell(engine.board.targetIndex, clock.now()).result).toBe('ignored');
      expect(engine.selectCell(0, clock.now()).result).toBe('ignored');
    }
    advanceTick(engine, clock, 5000);
    expect(engine.score).toBe(snapshot.score);
    expect(engine.lives).toBe(snapshot.lives);
    expect(engine.wrong).toBe(snapshot.wrong);
    expect(events.filter((e) => e.name === 'over')).toHaveLength(1);
    expect(engine.lives).toBeGreaterThanOrEqual(0);
  });

  it('事件顺序与次数正确：start → correct → level → wrong → over', () => {
    const { engine, clock, events } = createTestEngine(classicMode);
    engine.start();
    passLevel(engine, clock, 500); // correct, level(2)
    passLevel(engine, clock, 500); // correct, level(3)
    for (let i = 0; i < 3; i++) {
      advanceTick(engine, clock, 400);
      engine.selectCell((engine.board.targetIndex + 1) % engine.board.cellCount, clock.now());
      advanceTick(engine, clock, 300);
    }
    expect(events.map((e) => e.name)).toEqual(['start', 'correct', 'level', 'correct', 'level', 'wrong', 'wrong', 'wrong', 'over']);
    expect(events.filter((e) => e.name === 'over')).toHaveLength(1);
    expect(events.at(-1).payload.reason).toBe('lives');
  });

  it('暂停时时间冻结：暂停再久也不会误触发任何状态变化；恢复后继续', () => {
    const { engine, clock } = createTestEngine(classicMode);
    engine.start();
    clock.advance(1000);
    engine.tick(clock.now());
    expect(engine.pause(clock.now())).toBe(true);
    expect(engine.pause(clock.now())).toBe(false);
    for (let i = 0; i < 5; i++) {
      clock.advance(60_000);
      engine.tick(clock.now());
    }
    expect(engine.phase).toBe(PHASE.PLAYING);
    // 暂停期间点击被忽略
    expect(engine.selectCell(engine.board.targetIndex, clock.now())).toEqual({ result: 'ignored', reason: 'paused' });
    expect(engine.resume(clock.now())).toBe(true);
    expect(engine.resume(clock.now())).toBe(false);
    clock.advance(500);
    engine.tick(clock.now());
    const res = engine.selectCell(engine.board.targetIndex, clock.now());
    expect(res.result).toBe('correct');
    // 活跃时间 = 1000（暂停前） + 500（恢复后） = 1500ms
    expect(res.reactionMs).toBe(1500);
  });

  it('过渡动画期间暂停：锁定不会在暂停中结束，恢复后才进入下一关', () => {
    const { engine, clock } = createTestEngine(classicMode);
    engine.start();
    advanceTick(engine, clock, 300);
    engine.selectCell(engine.board.targetIndex, clock.now());
    expect(engine.phase).toBe(PHASE.TRANSITION);
    clock.advance(100);
    engine.pause(clock.now());
    clock.advance(10_000);
    engine.tick(clock.now());
    expect(engine.phase).toBe(PHASE.TRANSITION);
    expect(engine.level).toBe(1);
    engine.resume(clock.now());
    // 剩余锁定 160ms
    advanceTick(engine, clock, 159);
    expect(engine.phase).toBe(PHASE.TRANSITION);
    advanceTick(engine, clock, 1);
    expect(engine.phase).toBe(PHASE.PLAYING);
    expect(engine.level).toBe(2);
  });

  it('连续通过 15 关：网格按 3→10 递增后封顶、分数递增、连击累积', () => {
    const { engine, clock } = createTestEngine(classicMode, { seed: 'long-run' });
    engine.start();
    const expectedGrids = [3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10, 10, 10, 10, 10];
    let prevScore = -1;
    const signatures = new Set();
    for (let i = 0; i < 15; i++) {
      expect(engine.level).toBe(i + 1);
      expect(engine.board.gridSize).toBe(expectedGrids[i]);
      expect(engine.phase).toBe(PHASE.PLAYING);
      expect(engine.board.actualDelta).toBeGreaterThanOrEqual(0.0419);
      signatures.add(boardSignature(engine.board));
      const res = passLevel(engine, clock, 450);
      expect(res.result).toBe('correct');
      expect(engine.score).toBeGreaterThan(prevScore);
      prevScore = engine.score;
    }
    expect(engine.level).toBe(16);
    expect(engine.correct).toBe(15);
    expect(engine.combo).toBe(15);
    expect(engine.bestCombo).toBe(15);
    expect(engine.lives).toBe(3);
    expect(engine.wrong).toBe(0);
    expect(signatures.size).toBe(15);
    const snap = engine.getSnapshot(clock.now());
    expect(snap.levelsCleared).toBe(15);
    expect(snap.avgReactionMs).toBe(450);
  });

  it('越界/非法格子下标被忽略', () => {
    const { engine, clock } = createTestEngine(classicMode);
    engine.start();
    clock.advance(300);
    expect(engine.selectCell(-1, clock.now()).result).toBe('ignored');
    expect(engine.selectCell(9, clock.now()).result).toBe('ignored');
    expect(engine.selectCell(1.5, clock.now()).result).toBe('ignored');
    expect(engine.selectCell('3', clock.now()).result).toBe('ignored');
    expect(engine.correct + engine.wrong).toBe(0);
    expect(engine.phase).toBe(PHASE.PLAYING);
  });

  it('abort 直接终止且不产生结算数据/over 事件', () => {
    const { engine, events } = createTestEngine(classicMode);
    engine.start();
    engine.abort();
    expect(engine.phase).toBe(PHASE.OVER);
    expect(engine.endedSession).toBeNull();
    expect(events.filter((e) => e.name === 'over')).toHaveLength(0);
    expect(engine.selectCell(0).result).toBe('ignored');
  });

  it('未开局（IDLE）时 tick/点击无效', () => {
    const { engine, clock } = createTestEngine(classicMode);
    engine.tick(clock.advance(10_000));
    expect(engine.phase).toBe(PHASE.IDLE);
    expect(engine.selectCell(0, clock.now()).result).toBe('ignored');
    expect(engine.pause(clock.now())).toBe(false);
  });

  it('快照字段完整，供 UI 直接渲染', () => {
    const clock = createClock(0);
    const { engine } = createTestEngine(classicMode);
    engine.start();
    clock.advance(300);
    engine.tick(clock.now());
    const snap = engine.getSnapshot(clock.now());
    expect(snap).toMatchObject({
      modeId: 'classic',
      phase: 'playing',
      paused: false,
      level: 1,
      levelsCleared: 0,
      lives: 3,
      maxLives: 3,
      hasLives: true,
      score: 0,
      combo: 0,
      bestCombo: 0,
      correct: 0,
      wrong: 0,
      timeouts: 0,
      avgReactionMs: 0,
      timeLeftMs: null,
      hasOverallTimer: false,
      hasLevelTimer: false,
      totalLevels: null,
    });
    expect(snap.board).toBe(engine.board);
  });
});
