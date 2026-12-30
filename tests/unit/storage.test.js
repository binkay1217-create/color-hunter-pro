import { describe, it, expect, vi } from 'vitest';
import { MemoryStorage, StorageManager, normalizeData, detectLocalStorage } from '../../src/storage/StorageManager.js';
import { createDefaultData, DEFAULT_SETTINGS, SCHEMA_VERSION } from '../../src/storage/defaults.js';
import { ProgressService } from '../../src/services/ProgressService.js';

function makeSession(overrides = {}) {
  return {
    modeId: 'classic',
    seed: 'seed',
    dateKey: null,
    reason: 'lives',
    cleared: false,
    score: 800,
    level: 4,
    levelsCleared: 3,
    correct: 3,
    wrong: 3,
    timeouts: 0,
    bestCombo: 3,
    lives: 0,
    maxLives: 3,
    avgReactionMs: 600,
    elapsedMs: 5000,
    durationMs: 5000,
    ...overrides,
  };
}

describe('存档默认结构与规整', () => {
  it('默认数据包含设置、四种模式纪录、每日记录、累计数据、成就与元信息', () => {
    const d = createDefaultData(1000);
    expect(d.version).toBe(SCHEMA_VERSION);
    expect(d.settings).toEqual(DEFAULT_SETTINGS);
    expect(Object.keys(d.records).sort()).toEqual(['classic', 'extreme', 'survival', 'timeAttack']);
    for (const rec of Object.values(d.records)) {
      expect(rec).toEqual({ games: 0, bestScore: 0, bestLevel: 0, bestCombo: 0, bestAvgReactionMs: 0, totalCorrect: 0, totalWrong: 0, totalTimeMs: 0 });
    }
    expect(d.daily).toEqual({});
    expect(d.totals).toEqual({ games: 0, dailyGames: 0, correct: 0, wrong: 0, timeouts: 0, score: 0, timePlayedMs: 0 });
    expect(d.achievements).toEqual({});
    expect(d.meta.createdAt).toBe(1000);
  });

  it('normalizeData 对空值/非对象返回完整默认结构', () => {
    for (const raw of [null, undefined, 'abc', 42, [], true]) {
      const d = normalizeData(raw, 123);
      expect(d.version).toBe(SCHEMA_VERSION);
      expect(d.meta.createdAt).toBe(123);
      expect(d.settings.sound).toBe(true);
      expect(d.records.classic.games).toBe(0);
    }
  });

  it('normalizeData 修复负值、NaN、错误类型与非法主题，同时保留合法字段', () => {
    const raw = {
      version: 0,
      settings: { sound: false, music: 'yes', vibrate: 0, animations: false, theme: 'hacker' },
      records: {
        classic: { games: -5, bestScore: '1200', bestLevel: 9.8, bestCombo: null, bestAvgReactionMs: -1, totalCorrect: 12, totalWrong: 'x' },
        unknownMode: { games: 99 },
      },
      daily: {
        '2026-12-30': { bestScore: 900, bestLevel: 7, bestCombo: 6, attempts: 2.7, cleared: 1, lastPlayedAt: 100 },
        'not-a-date': { bestScore: 9999 },
        '2026-12-29': 'garbage',
      },
      totals: { games: 3, correct: 10, score: -50 },
      achievements: { first_clear: { unlockedAt: 555 }, combo_5: true, bad: 'nope' },
      meta: { lastPlayedAt: -10 },
      extraUnknownField: { keep: true },
    };
    const d = normalizeData(raw, 777);
    expect(d.settings).toEqual({ sound: false, music: false, vibrate: true, animations: false, theme: 'neon' });
    expect(d.records.classic).toEqual({
      games: 0,
      bestScore: 1200,
      bestLevel: 9,
      bestCombo: 0,
      bestAvgReactionMs: 0,
      totalCorrect: 12,
      totalWrong: 0,
      totalTimeMs: 0,
    });
    expect(d.records.unknownMode).toBeUndefined();
    expect(Object.keys(d.daily).sort()).toEqual(['2026-12-29', '2026-12-30']);
    expect(d.daily['2026-12-30']).toEqual({
      bestScore: 900,
      bestLevel: 7,
      bestCombo: 6,
      bestAvgReactionMs: 0,
      correct: 0,
      wrong: 0,
      cleared: true,
      attempts: 2,
      lastPlayedAt: 100,
    });
    expect(d.daily['2026-12-29'].bestScore).toBe(0);
    expect(d.totals).toEqual({ games: 3, dailyGames: 0, correct: 10, wrong: 0, timeouts: 0, score: 0, timePlayedMs: 0 });
    expect(d.achievements).toEqual({ first_clear: { unlockedAt: 555 }, combo_5: { unlockedAt: 0 } });
    expect(d.meta).toEqual({ createdAt: 777, lastPlayedAt: 0 });
  });
});

