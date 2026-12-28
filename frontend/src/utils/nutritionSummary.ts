import type { DailyPlan } from "@/types/dailyPlan";

export function recentDateRange(today: string) {
  // The caller supplies the configured local date. Use UTC for day arithmetic only.
  const day = new Date(today + "T00:00:00Z");
  if (!Number.isFinite(day.valueOf()) || day.toISOString().slice(0, 10) !== today) {
    throw new RangeError("Expected a valid calendar date.");
  }
  day.setUTCDate(day.getUTCDate() - 6);
  const dates = Array.from({ length: 7 }, () => {
    const key = day.toISOString().slice(0, 10);
    day.setUTCDate(day.getUTCDate() + 1);
    return key;
  });
  return { start: dates[0], end: today, dates };
}

// Distribute rounding remainders so the three labels always add up to 100%.
function percentageParts(values: number[]) {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!total) return null;
  const raw = values.map(value => value / total * 100);
  const result = raw.map(Math.floor);
  const remaining = 100 - result.reduce((sum, value) => sum + value, 0);
  const order = raw.map((value, index) => ({ index, fraction: value - result[index] }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const { index } of order.slice(0, remaining)) result[index]++;
  return result;
}

export function summarizeNutrition(range: ReturnType<typeof recentDateRange>, plans: DailyPlan[]) {
  const points = range.dates.map(date => ({ date, hasPlan: false, consumedCount: 0, kcal: 0 }));
  const byDate = new Map(points.map(point => [point.date, point]));
  const totals = { kcal: 0, carbGrams: 0, proteinGrams: 0, fatGrams: 0 };

  for (const plan of plans) {
    const point = byDate.get(plan.date);
    if (!point) continue;
    point.hasPlan = true;
    for (const { is_consumed, quantity, food } of plan.items) {
      if (!is_consumed) continue;
      const kcal = food.calories * quantity;
      point.consumedCount++;
      point.kcal += kcal;
      totals.kcal += kcal;
      totals.carbGrams += food.carb_g * quantity;
      totals.proteinGrams += food.protein_g * quantity;
      totals.fatGrams += food.fat_g * quantity;
    }
  }

  return {
    ...range,
    points,
    totals,
    recordedDays: points.filter(point => point.consumedCount > 0).length,
    hasPlan: points.some(point => point.hasPlan),
    macroPercent: percentageParts([totals.carbGrams * 4, totals.proteinGrams * 4, totals.fatGrams * 9]),
  };
}

export type NutritionSummary = ReturnType<typeof summarizeNutrition>;
