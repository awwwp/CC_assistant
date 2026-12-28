// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { api } from "@/api/client";
import appRouter from "@/router";

// Keep the real route records, FullCalendar, dashboard cards and API wrappers.
vi.mock("@/api/client", () => ({ api: { get: vi.fn(), post: vi.fn() } }));
enableAutoUnmount(afterEach);

const today = "2026-12-27";
const week = { start: today, end: "2027-01-02" };
const recent = { start: "2026-12-21", end: today };
const checkin = `/rules/3/instances/${today}/checkin`;
const progress = ".recurrence-progress__track";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Already Sunday in the configured time zone, still Saturday in UTC.
  vi.setSystemTime(new Date("2026-12-26T17:00:00Z"));
});
afterEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

async function openHome({ failWeek = false, failCheckin = false, loseCheckinResponse = false } = {}) {
  let status = "pending";
  let shouldFailCheckin = failCheckin;
  let shouldLoseCheckinResponse = loseCheckinResponse;
  api.get.mockImplementation(async (path, { params } = {}) => {
    if (path === "/settings") return { data: { time_zone: "Asia/Shanghai", week_starts_on: 7 } };
    if (path === "/daily-plans") return { data: [{ date: today, items: [{
      id: 1, quantity: 2, is_consumed: true,
      food: { calories: 125, carb_g: 10, protein_g: 10, fat_g: 5 },
    }] }] };
    if (path !== "/calendar") throw new Error("Unexpected request " + path);
    if (failWeek && params.start === week.start && params.end === week.end) {
      failWeek = false;
      throw new Error("offline");
    }
    // Independent snapshots prevent one card's local edits from updating the other.
    const task = {
      type: "task", rule_id: 3, series_id: "running", title: "晨跑", time_of_day: "08:00:00",
      occurrence_date: today, status, duration_minutes: 30, tag: null,
    };
    const event = {
      type: "event", id: 9, title: "书店见面", start_at: today + "T15:00:00",
      end_at: null, is_all_day: false, tags: [],
    };
    const days = {};
    if (params.start <= today && params.end >= today) days[today] = [task, event];
    if (params.start <= week.end && params.end >= week.end) {
      days[week.end] = [{ ...task, occurrence_date: week.end, status: "pending" }];
    }
    return { data: { ...params, days } };
  });
  api.post.mockImplementation(async path => {
    if (path !== checkin) throw new Error("Unexpected write " + path);
    if (shouldFailCheckin) {
      shouldFailCheckin = false;
      throw new Error("request outcome unknown");
    }
    status = "completed";
    if (shouldLoseCheckinResponse) {
      shouldLoseCheckinResponse = false;
      throw new Error("response lost after commit");
    }
    return { data: {} };
  });
  const router = createRouter({ history: createMemoryHistory(), routes: appRouter.options.routes });
  await router.push("/");
  const page = mount(RouterView, {
    attachTo: document.body, global: { plugins: [createPinia(), router] },
  });
  await flushPromises();
  return page;
}

test("the selected date follows the user into the full calendar while both summaries stay anchored to today", async () => {
  const page = await openHome();
  expect(api.get).toHaveBeenCalledWith("/calendar", { params: week });
  expect(api.get).toHaveBeenCalledWith("/daily-plans", { params: recent });
  expect(page.get("#agenda-date time").attributes("datetime")).toBe(today);
  const weeklyText = page.get(".recurrence-card").text();
  const nutritionText = page.get(".nutrition-card").text();
  expect(nutritionText).toContain("250");
  api.get.mockClear();

  await page.get('.fc-daygrid-day[aria-selected="true"]').trigger("keydown", { key: "ArrowDown" });
  await flushPromises();
  expect(page.get("#agenda-date time").attributes("datetime")).toBe("2027-01-03");
  expect(page.get(".recurrence-card").text()).toBe(weeklyText);
  expect(page.get(".nutrition-card").text()).toBe(nutritionText);
  expect(api.get).toHaveBeenCalledTimes(1); // Only the newly visible month changed.
  expect(page.get(".full-calendar").attributes("href")).toBe("/calendar?date=2027-01-03");
  await page.get(".full-calendar").trigger("click");
  await flushPromises();
  expect(page.find(".home").exists()).toBe(false);
  expect(page.get("#agenda-date time").attributes("datetime")).toBe("2027-01-03");
});

test.each([".agenda .checkin", ".recurrence-checkin"])("check-in via %s updates both cards and leaves ordinary events out of weekly progress", async selector => {
  const page = await openHome();
  expect(page.get(".agenda").text()).toContain("书店见面");
  expect(page.get(".recurrence-card").text()).not.toContain("书店见面");
  expect(page.get(progress).attributes("aria-valuemax")).toBe("2");
  expect(page.get(progress).attributes("aria-valuenow")).toBe("0");
  await page.get(selector).trigger("click");
  await flushPromises();
  expect(api.post.mock.calls).toEqual([[checkin, {}]]);
  expect(page.get(".agenda .badge--completed").text()).toBe("已完成");
  expect(page.get(progress).attributes("aria-valuenow")).toBe("1");
  expect(page.get(progress).attributes("aria-valuemax")).toBe("2");
  expect(page.find(".recurrence-checkin, .agenda .checkin").exists()).toBe(false);
});

test("a successful retry clears the uncertain result from the previous check-in attempt", async () => {
  const page = await openHome({ failCheckin: true });
  await page.get(".recurrence-checkin").trigger("click");
  await flushPromises();
  expect(page.get(".recurrence-card .dashboard-status").text()).toContain("未能确认打卡结果");
  expect(page.get(".recurrence-card .dashboard-status").classes()).toContain("dashboard-status--error");
  expect(page.find(".recurrence-checkin").exists()).toBe(true);

  await page.get(".recurrence-checkin").trigger("click");
  await flushPromises();
  expect(page.get(".agenda .badge--completed").text()).toBe("已完成");
  expect(page.get(progress).attributes("aria-valuenow")).toBe("1");
  expect(page.get(".recurrence-card .dashboard-status").text()).toContain("晨跑 已打卡");
  expect(page.get(".recurrence-card .dashboard-status").classes()).not.toContain("dashboard-status--error");
});

test("a lost check-in response is confirmed from the exact refreshed occurrence", async () => {
  const page = await openHome({ loseCheckinResponse: true });
  await page.get(".recurrence-checkin").trigger("click");
  await flushPromises();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(page.get(".agenda .badge--completed").text()).toBe("已完成");
  expect(page.get(progress).attributes("aria-valuenow")).toBe("1");
  expect(page.get(".recurrence-card .dashboard-status").text()).toContain("已核对最新进度");
  expect(page.get(".recurrence-card .dashboard-status").classes()).not.toContain("dashboard-status--error");
});

test("retrying a failed week fetch preserves the agenda and nutrition and never submits a check-in", async () => {
  const page = await openHome({ failWeek: true });
  expect(page.find(progress).exists()).toBe(false);
  expect(page.get(".agenda .checkin").element.disabled).toBe(false);
  expect(page.get(".nutrition-card").text()).toContain("250");
  api.get.mockClear();
  await page.get(".recurrence-card .dashboard-state--error button").trigger("click");
  await flushPromises();
  expect(api.get.mock.calls).toEqual([["/calendar", { params: week }]]);
  expect(page.find(".recurrence-card [role=alert]").exists()).toBe(false);
  expect(page.get(progress).attributes("aria-valuemax")).toBe("2");
  expect(api.post).not.toHaveBeenCalled();
});
