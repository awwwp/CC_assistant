// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { api } from "@/api/client";
import NutritionSummary from "@/components/NutritionSummary.vue";
import { recentDateRange, summarizeNutrition } from "@/utils/nutritionSummary";

vi.mock("@/api/client", () => ({ api: { get: vi.fn() } }));
enableAutoUnmount(afterEach);
afterEach(() => vi.resetAllMocks());

const today = "2027-01-03";
const food = { calories: 100, protein_g: 10, carb_g: 20, fat_g: 5 };
const zero = { calories: 0, protein_g: 0, carb_g: 0, fat_g: 0 };
const item = (values = {}) => ({ id: 1, quantity: 1, is_consumed: true, food, ...values });
const open = () => mount(NutritionSummary, { props: { today } });
const readings = card => card.findAll(".nutrition-day__value").map(value => value.text());

test("includes today and the six preceding natural dates across year and leap-day boundaries", () => {
  expect(recentDateRange(today)).toEqual({
    start: "2026-12-28",
    end: today,
    dates: ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", today],
  });
  expect(recentDateRange("2024-03-01").dates.at(-2)).toBe("2024-02-29");
  expect(() => recentDateRange("2026-02-30")).toThrow(RangeError);
});

test("uses plan dates, adds consumed portions and normalizes energy from grams independently of calories", () => {
  const values = summarizeNutrition(recentDateRange(today), [
    { date: "2026-12-27", items: [item()] },
    { date: "2026-12-28", items: [item({ consumed_at: "2027-01-04T00:01:00Z" })] },
    { date: "2026-12-29", items: [item({ quantity: 1.5 }), item({ is_consumed: false, quantity: 10 })] },
    { date: "2026-12-30", items: [] },
    { date: "2027-01-04", items: [item({ quantity: 9 })] },
  ]);
  expect(values.recordedDays).toBe(2);
  expect(values.points[0]).toMatchObject({ hasPlan: true, consumedCount: 1, kcal: 100 });
  expect(values.points[1]).toMatchObject({ hasPlan: true, consumedCount: 1, kcal: 150 });
  expect(values.points[2]).toMatchObject({ hasPlan: true, consumedCount: 0 });
  expect(values.points[3]).toMatchObject({ hasPlan: false, consumedCount: 0 });
  expect(values.totals).toEqual({ kcal: 250, proteinGrams: 25, carbGrams: 50, fatGrams: 12.5 });
  expect(values.macroPercent).toEqual([49, 24, 27]);
});

test("requests a single inclusive week and distinguishes empty, unconsumed, zero and small values", async () => {
  api.get.mockResolvedValueOnce({ data: [
    { date: "2026-12-29", items: [] },
    { date: "2026-12-30", items: [item({ is_consumed: false })] },
    { date: "2026-12-31", items: [item({ food: zero })] },
    { date: "2027-01-01", items: [item({ quantity: 0.001 })] },
    { date: today, items: [item({ quantity: 1.5 }), item()] },
  ] });
  const card = open();
  expect(card.get('[role="status"]').text()).toContain("正在汇总");
  await flushPromises();
  expect(api.get).toHaveBeenCalledWith("/daily-plans", { params: { start: "2026-12-28", end: today } });
  expect(readings(card)).toEqual(["—", "—", "—", "0", "<1", "—", "250"]);
  expect(card.findAll(".nutrition-day__track > span")).toHaveLength(2);
  expect(card.get(".nutrition-summaryline").text()).toContain("已记录 3 天");
  expect(card.get(".nutrition-summaryline").text()).toContain("250 千卡");
  await card.get('.nutrition-tabs button[aria-pressed="false"]').trigger("click");
  expect(card.get('.nutrition-tabs button[aria-pressed="true"]').text()).toBe("构成");
  expect(card.get(".macro-donut").attributes("style")).toContain("--carb-end: 49%");
  expect(card.get(".macro-legend").text()).toContain("50.0 克");
  expect(card.get(".macro-legend").text()).toContain("27%");
  expect(api.get).toHaveBeenCalledTimes(1);
});

test.each([
  [[], "没有餐单记录"],
  [[{ date: today, items: [item({ is_consumed: false })] }], "尚未勾选食用"],
  [[{ date: today, items: [item({ food: { ...zero, calories: 10 } })] }], "无法计算占比"],
])("does not construct a fictitious macro chart for %j", async (data, message) => {
  api.get.mockResolvedValueOnce({ data });
  const card = open();
  await flushPromises();
  await card.get('.nutrition-tabs button[aria-pressed="false"]').trigger("click");
  expect(card.find(".macro-donut").exists()).toBe(false);
  expect(card.text()).toContain(message);
});

test("can retry both a first failure and a refresh failure while keeping the previous date range visible", async () => {
  api.get.mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ data: [{ date: today, items: [item()] }] })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ data: [] });
  const card = open();
  await flushPromises();
  expect(card.find(".nutrition-chart").exists()).toBe(false);
  await card.get('[role="alert"] button').trigger("click");
  await flushPromises();
  expect(readings(card).at(-1)).toBe("100");
  await card.setProps({ today: "2027-01-04" });
  await flushPromises();
  expect(card.text()).toContain("12月28日 – 1月3日");
  expect(card.get('[role="alert"]').text()).toContain("上次");
  await card.get('[role="alert"] button').trigger("click");
  await flushPromises();
  expect(card.text()).toContain("12月29日 – 1月4日");
  expect(card.find('[role="alert"]').exists()).toBe(false);
  expect(readings(card)).toEqual(Array(7).fill("—"));
});

test("a late response cannot replace the newer seven-day range", async () => {
  const pending = Promise.withResolvers();
  api.get.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: [] });
  const card = open();
  await card.setProps({ today: "2027-01-04" });
  await flushPromises();
  pending.resolve({ data: [{ date: today, items: [item()] }] });
  await flushPromises();
  expect(card.text()).toContain("12月29日 – 1月4日");
  expect(readings(card)).toEqual(Array(7).fill("—"));
});
