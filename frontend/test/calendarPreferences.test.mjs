import assert from "node:assert/strict";
import { test } from "vitest";

import {
  calendarNow,
  describeSettings,
  inclusiveCalendarEnd,
  validateSettingsDraft,
} from "../src/utils/calendarPreferences.mjs";

function validDraft(overrides = {}) {
  return {
    time_zone: "Asia/Taipei",
    week_starts_on: 1,
    block_minutes: 60,
    weekly_capacity_minutes: null,
    ...overrides,
  };
}

test("user wall-clock date follows the saved timezone across UTC midnight", () => {
  const instant = new Date("2026-05-11T02:30:00Z");

  assert.equal(calendarNow(instant, "America/Los_Angeles"), "2026-05-10T19:30:00");
  assert.equal(calendarNow(instant, "Asia/Taipei"), "2026-05-11T10:30:00");
  assert.equal(calendarNow(instant), instant);
});

test("exclusive calendar end becomes the previous inclusive day", () => {
  assert.equal(inclusiveCalendarEnd("2026-06-01T00:00:00Z"), "2026-05-31");
  assert.equal(inclusiveCalendarEnd("2024-03-01T00:00:00Z"), "2024-02-29");
  assert.equal(inclusiveCalendarEnd("2026-01-01T00:00:00Z"), "2025-12-31");
});

test("settings validation distinguishes unknown capacity from an explicit zero", () => {
  assert.equal(validateSettingsDraft(validDraft()), null);
  assert.equal(validateSettingsDraft(validDraft({ weekly_capacity_minutes: 0 })), null);
  assert.equal(validateSettingsDraft(validDraft({ weekly_capacity_minutes: "" })), "weekly_capacity_minutes");
  assert.equal(validateSettingsDraft(validDraft(), true), "weekly_capacity_minutes");
});

test("settings validation identifies invalid values for field-level recovery", () => {
  assert.equal(validateSettingsDraft(validDraft({ time_zone: "  " })), "time_zone");
  assert.equal(validateSettingsDraft(validDraft({ week_starts_on: 2 })), "week_starts_on");
  assert.equal(validateSettingsDraft(validDraft({ block_minutes: 1441 })), "block_minutes");
  assert.equal(validateSettingsDraft(validDraft({ block_minutes: "" })), "block_minutes");
  assert.equal(validateSettingsDraft(validDraft({ weekly_capacity_minutes: 10081 })), "weekly_capacity_minutes");
});

test("settings preview shows explicit zero separately from unknown capacity", () => {
  assert.equal(describeSettings(validDraft())[3][1], "未设置");
  assert.equal(describeSettings(validDraft({ weekly_capacity_minutes: 0 }))[3][1], "0 分钟");
});