describe('StorageManager 读写、降级与恢复', () => {
  it('首次使用写入默认数据，可正常保存设置并在“重新打开”后恢复', () => {
    const backing = new MemoryStorage();
    const s1 = new StorageManager({ storage: backing, now: () => 1000 });
    expect(s1.persistent).toBe(true);
    expect(s1.data.settings.sound).toBe(true);
    expect(s1.getData().meta.createdAt).toBe(1000);

    expect(s1.setSetting('sound', false)).toBe(true);
    expect(s1.setSetting('music', true)).toBe(true);
    expect(s1.setSetting('theme', 'violet')).toBe(true);
    expect(s1.setSetting('vibrate', false)).toBe(true);
    expect(s1.setSetting('animations', false)).toBe(true);

    // 模拟刷新页面：新的管理器读取同一份底层存储
    const s2 = new StorageManager({ storage: backing, now: () => 2000 });
    expect(s2.getSettings()).toEqual({ sound: false, music: true, vibrate: false, animations: false, theme: 'violet' });
    expect(s2.loadedFromCorrupt).toBe(false);
  });

  it('拒绝非法设置键、类型与主题，不污染存档', () => {
    const s = new StorageManager({ storage: new MemoryStorage() });
    expect(s.setSetting('hack', true)).toBe(false);
    expect(s.setSetting('sound', 'false')).toBe(false);
    expect(s.setSetting('theme', 'rainbow')).toBe(false);
    expect(s.getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('localStorage 不可用或写入抛错时自动降级为内存存储，游戏仍可运行', () => {
    const throwing = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('quota');
      },
      removeItem() {
        throw new Error('denied');
      },
    };
    const s = new StorageManager({ storage: throwing });
    expect(s.persistent).toBe(true); // 注入对象存在，但读写失败会被安全吞掉
    s.setSetting('sound', false);
    expect(s.getSettings().sound).toBe(false);
    expect(s.loadedFromCorrupt).toBe(false);

    const none = new StorageManager({ storage: null });
    expect(none.persistent).toBe(false);
    none.setSetting('theme', 'emerald');
    expect(none.getSettings().theme).toBe('emerald');
    expect(none.getData().records.classic.games).toBe(0);
  });

  it('Node 环境无 window 时 detectLocalStorage 返回 null', () => {
    expect(detectLocalStorage()).toBeNull();
  });

  it('损坏的 JSON：自动备份原文、重置为默认数据，不抛出异常', () => {
    const backing = new MemoryStorage();
    backing.setItem('color-hunter-pro:v1', '{not valid json!!');
    const s = new StorageManager({ storage: backing, now: () => 999 });
    expect(s.loadedFromCorrupt).toBe(true);
    expect(s.data).toEqual(createDefaultData(999));
    // 原始损坏内容已备份
    expect(backing.getItem('color-hunter-pro:v1:corrupt:999')).toBe('{not valid json!!');
    // 新数据已写回，后续可正常使用
    expect(s.setSetting('sound', false)).toBe(true);
    const s2 = new StorageManager({ storage: backing });
    expect(s2.loadedFromCorrupt).toBe(false);
    expect(s2.getSettings().sound).toBe(false);
  });

  it('resetAll 清空全部记录与设置，并同步到底层存储', () => {
    const backing = new MemoryStorage();
    const s = new StorageManager({ storage: backing, now: () => 100 });
    const progress = new ProgressService(s, () => 500);
    progress.recordGame(makeSession());
    s.setSetting('theme', 'violet');
    expect(s.getData().records.classic.games).toBe(1);
    expect(s.resetAll()).toBe(true);
    expect(s.getData()).toEqual(createDefaultData(100));
    const s2 = new StorageManager({ storage: backing });
    expect(s2.getData().records.classic.games).toBe(0);
    expect(s2.getSettings().theme).toBe('neon');
    expect(Object.keys(s2.getData().achievements)).toHaveLength(0);
  });

  it('成绩与每日记录在“刷新页面”后完整保留', () => {
    const backing = new MemoryStorage();
    const s1 = new StorageManager({ storage: backing, now: () => 100 });
    const p1 = new ProgressService(s1, () => 1000);
    p1.recordGame(makeSession({ modeId: 'classic', score: 1500, levelsCleared: 6, correct: 6, wrong: 3, bestCombo: 5, avgReactionMs: 700 }));
    p1.recordGame(
      makeSession({ modeId: 'daily', dateKey: '2026-12-30', score: 2200, levelsCleared: 12, correct: 12, wrong: 2, bestCombo: 9, avgReactionMs: 800, cleared: true, reason: 'cleared' }),
    );

    const s2 = new StorageManager({ storage: backing, now: () => 2000 });
    const p2 = new ProgressService(s2, () => 3000);
    expect(s2.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(s2.getData().records.classic).toMatchObject({ games: 1, bestScore: 1500, bestLevel: 6, bestCombo: 5, bestAvgReactionMs: 700 });
    expect(s2.getData().daily['2026-12-30']).toMatchObject({
      bestScore: 2200,
      bestLevel: 12,
      bestCombo: 9,
      bestAvgReactionMs: 800,
      correct: 12,
      wrong: 2,
      cleared: true,
      attempts: 1,
      lastPlayedAt: 1000,
    });
    expect(s2.getData().totals.games).toBe(2);
    expect(s2.getData().totals.score).toBe(3700);
    expect(p2.getHomeSummary().bestScore).toBe(2200);
    expect(Object.keys(s2.getData().achievements).length).toBeGreaterThan(0);
  });
});
