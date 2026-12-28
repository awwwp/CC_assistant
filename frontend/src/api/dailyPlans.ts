import { api } from "./client";
import type { DailyPlan } from "@/types/dailyPlan";

export async function getDailyPlans(start: string, end: string): Promise<DailyPlan[]> {
  const { data } = await api.get<DailyPlan[]>("/daily-plans", { params: { start, end } });
  return data;
}
