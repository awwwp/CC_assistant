// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { api } from "@/api/client";
import appRouter from "@/router";

vi.mock("@/api/client", () => ({ api: { get: vi.fn(), post: vi.fn() } }));
enableAutoUnmount(afterEach);

const settings = { data: { time_zone: "Asia/Shanghai", week_starts_on: 7 } };
const selected = page => page.get("#agenda-date time").attributes("datetime");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date("2026-12-26T15:59:59Z"));
  api.get.mockImplementation(async path => {
    if (path === "/settings") return settings;
    if (path === "/calendar") return { data: { days: {} } };
    if (path === "/daily-plans" || path === "/tags") return { data: [] };
    throw new Error("Unexpected read " + path);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
  document.body.replaceChildren();
});

async function open(path = "/") {
  const router = createRouter({ history: createMemoryHistory(), routes: appRouter.options.routes });
  await router.push(path);
  const page = mount(RouterView, {
    attachTo: document.body, global: { plugins: [createPinia(), router] },
  });
  await flushPromises();
  return { page, router };
}

test("the calendar follows edited links, back, forward and invalid or missing dates", async () => {
  const { page, router } = await open("/calendar?date=2026-12-28");
  expect(selected(page)).toBe("2026-12-28");
  await router.push("/calendar?date=2027-01-07");
  await flushPromises();
  expect(selected(page)).toBe("2027-01-07");
  expect(page.get(".fc-toolbar-title").text()).toBe("2027年1月");
  router.back();
  await flushPromises();
  expect(selected(page)).toBe("2026-12-28");
  router.forward();
  await flushPromises();
  expect(selected(page)).toBe("2027-01-07");
  await router.push("/calendar?date=2027-02-29");
  await flushPromises();
  expect(selected(page)).toBe("2026-12-26");
  await router.push("/calendar?date=2026-12-28");
  await router.push("/calendar");
  await flushPromises();
  expect(selected(page)).toBe("2026-12-26");
  expect(api.get.mock.calls.filter(([path]) => path === "/settings")).toHaveLength(1);
});

test("a new date supplied before settings resolve is used for the first month read", async () => {
  const pending = Promise.withResolvers();
  api.get.mockReturnValueOnce(pending.promise);
  const { page, router } = await open("/calendar?date=2026-12-28");
  await router.push("/calendar?date=2027-01-07");
  pending.resolve(settings);
  await flushPromises();
  expect(selected(page)).toBe("2027-01-07");
  expect(api.get.mock.calls.slice(1)).toEqual([
    ["/calendar", { params: { start: "2026-12-27", end: "2027-02-06" } }],
  ]);
});

test("midnight in the saved zone advances today, the week and the seven-day summary once", async () => {
  const { page } = await open();
  expect(selected(page)).toBe("2026-12-26");
  api.get.mockClear();
  await vi.advanceTimersByTimeAsync(1_000);
  await flushPromises();
  expect(selected(page)).toBe("2026-12-27");
  expect(page.get(".fc-day-today").attributes("data-date")).toBe("2026-12-27");
  expect(page.get(".page-heading p").text()).toContain("12月27日");
  expect(api.get).toHaveBeenCalledWith("/calendar", { params: { start: "2026-12-27", end: "2027-01-02" } });
  expect(api.get).toHaveBeenCalledWith("/daily-plans", { params: { start: "2026-12-21", end: "2026-12-27" } });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(api.get).toHaveBeenCalledTimes(3);
});

test("waking up across a year boundary loads the new month only once", async () => {
  const { page } = await open();
  api.get.mockClear();
  vi.setSystemTime(new Date("2026-12-31T16:05:00Z"));
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("focus"));
  await flushPromises();
  expect(selected(page)).toBe("2027-01-01");
  expect(page.get(".fc-toolbar-title").text()).toBe("2027年1月");
  expect(page.get(".fc-day-today").attributes("data-date")).toBe("2027-01-01");
  expect(api.get).toHaveBeenCalledWith("/calendar", { params: { start: "2026-12-27", end: "2027-02-06" } });
  expect(api.get).toHaveBeenCalledTimes(3);
});

test("on focus a manually selected date stays put while the summaries follow today", async () => {
  const { page } = await open();
  await page.get('.fc-daygrid-day[aria-selected="true"]').trigger("keydown", { key: "ArrowLeft" });
  vi.setSystemTime(new Date("2026-12-26T16:05:00Z"));
  window.dispatchEvent(new Event("focus"));
  await flushPromises();
  expect(selected(page)).toBe("2026-12-25");
  expect(page.get(".page-heading p").text()).toContain("12月27日");
  expect(api.get).toHaveBeenCalledWith("/daily-plans", { params: { start: "2026-12-21", end: "2026-12-27" } });
});

test("midnight cannot move the selected date or reset an open event draft", async () => {
  const { page } = await open();
  await page.get(".agenda-header button").trigger("click");
  const dialog = new DOMWrapper(document.body).get('[role="dialog"]');
  await dialog.get("#event-title").setValue("尚未保存的安排");
  await vi.advanceTimersByTimeAsync(1_000);
  await flushPromises();
  expect(page.get(".page-heading p").text()).toContain("12月27日");
  expect(selected(page)).toBe("2026-12-26");
  expect(page.get(".agenda-header h3").text()).toContain("当日安排");
  expect(dialog.get("#event-date").element.value).toBe("2026-12-26");
  expect(dialog.get("#event-title").element.value).toBe("尚未保存的安排");
  expect(api.post).not.toHaveBeenCalled();
});
