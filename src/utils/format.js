export function formatNumber(n) {
  const value = Number(n) || 0;
  return value.toLocaleString('en-US');
}

export function formatScore(n) {
  return formatNumber(Math.max(0, Math.round(Number(n) || 0)));
}

/** 毫秒 → 秒，保留 2 位小数；无有效数据返回 '--' */
export function formatSeconds(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '--';
  return `${(ms / 1000).toFixed(2)}s`;
}

/** 毫秒 → 秒，保留 1 位小数 */
export function formatSeconds1(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '--';
  return `${(ms / 1000).toFixed(1)}s`;
}

/** 剩余时间（毫秒）→ 一位小数的秒字符串，最小 0.0 */
export function formatTimeLeft(ms) {
  const s = Math.max(0, Math.ceil((Number(ms) || 0) / 100) / 10);
  return s.toFixed(1);
}

export function formatDuration(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m <= 0) return `${s} 秒`;
  return `${m} 分 ${s} 秒`;
}

export function formatDateTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function percent(value, digits = 0) {
  return `${(Math.max(0, Math.min(1, value)) * 100).toFixed(digits)}%`;
}
