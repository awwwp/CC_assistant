import { describe, expect, it } from "vitest";

import { calendarWeekRange } from "./calendarWeek.mjs";

describe("calendarWeekRange", () => {
  it("returns Monday through Sunday across month boundaries", () => {
    expect(calendarWeekRange("2027-01-03", 1)).toEqual({ start: "2026-12-28", end: "2027-01-03" });
  });
  it("returns Sunday through Saturday for Sunday-start settings", () => {
    expect(calendarWeekRange("2026-12-27", 7)).toEqual({ start: "2026-12-27", end: "2027-01-02" });
  });
  it("rejects invalid natural dates", () => {
    expect(() => calendarWeekRange("2026-02-30", 1)).toThrow(RangeError);
  });
});
