export const APP_NAME = '找色差 PRO';
export const APP_NAME_EN = 'COLOR HUNTER PRO';
export const APP_VERSION = '1.0.0';
export const STORAGE_KEY = 'color-hunter-pro:v1';

export const PHASE = Object.freeze({
  IDLE: 'idle',
  PLAYING: 'playing',
  FEEDBACK: 'feedback',
  TRANSITION: 'transition',
  OVER: 'over',
});

export const OVER_REASON = Object.freeze({
  LIVES: 'lives',
  TIME: 'time',
  CLEARED: 'cleared',
  ABORT: 'abort',
});

export const MODE_IDS = Object.freeze({
  CLASSIC: 'classic',
  TIME_ATTACK: 'timeAttack',
  SURVIVAL: 'survival',
  EXTREME: 'extreme',
  DAILY: 'daily',
});

export const MODE_ORDER = [MODE_IDS.CLASSIC, MODE_IDS.TIME_ATTACK, MODE_IDS.SURVIVAL, MODE_IDS.EXTREME, MODE_IDS.DAILY];

/** 过渡与反馈锁定时长（毫秒） */
export const TIMING = Object.freeze({
  CORRECT_TRANSITION_MS: 260,
  WRONG_FEEDBACK_MS: 280,
  TIMEOUT_FEEDBACK_MS: 360,
});
