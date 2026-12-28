import { describe, expect, test } from "vitest";
import { localDateKey, monthAgenda } from "@/utils/monthAgenda";

function event(id, start, end = null) {
  return { type: "event", id, title: String(id), start_at: start, end_at: end, is_all_day: false, tags: [] };
}
function task(date) {
  return { type: "task", rule_id: 2, occurrence_date: date, title: "任务", status: "pending", time_of_day: null };
}

describe("month agenda indexing", () => {
  test("stops at the maximum date accepted by the event editor", () => {
    const late = event(1, "9999-12-31T23:30:00");
    const result = monthAgenda({ "9999-12-31": [late] }, "9999-12-01", "9999-12-31");
    expect(result.byDay).toEqual({ "9999-12-31": [late] });
  });

  test("maps every visible day in a multi-day event and counts its calendar bar once", () => {
    const span = event(1, "2026-12-30T10:00:00", "2027-01-02T00:00:00");
    const result = monthAgenda({ "2026-12-30": [span, task("2026-12-30")] },
      "2026-12-28", "2027-01-03");
    expect(result.items).toHaveLength(2);
    expect(Object.keys(result.byDay)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(result.byDay["2026-12-31"]).toEqual([span]);
    expect(result.byDay["2027-01-01"]).toEqual([span]);
    expect(result.byDay["2027-01-02"]).toBeUndefined();
  });

  test("includes an earlier event entering the month but no-ended events stay on their start date", () => {
    const crossing = event(1, "2026-11-30T18:00:00", "2026-12-02T09:00:00");
    const untimed = event(2, "2026-11-29T18:00:00");
    const result = monthAgenda({ "2026-12-01": [crossing, untimed] },
      "2026-12-01", "2026-12-31");
    expect(result.byDay["2026-12-01"]).toEqual([crossing]);
    expect(result.byDay["2026-12-02"]).toEqual([crossing]);
    expect(result.items).toEqual([crossing]);
  });

  test("trims the prior day only at midnight and deduplicates events returned under multiple keys", () => {
    const midnight = event(1, "2026-12-01T23:00:00", "2026-12-02T00:00:00");
    const short = event(2, "2026-12-03T23:00:00", "2026-12-04T00:01:00");
    const result = monthAgenda({
      "2026-12-01": [midnight],
      "2026-12-02": [midnight],
      "2026-12-03": [short],
    }, "2026-12-01", "2026-12-31");
    expect(result.byDay["2026-12-02"]).toBeUndefined();
    expect(result.byDay["2026-12-03"]).toEqual([short]);
    expect(result.byDay["2026-12-04"]).toEqual([short]);
    expect(result.items).toEqual([midnight, short]);
  });
});

test("date keys follow the visible local cell date", () => {
  expect(localDateKey(new Date(2026, 11, 26, 0, 0, 0))).toBe("2026-12-26");
});


test("the agenda merges events and tasks by time after continuing and all-day items", () => {
  const date = "2026-12-26";
  const evening = event(1, date + "T18:00:00");
  const early = { ...task(date), time_of_day: "07:00:00" };
  const continuing = event(2, "2026-12-25T23:00:00", date + "T09:00:00");
  const allDay = { ...event(3, date + "T00:00:00"), is_all_day: true };
  const result = monthAgenda({ [date]: [evening, early, continuing, allDay] }, date, date);
  expect(result.byDay[date]).toEqual([continuing, allDay, early, evening]);
});
