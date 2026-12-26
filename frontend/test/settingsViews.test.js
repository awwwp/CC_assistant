// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { api } from "@/api/client";
import SettingsView from "@/views/SettingsView.vue";
import CalendarView from "@/views/CalendarView.vue";

// Exercise the real API wrappers, but never send test writes to a running service.
vi.mock("@/api/client", () => ({ api: { get: vi.fn(), put: vi.fn() } }));
enableAutoUnmount(afterEach);
afterEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

const saved = {
  time_zone: "Asia/Taipei", week_starts_on: 1, block_minutes: 60,
  weekly_capacity_minutes: null, version: 1,
};
const failure = (status, detail) => ({ isAxiosError: true, response: { status, data: { detail } } });
const unconfigured = failure(404, "Settings not configured");
const missingZones = failure(503, "Time zone data unavailable");

async function openSettings() {
  const page = mount(SettingsView, { attachTo: document.body });
  expect(page.text()).toContain("正在读取设置");
  await flushPromises();
  return page;
}

function openCalendar() {
  return mount(CalendarView, {
    attachTo: document.body,
    global: { plugins: [createPinia()] },
  });
}

async function submit(page) {
  await page.get("form").trigger("submit");
  await flushPromises();
}

test("first confirmation previews zero and blocks duplicate saves until the server replies", async () => {
  api.get.mockRejectedValueOnce(unconfigured);
  const page = await openSettings();
  expect(page.text()).toContain("请确认后保存");
  await page.get("#settings-timezone").setValue("Asia/Taipei");
  await page.get("#settings-week-start").setValue("7");
  await page.get("#settings-capacity").setValue("0");
  expect(page.get("table").text()).toContain("0 分钟");
  const pending = Promise.withResolvers();
  api.put.mockReturnValueOnce(pending.promise);
  await submit(page);
  expect(page.get("button[type=submit]").element.disabled).toBe(true);
  await submit(page);
  expect(api.put).toHaveBeenCalledTimes(1);
  const input = { ...saved, week_starts_on: 7, weekly_capacity_minutes: 0 };
  expect(api.put).toHaveBeenCalledWith("/settings", { ...input, version: null });
  pending.resolve({ data: input });
  await flushPromises();
  expect(page.text()).toContain("设置已保存");
  await page.get("#settings-capacity").setValue("");
  expect(page.get("table").text()).toContain("未设置");
  expect(page.text()).not.toContain("设置已保存");
});

test("an unavailable service can be retried and never becomes an empty first setup", async () => {
  api.get.mockRejectedValueOnce(missingZones).mockResolvedValueOnce({ data: saved });
  const page = await openSettings();
  expect(page.get('[role="alert"]').text()).toContain("时区数据");
  expect(page.find("form").exists()).toBe(false);
  expect(page.findAll(".theme-option")).toHaveLength(2);
  await page.get(".error + button").trigger("click");
  await flushPromises();
  expect(page.get("#settings-timezone").element.value).toBe(saved.time_zone);
  expect(page.get("button[type=submit]").element.disabled).toBe(true);
});

test("a failed save retains the draft and retries with the original version", async () => {
  api.get.mockResolvedValueOnce({ data: saved });
  const page = await openSettings();
  await page.get("#settings-block-minutes").setValue("45");
  api.put.mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ data: { ...saved, block_minutes: 45, version: 2 } });
  await submit(page);
  expect(page.text()).not.toContain("设置已保存");
  expect(page.get("#settings-block-minutes").element.value).toBe("45");
  expect(page.get("button[type=submit]").text()).toBe("重试保存");
  await submit(page);
  expect(api.put.mock.calls[1]).toEqual(api.put.mock.calls[0]);
  expect(page.text()).toContain("设置已保存");
});

test("a lost save response can be reconciled without writing a third time", async () => {
  const committed = { ...saved, block_minutes: 45, version: 2 };
  api.get.mockResolvedValueOnce({ data: saved }).mockResolvedValueOnce({ data: committed });
  api.put.mockRejectedValueOnce(new Error("response lost")).mockRejectedValueOnce(failure(409));
  const page = await openSettings();
  await page.get("#settings-block-minutes").setValue("45");
  await submit(page);
  expect(page.text()).toContain("未能确认保存结果");
  await submit(page);
  expect(api.put.mock.calls[1]).toEqual(api.put.mock.calls[0]);
  expect(page.text()).toContain("上次保存已成功");
  expect(page.get("table").text().match(/45 分钟/g)).toHaveLength(2);
  await page.findAll("button").find(button => button.text().includes("使用最新设置")).trigger("click");
  expect(page.get("#settings-block-minutes").element.value).toBe("45");
  expect(page.get("button[type=submit]").element.disabled).toBe(true);
  await submit(page);
  expect(api.put).toHaveBeenCalledTimes(2);
});

