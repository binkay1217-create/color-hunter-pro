import { MODE_IDS } from '../core/constants.js';
import { classicMode } from './classic.js';
import { timeAttackMode } from './timeAttack.js';
import { survivalMode } from './survival.js';
import { extremeMode } from './extreme.js';
import { dailyMode } from './daily.js';

export const MODES = Object.freeze({
  [MODE_IDS.CLASSIC]: classicMode,
  [MODE_IDS.TIME_ATTACK]: timeAttackMode,
  [MODE_IDS.SURVIVAL]: survivalMode,
  [MODE_IDS.EXTREME]: extremeMode,
  [MODE_IDS.DAILY]: dailyMode,
});

export const PLAYABLE_MODES = Object.freeze([
  classicMode,
  timeAttackMode,
  survivalMode,
  extremeMode,
]);

export const ALL_MODES = Object.freeze([
  classicMode,
  timeAttackMode,
  survivalMode,
  extremeMode,
  dailyMode,
]);

export function getMode(id) {
  const mode = MODES[id];
  if (!mode) throw new Error(`Unknown mode: ${id}`);
  return mode;
}

export {
  classicMode,
  timeAttackMode,
  survivalMode,
  extremeMode,
  dailyMode,
};
export { progressiveGrid, decayDelta, decayTime, canUse12ForViewport, GRID_SERIES } from './helpers.js';
export { DAILY_GRID_SEQUENCE, DAILY_TOTAL_LEVELS } from './daily.js';
