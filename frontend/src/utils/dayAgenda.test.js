import { describe, expect, it } from "vitest";

import { groupAgendaItems } from "./dayAgenda";

const task = (time, occurrence_date = "2026-12-27") => ({
  type: "task", rule_id: 1, series_id: "daily", occurrence_date,
  title: time ?? "全天任务", rrule: "FREQ=DAILY", time_of_day: time,
  duration_minutes: 30, category: null, tag: null, status: "pending",
  completed_at: null, undone_at: null, notes: null, instance_id: null,
});
const event = (start_at, extra = {}) => ({
  type: "event", id: 1, title: start_at, description: null,
  start_at: `2026-12-27T${start_at}:00`, end_at: null, is_all_day: false, tags: [], ...extra,
});
const sections = items => groupAgendaItems(items, "2026-12-27")
  .map(section => [section.key, section.items.map(item => item.title)]);

describe("groupAgendaItems", () => {
  it("groups exact boundary times and retains exact-time ordering", () => {
    expect(sections([event("18:00"), task("17:59:00"), event("12:00"), task("11:59:00")])).toEqual([
      ["morning", ["11:59:00"]],
      ["afternoon", ["12:00", "17:59:00"]],
      ["evening", ["18:00"]],
    ]);
  });

  it("puts all-day, untimed, and an event carried from a prior date first", () => {
    const carried = event("22:00", {
      title: "跨日",
      start_at: "2026-12-26T22:00:00",
      end_at: "2026-12-28T00:00:00",
    });
    const allDay = event("09:00", { title: "全天", is_all_day: true });
    expect(sections([allDay, carried, task(null), event("06:30")])[0]).toEqual([
      "all-day", ["全天", "跨日", "全天任务"],
    ]);
    expect(sections([task(null), event("06:30"), carried, allDay])[1]).toEqual([
      "morning", ["06:30"],
    ]);
  });

  it("uses the displayed wall-clock time and hides empty groups", () => {
    expect(sections([
      event("00:00", { start_at: "2026-12-27T00:00:00+09:00" }),
      event("23:59", { start_at: "2026-12-27T23:59:00-03:00" }),
    ])).toEqual([
      ["morning", ["00:00"]],
      ["evening", ["23:59"]],
    ]);
    expect(sections([])).toEqual([]);
  });

  it("keeps equal times stable, doesn't mutate input or repeat a span in later periods", () => {
    const spanning = event("11:59", { end_at: "2026-12-27T18:15:00" });
    const items = Object.freeze([task("11:59:00"), spanning, task("08:00:00")]);
    expect(sections(items)).toEqual([["morning", ["08:00:00", "11:59:00", "11:59"]]]);
    expect(items[1]).toBe(spanning);
  });

  it("displays the start time on the first day and carries it only on subsequent days", () => {
    const late = event("22:30", { end_at: "2026-12-28T08:30:00" });
    expect(sections([late])).toEqual([["evening", ["22:30"]]]);
    expect(groupAgendaItems([late], "2026-12-28").map(section => section.key)).toEqual(["all-day"]);
  });
});
