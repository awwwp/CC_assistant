import { api } from "./client";
import type { CalendarResponse } from "@/types/calendar";

// start / end are inclusive ISO dates (YYYY-MM-DD), UTC per the backend.
export async function getCalendar(
  start: string,
  end: string,
): Promise<CalendarResponse> {
  const { data } = await api.get<CalendarResponse>("/calendar", {
    params: { start, end },
  });
  return data;
}
