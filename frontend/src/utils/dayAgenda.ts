import type { CalendarItem } from "@/types/calendar";

export type AgendaPeriod = "all-day" | "morning" | "afternoon" | "evening";

export interface AgendaSection {
  key: AgendaPeriod;
  label: string;
  items: CalendarItem[];
}

// Keep the API's displayed wall clock, including for times carrying an offset.
export function agendaTime(item: CalendarItem, date: string): string {
  if (item.type === "event" && (item.is_all_day || item.start_at.slice(0, 10) < date)) return "";
  const time = item.type === "event" ? item.start_at.slice(11, 16) : item.time_of_day?.slice(0, 5);
  return time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "";
}

function periodFor(time: string): AgendaPeriod {
  if (!time) return "all-day";
  if (time < "12:00") return "morning";
  if (time < "18:00") return "afternoon";
  return "evening";
}

export function groupAgendaItems(items: readonly CalendarItem[], date: string): AgendaSection[] {
  const sections: Record<AgendaPeriod, AgendaSection> = {
    "all-day": { key: "all-day", label: "全天与跨日", items: [] },
    morning: { key: "morning", label: "上午", items: [] },
    afternoon: { key: "afternoon", label: "下午", items: [] },
    evening: { key: "evening", label: "晚上", items: [] },
  };
  for (const item of items) sections[periodFor(agendaTime(item, date))].items.push(item);
  const visible = Object.values(sections).filter(section => section.items.length > 0);
  for (const section of visible) {
    if (section.key !== "all-day") {
      section.items.sort((a, b) => agendaTime(a, date).localeCompare(agendaTime(b, date)));
    }
  }
  return visible;
}
