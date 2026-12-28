// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import DayAgenda from "@/components/DayAgenda.vue";

enableAutoUnmount(afterEach);

const date = "2026-12-27";
const meeting = {
  type: "event", id: 8, start_at: date + "T12:00:00", title: "午餐会", tags: [], is_all_day: false,
};
const task = (rule_id, time_of_day, status) => ({
  type: "task", rule_id, occurrence_date: date, title: "任务 " + rule_id, time_of_day, status, tag: null,
});
const items = [
  task(1, "18:00:00", "completed"),
  meeting,
  task(2, null, "pending"),
  task(3, "11:59:00", "withdrawn"),
];

function agenda(extra = {}) {
  return mount(DayAgenda, {
    props: { date, items, loading: false, error: false, busy: false, feedback: "", actionError: "", ...extra },
  });
}

test("the selected date labels its groups and counts pending check-ins separately from events", async () => {
  const view = agenda({ today: true });
  expect(view.get("h3").text()).toContain("今日安排");
  expect(view.get(".agenda-summary").text()).toBe("待打卡 1 · 事件 1");
  expect(view.findAll(".agenda-section__heading").map(el => el.text())).toEqual([
    "全天与跨日 1", "上午 1", "下午 1", "晚上 1",
  ]);
  expect(view.findAll(".item__time").map(el => el.text())).toEqual(["全天", "11:59", "12:00", "18:00"]);
  expect(view.get(".item__title--withdrawn").text()).toBe("任务 3");
  expect(view.find('[aria-label="打卡完成 任务 3"]').exists()).toBe(false);
  await view.setProps({ today: false, items: [meeting] });
  expect(view.get("h3").text()).toContain("当日安排");
  expect(view.find(".agenda-summary").exists()).toBe(false);
  expect(view.findAll(".agenda-section")).toHaveLength(1);
});

test("busy actions are disabled and regrouping preserves the underlying task occurrence", async () => {
  const view = agenda({ busy: true });
  expect(view.findAll("button")).toHaveLength(5);
  expect(view.findAll("button:enabled")).toHaveLength(0);
  await view.setProps({ busy: false });
  await view.get('[aria-label="打卡完成 任务 2"]').trigger("click");
  await view.get('[aria-label="撤销打卡 任务 1"]').trigger("click");
  expect(view.emitted("checkin")).toEqual([[2, date]]);
  expect(view.emitted("undo")).toEqual([[items[0]]]);
});
