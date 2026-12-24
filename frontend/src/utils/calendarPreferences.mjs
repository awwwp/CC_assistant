export function calendarNow(now, timeZone) {
  if (!timeZone) return now;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(now).map((part) => [part.type, part.value]),
  );
  return [parts.year, parts.month, parts.day].join("-") + "T" +
    [parts.hour, parts.minute, parts.second].join(":");
}

export function inclusiveCalendarEnd(exclusiveEnd) {
  const lastDay = new Date(exclusiveEnd.slice(0, 10) + "T00:00:00Z");
  lastDay.setUTCDate(lastDay.getUTCDate() - 1);
  return lastDay.toISOString().slice(0, 10);
}

export function validateSettingsDraft(draft, capacityInputInvalid = false) {
  const { time_zone: timeZone, week_starts_on: weekStartsOn,
    block_minutes: blockMinutes, weekly_capacity_minutes: capacityMinutes } = draft;
  if (!timeZone.trim() || timeZone.trim().length > 100) return "time_zone";
  if (weekStartsOn !== 1 && weekStartsOn !== 7) return "week_starts_on";
  if (!Number.isInteger(blockMinutes) || blockMinutes < 1 || blockMinutes > 1440) return "block_minutes";
  if (capacityInputInvalid || (capacityMinutes !== null &&
      (!Number.isInteger(capacityMinutes) || capacityMinutes < 0 || capacityMinutes > 10080))) {
    return "weekly_capacity_minutes";
  }
  return null;
}

export function describeSettings(value) {
  return [
    ["时区", value.time_zone.trim() || "待填写"],
    ["每周起始日", value.week_starts_on === 1 ? "周一" : "周日"],
    ["默认时间块", value.block_minutes === "" ? "待填写" : value.block_minutes + " 分钟"],
    ["每周可用时间", value.weekly_capacity_minutes === null || value.weekly_capacity_minutes === ""
      ? "未设置" : value.weekly_capacity_minutes + " 分钟"],
  ];
}
