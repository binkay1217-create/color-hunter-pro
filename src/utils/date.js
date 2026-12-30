/**
 * 日期工具：每日挑战统一使用玩家设备本地日期 YYYY-MM-DD 作为种子的一部分。
 * 说明：不同时区玩家在各自“当地自然日”面对各自的题目序列；同一时区同一天序列一致。
 */
export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function getDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function formatDateCN(dateKey) {
  const [y, m, d] = String(dateKey).split('-');
  if (!y || !m || !d) return String(dateKey);
  return `${y}年${Number(m)}月${Number(d)}日`;
}

export function formatShortDate(dateKey) {
  const [, m, d] = String(dateKey).split('-');
  if (!m || !d) return String(dateKey);
  return `${Number(m)}月${Number(d)}日`;
}

export function isValidDateKey(key) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(key));
}
