function shiftDate(key, amount) {
  const date = new Date(key + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function calendarWeekRange(dateKey, weekStartsOn = 1) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || (weekStartsOn !== 1 && weekStartsOn !== 7)) {
    throw new RangeError("A valid ISO date and week start are required.");
  }
  const date = new Date(dateKey + "T00:00:00Z");
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== dateKey) {
    throw new RangeError("A real calendar date is required.");
  }
  const weekday = date.getUTCDay();
  const offset = (weekday - (weekStartsOn === 7 ? 0 : 1) + 7) % 7;
  const start = shiftDate(dateKey, -offset);
  return { start, end: shiftDate(start, 6) };
}
