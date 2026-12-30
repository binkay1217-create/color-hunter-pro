import { STORAGE_KEY } from '../core/constants.js';
import { clamp } from '../utils/math.js';
import {
  DEFAULT_SETTINGS,
  SCHEMA_VERSION,
  THEMES,
  createDefaultData,
  createEmptyDailyEntry,
  createEmptyRecord,
} from './defaults.js';

const THEME_IDS = new Set(THEMES.map((t) => t.id));
const RECORD_KEYS = ['classic', 'timeAttack', 'survival', 'extreme'];

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function bool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

/** 检测可用的 localStorage；不可用时返回 null（由内存存储降级） */
export function detectLocalStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const probe = '__chp_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

/** 供测试与降级使用的内存存储 */
export class MemoryStorage {
  constructor() {
    this._map = new Map();
  }
  getItem(key) {
    return this._map.has(key) ? this._map.get(key) : null;
  }
  setItem(key, value) {
    this._map.set(key, String(value));
  }
  removeItem(key) {
    this._map.delete(key);
  }
}

/** 把任意历史/损坏数据规整为完整结构，保证旧版本升级后不丢字段 */
export function normalizeData(raw, now = 0) {
  const base = createDefaultData(now);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

  const settingsRaw = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  base.settings = {
    sound: bool(settingsRaw.sound, DEFAULT_SETTINGS.sound),
    music: bool(settingsRaw.music, DEFAULT_SETTINGS.music),
    vibrate: bool(settingsRaw.vibrate, DEFAULT_SETTINGS.vibrate),
    animations: bool(settingsRaw.animations, DEFAULT_SETTINGS.animations),
    theme: THEME_IDS.has(settingsRaw.theme) ? settingsRaw.theme : DEFAULT_SETTINGS.theme,
  };

  const recordsRaw = raw.records && typeof raw.records === 'object' ? raw.records : {};
  for (const key of RECORD_KEYS) {
    const r = recordsRaw[key] && typeof recordsRaw[key] === 'object' ? recordsRaw[key] : {};
    base.records[key] = {
      ...createEmptyRecord(),
      games: Math.floor(num(r.games)),
      bestScore: Math.floor(num(r.bestScore)),
      bestLevel: Math.floor(num(r.bestLevel)),
      bestCombo: Math.floor(num(r.bestCombo)),
      bestAvgReactionMs: Math.floor(num(r.bestAvgReactionMs)),
      totalCorrect: Math.floor(num(r.totalCorrect)),
      totalWrong: Math.floor(num(r.totalWrong)),
      totalTimeMs: Math.floor(num(r.totalTimeMs)),
    };
  }

  const dailyRaw = raw.daily && typeof raw.daily === 'object' ? raw.daily : {};
  for (const dateKey of Object.keys(dailyRaw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    const d = dailyRaw[dateKey] && typeof dailyRaw[dateKey] === 'object' ? dailyRaw[dateKey] : {};
    base.daily[dateKey] = {
      ...createEmptyDailyEntry(),
      bestScore: Math.floor(num(d.bestScore)),
      bestLevel: Math.floor(num(d.bestLevel)),
      bestCombo: Math.floor(num(d.bestCombo)),
      bestAvgReactionMs: Math.floor(num(d.bestAvgReactionMs)),
      correct: Math.floor(num(d.correct)),
      wrong: Math.floor(num(d.wrong)),
      cleared: Boolean(d.cleared),
      attempts: Math.floor(num(d.attempts)),
      lastPlayedAt: Math.floor(num(d.lastPlayedAt)),
    };
  }

  const totalsRaw = raw.totals && typeof raw.totals === 'object' ? raw.totals : {};
  base.totals = {
    games: Math.floor(num(totalsRaw.games)),
    dailyGames: Math.floor(num(totalsRaw.dailyGames)),
    correct: Math.floor(num(totalsRaw.correct)),
    wrong: Math.floor(num(totalsRaw.wrong)),
    timeouts: Math.floor(num(totalsRaw.timeouts)),
    score: Math.floor(num(totalsRaw.score)),
    timePlayedMs: Math.floor(num(totalsRaw.timePlayedMs)),
  };

  const achRaw = raw.achievements && typeof raw.achievements === 'object' ? raw.achievements : {};
  for (const id of Object.keys(achRaw)) {
    const item = achRaw[id];
    if (item && typeof item === 'object') {
      base.achievements[id] = { unlockedAt: Math.floor(num(item.unlockedAt)) };
    } else if (item === true) {
      base.achievements[id] = { unlockedAt: 0 };
    }
  }

  const metaRaw = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
  base.meta = {
    createdAt: Math.floor(num(metaRaw.createdAt, now)),
    lastPlayedAt: Math.floor(num(metaRaw.lastPlayedAt)),
  };

  base.version = SCHEMA_VERSION;
  return base;
}

/**
 * 本地存档统一管理器。
 * - 所有读写都经过 normalizeData，损坏/旧版数据不会导致白屏；
 * - localStorage 不可用（隐私模式/WebView 限制）时自动降级为内存存储，游戏仍可运行。
 */
export class StorageManager {
  constructor({ storage, key = STORAGE_KEY, now = () => Date.now() } = {}) {
    this._now = now;
    this.key = key;
    const detected = storage === undefined ? detectLocalStorage() : storage;
    this.persistent = Boolean(detected);
    this._storage = detected || new MemoryStorage();
    this.loadedFromCorrupt = false;
    this.data = this._load();
  }

  _load() {
    let rawText = null;
    try {
      rawText = this._storage.getItem(this.key);
    } catch {
      rawText = null;
    }
    if (!rawText) return createDefaultData(this._now());

    try {
      const parsed = JSON.parse(rawText);
      return normalizeData(parsed, this._now());
    } catch {
      // 数据损坏：备份原始文本后重置，避免用户卡死在白屏
      this.loadedFromCorrupt = true;
      try {
        this._storage.setItem(`${this.key}:corrupt:${this._now()}`, rawText);
      } catch {
        /* 备份失败不影响恢复 */
      }
      const fresh = createDefaultData(this._now());
      this._write(fresh);
      return fresh;
    }
  }

  _write(data) {
    try {
      this._storage.setItem(this.key, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  save() {
    return this._write(this.data);
  }

  /** 修改并立即持久化 */
  update(mutator) {
    const result = mutator(this.data);
    this.save();
    return result;
  }

  getData() {
    return this.data;
  }

  getSettings() {
    return this.data.settings;
  }

  setSetting(key, value) {
    if (!(key in DEFAULT_SETTINGS)) return false;
    if (key === 'theme') {
      if (!THEME_IDS.has(value)) return false;
    } else if (typeof value !== 'boolean') {
      return false;
    }
    this.data.settings[key] = value;
    return this.save();
  }

  /** 清空全部本地游戏数据（保留本次会话内新数据由调用方决定） */
  resetAll() {
    this.data = createDefaultData(this._now());
    try {
      this._storage.removeItem(this.key);
    } catch {
      /* ignore */
    }
    const ok = this._write(this.data);
    return ok;
  }

  /** 调试/导出用：当前数据快照（深拷贝） */
  exportData() {
    return JSON.parse(JSON.stringify(this.data));
  }
}

export { clamp };
