// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { api } from "@/api/client";
import TagsView from "@/views/TagsView.vue";

vi.mock("@/api/client", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

enableAutoUnmount(afterEach);
afterEach(() => {
  vi.resetAllMocks();
  document.body.replaceChildren();
});

const tag = { id: 7, name: "旅行", color: "#efffff", description: "年度计划", icon: "train" };
const conflict = { isAxiosError: true, response: { status: 409 } };
const dialog = () => new DOMWrapper(document.body).get('[role="dialog"]');
function openTags() {
  return mount(TagsView, { attachTo: document.body, global: { plugins: [createPinia()] } });
}

test("tags can only be added after a successful read, including a retry returning an empty list", async () => {
  const pending = Promise.withResolvers();
  api.get.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: [] });
  const page = openTags();
  const add = page.get("header button");
  await page.vm.$nextTick();
  expect(page.get('[role="status"]').text()).toContain("正在加载");
  expect(add.element.disabled).toBe(true);
  pending.reject(new Error("offline"));
  await flushPromises();
  expect(page.get('[role="alert"]').text()).toContain("标签加载失败");
  expect(page.text()).not.toContain("还没有标签");
  expect(add.element.disabled).toBe(true);
  await page.get('[role="alert"] button').trigger("click");
  await flushPromises();
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(page.find('[role="alert"]').exists()).toBe(false);
  expect(page.text()).toContain("还没有标签");
  expect(add.element.disabled).toBe(false);
});

test("saving a tag locks the draft, prevents dismissal and sends one request", async () => {
  api.get.mockResolvedValueOnce({ data: [] });
  const pending = Promise.withResolvers();
  api.post.mockReturnValueOnce(pending.promise);
  const page = openTags();
  await flushPromises();
  const add = page.get("header button");
  add.element.focus();
  await add.trigger("click");
  const modal = dialog();
  await modal.get("#tag-name").setValue("  旅行  ");
  await modal.get("#tag-color-text").setValue(tag.color);
  await modal.get("form").trigger("submit");
  await modal.get("form").trigger("submit");
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith("/tags", {
    name: "旅行", color: tag.color, icon: null, description: null,
  });
  expect(modal.findAll("input, textarea, button").every(el => el.element.disabled)).toBe(true);
  await modal.trigger("keydown", { key: "Escape" });
  await modal.get(".modal-overlay").trigger("click");
  expect(dialog().text()).toContain("保存中");
  pending.resolve({ data: tag });
  await flushPromises();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(add.element);
  expect(page.get('[role="status"]').text()).toContain("已保存标签");
  expect(page.get("li").text()).toContain("旅行");
});

test("editing validates color and retains the original icon and input on conflict", async () => {
  api.get.mockResolvedValueOnce({ data: [tag] });
  api.patch.mockRejectedValueOnce(conflict).mockResolvedValueOnce({ data: { ...tag, name: "出游" } });
  const page = openTags();
  await flushPromises();
  await page.get('button[aria-label^="编辑标签"]').trigger("click");
  const modal = dialog();
  await modal.get("#tag-color-text").setValue("bad");
  await modal.get("form").trigger("submit");
  expect(api.patch).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(modal.get("#tag-color-text").element);
  await modal.get("#tag-color-text").setValue(tag.color);
  await modal.get("#tag-name").setValue("假期");
  await modal.get("form").trigger("submit");
  await flushPromises();
  expect(modal.get('[role="alert"]').text()).toContain("同名标签");
  expect(modal.get("#tag-name").element.value).toBe("假期");
  expect(page.get("li").text()).toContain("旅行");
  await modal.get("#tag-name").setValue("出游");
  await modal.get("form").trigger("submit");
  await flushPromises();
  expect(api.patch).toHaveBeenLastCalledWith("/tags/7", {
    name: "出游", color: tag.color, icon: tag.icon, description: tag.description,
  });
  expect(page.get("li").text()).toContain("出游");
});

test("deletion requires confirmation and a rejected delete leaves the tag visible", async () => {
  api.get.mockResolvedValueOnce({ data: [tag] });
  api.delete.mockRejectedValueOnce(conflict).mockResolvedValueOnce({});
  const page = openTags();
  await flushPromises();
  const remove = page.get('button[aria-label^="删除标签"]');
  remove.element.focus();
  await remove.trigger("click");
  expect(api.delete).not.toHaveBeenCalled();
  await dialog().get(".btn--danger").trigger("click");
  await flushPromises();
  expect(dialog().get('[role="alert"]').text()).toContain("仍在使用");
  expect(page.get("li").text()).toContain("旅行");
  await dialog().get(".btn--ghost").trigger("click");
  await flushPromises();
  expect(document.activeElement).toBe(remove.element);
  await remove.trigger("click");
  await dialog().get(".btn--danger").trigger("click");
  await flushPromises();
  expect(page.text()).toContain("还没有标签");
  expect(document.activeElement).toBe(page.get("header button").element);
});
