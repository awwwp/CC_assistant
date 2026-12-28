import type { CalendarItem, CalendarResponse, EventCalendarItem } from "@/types/calendar";

// FullCalendar supplies local dates. UTC conversion would move local midnight
// back a day on devices east of Greenwich.
export function localDateKey(date: Date) {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear()).padStart(4, "0")}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function itemColor(item: CalendarItem) {
  return item.type === "event"
    ? item.tags[0]?.color ?? "var(--color-primary)"
    : item.tag?.color ?? "var(--color-warning)";
}

// Compare the existing wall-clock dates as returned. A missing end denotes
// a single occurrence. Midnight belongs to the following day, outside [start, end).
function lastDay(item: EventCalendarItem) {
  const start = item.start_at.slice(0, 10);
  const end = item.end_at;
  if (!end || end.slice(0, 10) <= start) return start;
  const day = new Date(end.slice(0, 10) + "T00:00:00Z");
  if (/^00:00(?::00(?:\.0+)?)?(?:Z|[+-]\d\d:\d\d)?$/.test(end.slice(11))) {
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return day.toISOString().slice(0, 10);
}

function sortKey(item: CalendarItem, date: string) {
  if (item.type === "task") return item.time_of_day?.slice(0, 5) ?? "";
  return item.is_all_day || item.start_at.slice(0, 10) < date ? "" : item.start_at.slice(11, 16);
}

// The API places each span only once, sometimes under the first visible day.
// Keep that single span for the grid and index its visible days for the agenda.
export function monthAgenda(days: CalendarResponse["days"], start: string, end: string) {
  const items: CalendarItem[] = [];
  const byDay: CalendarResponse["days"] = {};
  const seen = new Set<number>();
  for (const item of Object.values(days).flat()) {
    if (item.type === "task") {
      (byDay[item.occurrence_date] ??= []).push(item);
    } else {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const from = item.start_at.slice(0, 10);
      const through = lastDay(item);
      if (from > end || through < start) continue;
      const first = Date.parse(from < start ? start : from);
      const stop = Date.parse(through > end ? end : through);
      // Compare UTC day numbers so stepping beyond 9999-12-31 still terminates.
      for (let timestamp = first; timestamp <= stop; timestamp += 86_400_000) {
        const key = new Date(timestamp).toISOString().slice(0, 10);
        (byDay[key] ??= []).push(item);
      }
    }
    items.push(item);
  }
  for (const [date, list] of Object.entries(byDay)) {
    list.sort((a, b) => sortKey(a, date).localeCompare(sortKey(b, date)));
  }
  return { items, byDay };
}