test("concurrent edits stay separate until the user chooses a version and saves", async () => {
  api.get.mockResolvedValueOnce({ data: saved })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ data: { ...saved, version: 2, block_minutes: 90 } });
  api.put.mockRejectedValueOnce(failure(409)).mockResolvedValueOnce({
    data: { ...saved, version: 3, block_minutes: 45 },
  });
  const page = await openSettings();
  await page.get("#settings-block-minutes").setValue("45");
  await submit(page);
  expect(page.text()).toContain("暂时无法读取最新设置");
  await submit(page);
  expect(api.put).toHaveBeenCalledTimes(1);
  const click = text => page.findAll("button").find(button => button.text().includes(text)).trigger("click");
  await click("重新获取");
  await flushPromises();
  expect(page.get("table").text()).toContain("90 分钟");
  expect(page.get("table").text()).toContain("45 分钟");
  await click("复制本地输入");
  await flushPromises();
  expect(page.get("textarea").element.value).toContain("45 分钟");
  await click("保留本地输入");
  expect(api.put).toHaveBeenCalledTimes(1);
  await submit(page);
  expect(api.put).toHaveBeenLastCalledWith("/settings", { ...saved, block_minutes: 45, version: 2 });
  expect(page.text()).toContain("设置已保存");
});

test("local and server validation focus the offending field without clearing input", async () => {
  api.get.mockResolvedValueOnce({ data: saved });
  const page = await openSettings();
  await page.get("#settings-block-minutes").setValue("0");
  await submit(page);
  expect(document.activeElement.id).toBe("settings-block-minutes");
  expect(api.put).not.toHaveBeenCalled();
  await page.get("#settings-block-minutes").setValue("80");
  await page.get("#settings-timezone").setValue("Mars/Olympus");
  api.put.mockRejectedValueOnce(failure(422, [{ loc: ["body", "time_zone"] }]));
  await submit(page);
  expect(document.activeElement.id).toBe("settings-timezone");
  expect(page.get("#settings-block-minutes").element.value).toBe("80");
});

test("the month grid marks today in the saved zone, starts on Sunday and requests the last visible date", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-05-01T02:30:00Z"));
  api.get.mockResolvedValueOnce({ data: {
    ...saved, week_starts_on: 7, time_zone: "America/Los_Angeles",
  } }).mockResolvedValue({ data: { days: {} } });
  const page = openCalendar();
  await flushPromises();
  expect(page.get(".fc-day-today").attributes("data-date")).toBe("2026-04-30");
  expect(page.get(".fc-col-header-cell").classes()).toContain("fc-day-sun");
  expect(api.get).toHaveBeenCalledWith("/calendar", {
    params: { start: "2026-03-29", end: "2026-05-02" },
  });
});

test("calendar remains available if settings fail and applies them after retry", async () => {
  api.get.mockRejectedValueOnce(missingZones).mockResolvedValueOnce({ data: { days: {} } })
    .mockResolvedValueOnce({ data: { ...saved, week_starts_on: 7 } })
    .mockResolvedValue({ data: { days: {} } });
  const page = openCalendar();
  await flushPromises();
  expect(page.get(".fc-col-header-cell").classes()).toContain("fc-day-mon");
  expect(page.get('[role="alert"]').text()).toContain("今天按设备日期显示");
  await page.get('[role="alert"] button').trigger("click");
  await flushPromises();
  expect(page.get(".fc-col-header-cell").classes()).toContain("fc-day-sun");
  expect(page.find('[role="alert"]').exists()).toBe(false);
});

test("an older request cannot replace the latest month or display an obsolete error", async () => {
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  api.get.mockRejectedValueOnce(unconfigured)
    .mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    .mockResolvedValue({ data: { days: {} } });
  const page = openCalendar();
  await flushPromises();
  expect(page.get(".fc-col-header-cell").classes()).toContain("fc-day-mon");
  await page.get(".fc-next-button").trigger("click");
  await page.get(".fc-next-button").trigger("click");
  await flushPromises();
  const today = page.get(".fc-daygrid-day").attributes("data-date");
  const item = { type: "event", title: "旧响应", id: 1, start_at: today, is_all_day: true, tags: [] };
  first.resolve({ data: { days: { [today]: [item] } } });
  second.reject(new Error("obsolete"));
  await flushPromises();
  expect(api.get.mock.calls.length).toBeGreaterThanOrEqual(4);
  expect(page.text()).not.toContain("旧响应");
  expect(page.find('[role="alert"]').exists()).toBe(false);
  expect(page.find(".calendar-loading").exists()).toBe(false);
});
