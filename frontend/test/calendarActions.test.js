// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { api } from "@/api/client";
import CalendarView from "@/views/CalendarView.vue";

// Keep the calendar, agenda, dialogs and API wrappers real. No network writes.
vi.mock("@/api/client", () => ({ api: { get: vi.fn(), post: vi.fn() } }));
enableAutoUnmount(afterEach);

const date = "2026-12-26";
const instance = `/rules/3/instances/${date}`;
const dialog = () => new DOMWrapper(document.body).get('[role="dialog"]');
function calendarResponse(status) {
  const task = {
    type: "task", rule_id: 3, occurrence_date: date, title: "傍晚慢跑",
    time_of_day: "18:00:00", duration_minutes: 40, status, tag: null,
  };
  return { data: { days: { [date]: [task] } } };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-26T05:00:00Z"));
  api.get.mockResolvedValueOnce({ data: { time_zone: "Asia/Shanghai", week_starts_on: 1 } })
    .mockResolvedValue(calendarResponse("pending"));
});
afterEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

async function openCalendar(initialStatus = "pending") {
  api.get.mockResolvedValue(calendarResponse(initialStatus));
  const page = mount(CalendarView, {
    attachTo: document.body, global: { plugins: [createPinia()] },
  });
  await flushPromises();
  return page;
}

async function changeDay(page, key) {
  await page.get('.fc-daygrid-day[aria-selected="true"]').trigger("keydown", { key });
  await flushPromises();
}

test("check-in refreshes the task and only a confirmed undo makes it terminal", async () => {
  const page = await openCalendar();
  const action = () => page.get(".item__actions button");
  expect(action().text()).toBe("打卡完成");
  api.post.mockResolvedValue({ data: {} });
  api.get.mockResolvedValue(calendarResponse("completed"));
  await action().trigger("click");
  await flushPromises();
  expect(api.post).toHaveBeenCalledWith(`${instance}/checkin`, {});
  expect(page.get(".item .badge").text()).toBe("已完成");
  expect(action().text()).toBe("撤销打卡");

  await action().trigger("click");
  expect(dialog().text()).toContain("不能再次打卡");
  await dialog().get(".modal-footer .btn--ghost").trigger("click");
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(action().text()).toBe("撤销打卡");

  await action().trigger("click");
  api.get.mockResolvedValue(calendarResponse("withdrawn"));
  await dialog().get(".modal-footer .btn--danger").trigger("click");
  await flushPromises();
  expect(api.post).toHaveBeenCalledTimes(2);
  expect(api.post).toHaveBeenLastCalledWith(`${instance}/undo`);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(page.get(".item .badge").text()).toBe("已撤销");
  expect(page.get(".item__actions").text()).toContain("不可恢复");
  expect(page.find(".item__actions button").exists()).toBe(false);
});

test.each(["success", "failure"])("a late check-in %s cannot overwrite the next day's feedback", async outcome => {
  const pending = Promise.withResolvers();
  api.post.mockReturnValueOnce(pending.promise);
  const page = await openCalendar();
  await page.get(".item__actions button").trigger("click");
  expect(api.post).toHaveBeenCalledWith(`${instance}/checkin`, {});
  await changeDay(page, "ArrowRight");
  expect(page.get("#agenda-date time").attributes("datetime")).toBe("2026-12-27");
  if (outcome === "success") {
    api.get.mockResolvedValue(calendarResponse("completed"));
    pending.resolve({ data: {} });
  } else {
    pending.reject(new Error("offline"));
  }
  await flushPromises();
  expect(page.get("#agenda-date time").attributes("datetime")).toBe("2026-12-27");
  expect(page.get(".agenda .empty").text()).toContain("没有安排");
  expect(page.find(".agenda .success, .agenda .failed").exists()).toBe(false);
  await changeDay(page, "ArrowLeft");
  expect(page.get(".item .badge").text()).toBe(outcome === "success" ? "已完成" : "待完成");
  expect(api.post).toHaveBeenCalledTimes(1);
});

test("a check-in error already shown on one date clears on switching to another", async () => {
  const page = await openCalendar();
  api.post.mockRejectedValueOnce(new Error("offline"));
  await page.get(".item__actions button").trigger("click");
  await flushPromises();
  expect(page.get(".agenda .failed").text()).toContain("刷新日历");
  await changeDay(page, "ArrowRight");
  expect(page.find(".agenda .failed").exists()).toBe(false);
  expect(page.get(".agenda .empty").text()).toContain("没有安排");
});

test("a lost check-in response is resolved from the exact refreshed occurrence without retrying the write", async () => {
  const page = await openCalendar();
  api.post.mockImplementationOnce(async () => {
    api.get.mockResolvedValue(calendarResponse("completed"));
    throw new Error("response lost after commit");
  });
  await page.get(".item__actions button").trigger("click");
  await flushPromises();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(page.get(".item .badge").text()).toBe("已完成");
  expect(page.get(".agenda .success").text()).toContain("日历状态已核对");
  expect(page.find(".agenda .failed").exists()).toBe(false);
});

test("a lost undo response is resolved before closing its confirmation dialog", async () => {
  const page = await openCalendar("completed");
  await page.get(".item__actions button").trigger("click");
  expect(dialog().text()).toContain("撤销后，这一天不能再次打卡");
  api.post.mockImplementationOnce(async () => {
    api.get.mockResolvedValue(calendarResponse("withdrawn"));
    throw new Error("response lost after commit");
  });
  await dialog().get(".modal-footer .btn--danger").trigger("click");
  await flushPromises();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(page.get(".item .badge").text()).toBe("已撤销");
  expect(page.get(".agenda .success").text()).toContain("日历状态已核对");
});

test("a failed calendar read can retry the same month without reporting an empty day", async () => {
  api.get.mockRejectedValueOnce(new Error("offline"));
  const page = await openCalendar();
  expect(page.get('.error-banner[role="alert"]').text()).toContain("日历加载失败");
  expect(page.find(".agenda .empty").exists()).toBe(false);
  await page.get(".agenda .failed button").trigger("click");
  await flushPromises();
  expect(api.get.mock.calls[1][0]).toBe("/calendar");
  expect(api.get.mock.calls[2]).toEqual(api.get.mock.calls[1]);
  expect(page.find(".error-banner, .agenda .failed").exists()).toBe(false);
  expect(page.get(".item__title").text()).toBe("傍晚慢跑");
  expect(api.post).not.toHaveBeenCalled();
});
