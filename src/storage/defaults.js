import { STORAGE_KEY } from '../core/constants.js';

export const SCHEMA_VERSION = 1;

export const DEFAULT_SETTINGS = Object.freeze({
  sound: true,
  music: false,
  vibrate: true,
  animations: true,
  theme: 'neon',
});

export const THEMES = Object.freeze([
  { id: 'neon', name: '电光蓝', color: '#3d8bff', color2: '#2fd8ff' },
  { id: 'violet', name: '星云紫', color: '#9b6bff', color2: '#e06bff' },
  { id: 'emerald', name: '量子绿', color: '#19d99a', color2: '#7dffb2' },
]);

export function createEmptyRecord() {
  return {
    games: 0,
    bestScore: 0,
    bestLevel: 0,
    bestCombo: 0,
    bestAvgReactionMs: 0,
    totalCorrect: 0,
    totalWrong: 0,
    totalTimeMs: 0,
  };
}

export function createDefaultData(now = 0) {
  return {
    version: SCHEMA_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    records: {
      classic: createEmptyRecord(),
      timeAttack: createEmptyRecord(),
      survival: createEmptyRecord(),
      extreme: createEmptyRecord(),
    },
    daily: {},
    totals: {
      games: 0,
      dailyGames: 0,
      correct: 0,
      wrong: 0,
      timeouts: 0,
      score: 0,
      timePlayedMs: 0,
    },
    achievements: {},
    meta: {
      createdAt: now,
      lastPlayedAt: 0,
    },
  };
}

export function createEmptyDailyEntry() {
  return {
    bestScore: 0,
    bestLevel: 0,
    bestCombo: 0,
    bestAvgReactionMs: 0,
    correct: 0,
    wrong: 0,
    cleared: false,
    attempts: 0,
    lastPlayedAt: 0,
  };
}

export { STORAGE_KEY };
