import { GameEngine } from '../../src/core/GameEngine.js';

/** 可控时钟：让引擎测试完全不依赖真实时间 */
export function createClock(start = 0) {
  const clock = {
    t: start,
    now: () => clock.t,
    advance(ms) {
      clock.t += ms;
      return clock.t;
    },
    set(value) {
      clock.t = value;
      return clock.t;
    },
  };
  return clock;
}

/** 创建引擎并注入可控时钟，同时记录所有事件（按触发顺序） */
export function createTestEngine(mode, { seed = 'unit-test-seed', dateKey = null, context = {}, transitionMs, wrongFeedbackMs } = {}) {
  const clock = createClock(0);
  // 注意：用闭包读取 clock.t，保证引擎内部默认参数 this._now() 始终拿到最新时间
  const engine = new GameEngine({
    mode,
    seed,
    dateKey,
    context,
    now: () => clock.t,
    transitionMs,
    wrongFeedbackMs,
  });
  const events = [];
  const names = ['start', 'level', 'correct', 'lifeGained', 'wrong', 'timeout', 'over', 'pause', 'resume'];
  for (const name of names) {
    engine.on(name, (payload) => events.push({ name, payload }));
  }
  return { engine, clock, events };
}

/** 推进时钟并 tick 一次（用于结算锁定/倒计时） */
export function advanceTick(engine, clock, ms) {
  clock.advance(ms);
  engine.tick(clock.now());
}

/**
 * 以指定反应时间答对当前题（会先 tick 结算之前的锁定状态）。
 * 返回 selectCell 的结果；若此时不在 PLAYING 阶段则返回 null。
 */
export function solveCurrent(engine, clock, reactionMs = 500, lockMs = 300) {
  advanceTick(engine, clock, reactionMs);
  if (engine.phase !== 'playing') return null;
  const result = engine.selectCell(engine.board.targetIndex, clock.now());
  return result;
}

/** 完整通过一关：答对 + 等待锁定结束进入下一关 */
export function solveAndAdvance(engine, clock, reactionMs = 500, lockMs = 300) {
  const result = solveCurrent(engine, clock, reactionMs, lockMs);
  if (result?.result !== 'correct') return result;
  advanceTick(engine, clock, lockMs);
  return result;
}

/** 在某一格点错 */
export function tapWrong(engine, clock, { waitMs = 400, index = null } = {}) {
  advanceTick(engine, clock, waitMs);
  if (engine.phase !== 'playing') return null;
  const wrongIndex = index ?? (engine.board.targetIndex + 1) % engine.board.cellCount;
  return engine.selectCell(wrongIndex, clock.now());
}

/** 通过一关（答对并进入下一关） */
export function passLevel(engine, clock, reactionMs = 500) {
  return solveAndAdvance(engine, clock, reactionMs, 300);
}

/** 仅用于测试断言：把棋盘压缩为可比较的签名 */
export function boardSignature(board) {
  return `${board.level}|${board.gridSize}|${board.targetIndex}|${board.baseHex}|${board.oddHex}`;
}
