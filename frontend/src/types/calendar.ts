import type { Tag } from "./tag";

export type CalendarTaskStatus = "pending" | "completed" | "withdrawn";

export interface EventCalendarItem {
  type: "event";
  id: number;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string | null;
  is_all_day: boolean;
  tags: Tag[];
}

export interface TaskCalendarItem {
  type: "task";
  rule_id: number;
  series_id: string;
  occurrence_date: string;
  title: string;
  rrule: string;
  time_of_day: string | null;
  duration_minutes: number | null;
  category: string | null;
  tag: Tag | null;
  status: CalendarTaskStatus;
  completed_at: string | null;
  undone_at: string | null;
  notes: string | null;
  instance_id: number | null;
}

export type CalendarItem = EventCalendarItem | TaskCalendarItem;

export interface CalendarResponse {
  start: string;
  end: string;
  days: Record<string, CalendarItem[]>;
}
