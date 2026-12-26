// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { api } from "@/api/client";
import EventFormModal from "@/components/EventFormModal.vue";

vi.mock("@/api/client", () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
enableAutoUnmount(afterEach);
afterEach(() => {
  vi.resetAllMocks();
  document.body.replaceChildren();
});

const tags = [
  { id: 1, name: "旅行", color: "#ffffff" },
  { id: 2, name: "A".repeat(50), color: "#000000" },
];
const overnight = {
  type: "event", id: 7, title: "夜班", description: null, tags: [tags[0]],
  start_at: "2026-12-31T22:30:45", end_at: "2027-01-01T06:30:15", is_all_day: false,
};
const modal = () => new DOMWrapper(document.body).get('[role="dialog"]');
const submit = () => modal().get("form").trigger("submit");
function openForm(editing = null) {
  return mount(EventFormModal, {
    attachTo: document.body,
    props: { open: true, date: "2026-12-31", editing },
    global: { plugins: [createPinia()] },
  });
}

test("tag loading, failure and empty results are distinct and retry keeps the draft", async () => {
  const pending = Promise.withResolvers();
  api.get.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: [] });
  openForm();
  const dialog = modal();
  expect(dialog.get('[role="status"]').text()).toContain("正在加载标签");
  await dialog.get("#event-title").setValue("会议");
  pending.reject(new Error("offline"));
  await flushPromises();
  expect(dialog.get('[role="alert"]').text()).toContain("加载失败");
  expect(dialog.text()).not.toContain("还没有标签");
  await dialog.get('[role="alert"] button').trigger("click");
  await flushPromises();
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(api.post).not.toHaveBeenCalled();
  expect(dialog.text()).toContain("还没有标签");
  expect(dialog.get("#event-title").element.value).toBe("会议");
});

test("tag colors stay on swatches, and a failed submission preserves choices and locks duplicate saves", async () => {
  api.get.mockResolvedValueOnce({ data: tags });
  const pending = Promise.withResolvers();
  api.post.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: {} });
  const page = openForm();
  await flushPromises();
  const dialog = modal();
  const picks = dialog.findAll("button[aria-pressed]");
  expect(picks.map(pick => pick.text())).toEqual(tags.map(tag => tag.name));
  for (const pick of picks) {
    expect(pick.attributes("aria-pressed")).toBe("false");
    expect(pick.element.style.color).toBe("");
    expect(pick.get(".tag-dot").element.style.backgroundColor).toBeTruthy();
    await pick.trigger("click");
    expect(pick.attributes("aria-pressed")).toBe("true");
  }
  await dialog.get("#event-title").setValue("  会议  ");
  await dialog.get("#event-description").setValue("带电脑");
  const save = dialog.get("button[type=submit]");
  expect(save.element.form).toBe(dialog.get("form").element);
  save.element.click();
  await submit();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith("/events", {
    title: "会议", description: "带电脑", start_at: "2026-12-31T09:00:00",
    end_at: null, is_all_day: false, tag_ids: [1, 2],
  });
  expect(dialog.findAll("input, textarea, button").every(el => el.element.disabled)).toBe(true);
  await dialog.trigger("keydown", { key: "Escape" });
  await dialog.get(".modal-overlay").trigger("click");
  pending.reject(new Error("private network detail"));
  await flushPromises();
  expect(page.emitted("close")).toBeUndefined();
  expect(page.emitted("saved")).toBeUndefined();
  expect(dialog.get('[role="alert"]').text()).toContain("输入已保留");
  expect(dialog.text()).not.toContain("private network detail");
  expect(dialog.get("#event-description").element.value).toBe("带电脑");
  expect(picks.every(pick => pick.attributes("aria-pressed") === "true")).toBe(true);
  await submit();
  await flushPromises();
  expect(api.post.mock.calls[1]).toEqual(api.post.mock.calls[0]);
  expect(page.emitted("saved")).toHaveLength(1);
  expect(page.emitted("close")).toHaveLength(1);
});

test("validation focuses the first problem and all-day events ignore hidden time inputs", async () => {
  api.get.mockResolvedValueOnce({ data: [] });
  api.post.mockResolvedValueOnce({ data: {} });
  openForm();
  await flushPromises();
  const dialog = modal();
  async function checkFocus(id) {
    await submit();
    await flushPromises();
    expect(document.activeElement.id).toBe(id);
    expect(document.activeElement.getAttribute("aria-invalid")).toBe("true");
    expect(api.post).not.toHaveBeenCalled();
  }
  await checkFocus("event-title");
  await dialog.get("#event-title").setValue("休假");
  await dialog.get("#event-date").setValue("");
  await checkFocus("event-date");
  await dialog.get("#event-date").setValue("2027-01-02");
  await dialog.get("#event-start-time").setValue("");
  await checkFocus("event-start-time");
  await dialog.get("#event-start-time").setValue("22:00");
  await dialog.get("#event-end-time").setValue("06:00");
  await checkFocus("event-end-time");
  await dialog.get("input[type=checkbox]").setValue(true);
  await submit();
  expect(api.post).toHaveBeenCalledWith("/events", {
    title: "休假", description: null, start_at: "2027-01-02T00:00:00",
    end_at: null, is_all_day: true, tag_ids: [],
  });
});

test("a title edit preserves the original overnight timestamps and tags even when tags cannot load", async () => {
  api.get.mockRejectedValueOnce(new Error("offline"));
  api.patch.mockResolvedValueOnce({ data: {} });
  openForm(overnight);
  await flushPromises();
  expect(modal().text()).toContain("2027-01-01");
  await modal().get("#event-title").setValue("跨年夜班");
  await submit();
  expect(api.patch).toHaveBeenCalledWith("/events/7", { title: "跨年夜班", description: null });
});

test("explicitly clearing all tags does not clear or rewrite existing times", async () => {
  api.get.mockResolvedValueOnce({ data: tags });
  api.patch.mockResolvedValueOnce({ data: {} });
  openForm(overnight);
  await flushPromises();
  await modal().get('[aria-pressed="true"]').trigger("click");
  await submit();
  expect(api.patch).toHaveBeenCalledWith("/events/7", {
    title: "夜班", description: null, tag_ids: [],
  });
});

test("rescheduling an existing overnight event preserves its span across leap day", async () => {
  api.get.mockResolvedValueOnce({ data: tags });
  api.patch.mockResolvedValueOnce({ data: {} });
  openForm(overnight);
  await flushPromises();
  await modal().get("#event-date").setValue("2028-02-28");
  await modal().get("#event-start-time").setValue("23:00");
  expect(modal().text()).toContain("2028-02-29");
  await submit();
  expect(api.patch).toHaveBeenCalledWith("/events/7", {
    title: "夜班", description: null, start_at: "2028-02-28T23:00:00",
    end_at: "2028-02-29T06:30:00", is_all_day: false,
  });
});
