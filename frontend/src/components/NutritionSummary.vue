<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ChartNoAxesColumnIncreasing, ChartPie, CircleAlert, LoaderCircle, RefreshCw, Utensils } from "@lucide/vue";

import { getDailyPlans } from "@/api/dailyPlans";
import { recentDateRange, summarizeNutrition, type NutritionSummary } from "@/utils/nutritionSummary";

const props = defineProps<{ today: string }>();
const mode = ref<"trend" | "composition">("trend");
const summary = ref<NutritionSummary | null>(null);
const loading = ref(true);
const error = ref("");
let requestId = 0;

const maxCalories = computed(() => Math.max(1, ...(summary.value?.points.map(point => point.kcal) ?? [])));
const donutStyle = computed(() => {
  const values = summary.value?.macroPercent;
  if (!values) return;
  return { "--carb-end": values[0] + "%", "--protein-end": values[0] + values[1] + "%" };
});
const macros = computed(() => {
  const data = summary.value;
  if (!data?.macroPercent) return [];
  return [
    { label: "碳水", color: "var(--macro-carb)", grams: data.totals.carbGrams, percent: data.macroPercent[0] },
    { label: "蛋白质", color: "var(--macro-protein)", grams: data.totals.proteinGrams, percent: data.macroPercent[1] },
    { label: "脂肪", color: "var(--macro-fat)", grams: data.totals.fatGrams, percent: data.macroPercent[2] },
  ];
});

function dayLabel(date: string) {
  return Number(date.slice(5, 7)) + "月" + Number(date.slice(8)) + "日";
}
function formatKcal(value: number) {
  return value > 0 && value < 1 ? "<1" : String(Math.round(value));
}
function weekday(date: string) {
  return "日一二三四五六"[new Date(date + "T00:00:00Z").getUTCDay()];
}
function barLabel(point: NutritionSummary["points"][number]) {
  const date = dayLabel(point.date);
  if (!point.hasPlan) return date + "，没有餐单";
  if (!point.consumedCount) return date + "，尚未勾选食用";
  return date + "，已记录 " + formatKcal(point.kcal) + " 千卡";
}

async function load() {
  const current = ++requestId;
  loading.value = true;
  error.value = "";
  try {
    const range = recentDateRange(props.today);
    const plans = await getDailyPlans(range.start, range.end);
    if (current === requestId) summary.value = summarizeNutrition(range, plans);
  } catch {
    if (current === requestId) {
      error.value = summary.value ? "更新失败，仍显示上次的记录。" : "暂时无法读取餐单。";
    }
  } finally {
    if (current === requestId) loading.value = false;
  }
}

watch(() => props.today, load, { immediate: true });
</script>

<template>
  <section class="dashboard-card surface-card nutrition-card" aria-labelledby="nutrition-title">
    <header class="dashboard-card__header">
      <div class="dashboard-card__heading">
        <span class="dashboard-card__icon dashboard-card__icon--food" aria-hidden="true"><Utensils :size="18" /></span>
        <div>
          <h2 id="nutrition-title">近 7 天营养记录</h2>
          <p v-if="summary">{{ dayLabel(summary.start) }} – {{ dayLabel(summary.end) }}</p>
        </div>
      </div>
      <div class="nutrition-tabs" role="group" aria-label="营养图表类型">
        <button type="button" :aria-pressed="mode === 'trend'" @click="mode = 'trend'">
          <ChartNoAxesColumnIncreasing :size="15" aria-hidden="true" />热量
        </button>
        <button type="button" :aria-pressed="mode === 'composition'" @click="mode = 'composition'">
          <ChartPie :size="15" aria-hidden="true" />构成
        </button>
      </div>
    </header>

    <div v-if="loading" role="status" class="nutrition-message" :class="{ 'nutrition-state': !summary }">
      <LoaderCircle class="nutrition-spinner" :size="17" aria-hidden="true" />正在汇总食用记录…
    </div>
    <div v-else-if="error" role="alert" class="nutrition-message" :class="{ 'nutrition-state': !summary }">
      <CircleAlert :size="17" aria-hidden="true" />
      {{ error }}
      <button class="btn btn--ghost btn--sm" type="button" @click="load">
        <RefreshCw :size="15" aria-hidden="true" />重试
      </button>
    </div>

    <template v-if="summary">
      <div v-if="mode === 'trend'" class="nutrition-chart" :aria-busy="loading">
        <p class="nutrition-summaryline">
          已记录 {{ summary.recordedDays }} 天 · 合计
          <strong>{{ summary.recordedDays ? formatKcal(summary.totals.kcal) : "—" }}</strong> 千卡
        </p>
        <ul class="nutrition-chart__bars" aria-label="近七天已记录热量">
          <li v-for="point in summary.points" :key="point.date" class="nutrition-day" :title="barLabel(point)">
            <span class="sr-only">{{ barLabel(point) }}</span>
            <span class="nutrition-day__value" aria-hidden="true">{{ point.consumedCount ? formatKcal(point.kcal) : "—" }}</span>
            <span class="nutrition-day__track" aria-hidden="true">
              <span v-if="point.kcal > 0" :style="{ height: point.kcal / maxCalories * 100 + '%' }"></span>
            </span>
            <span class="nutrition-day__label" aria-hidden="true">
              {{ weekday(point.date) }}<small>{{ Number(point.date.slice(8)) }}日</small>
            </span>
          </li>
        </ul>
        <p v-if="!summary.hasPlan" class="nutrition-caption">最近 7 天没有餐单记录。</p>
        <p v-else-if="!summary.recordedDays" class="nutrition-caption">已有餐单，尚未勾选食用。</p>
        <p v-else class="nutrition-caption">按已勾选份数和当前食物资料估算。横线表示未记录。</p>
      </div>

      <div v-else class="nutrition-composition" :aria-busy="loading">
        <template v-if="summary.macroPercent">
          <div class="macro-donut" :style="donutStyle" aria-hidden="true"><span>供能占比</span></div>
          <ul class="macro-legend" aria-label="已食用营养素的总量与供能占比">
            <li v-for="macro in macros" :key="macro.label">
              <span class="macro-dot" :style="{ background: macro.color }" aria-hidden="true"></span>
              <span>{{ macro.label }}</span>
              <strong>{{ macro.grams > 0 && macro.grams < 0.1 ? "<0.1" : macro.grams.toFixed(1) }} 克</strong>
              <span>{{ macro.percent }}%</span>
            </li>
          </ul>
          <p class="nutrition-caption">
            已记录 {{ summary.recordedDays }} 天。按已勾选食物估算供能，碳水和蛋白质每克 4 千卡，脂肪每克 9 千卡。
          </p>
        </template>
        <p v-else-if="!summary.hasPlan" class="nutrition-state">最近 7 天没有餐单记录。</p>
        <p v-else-if="!summary.recordedDays" class="nutrition-state">已有餐单，尚未勾选食用。</p>
        <p v-else class="nutrition-state">已记录 {{ summary.recordedDays }} 天，三类营养素的供能均为零，无法计算占比。</p>
      </div>
    </template>
  </section>
</template>

<style scoped>
.nutrition-card { container: nutrition / inline-size; }
.nutrition-card .dashboard-card__header { flex-wrap: wrap; }
.dashboard-card__icon--food { color: var(--color-amber); background: var(--color-amber-soft); }
.nutrition-tabs {
  display: flex;
  padding: 3px;
  border: 1px solid var(--color-border-soft);
  background: var(--color-surface-2);
  border-radius: var(--radius-md);
}
.nutrition-tabs button {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  padding-inline: var(--space-2);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  font-size: 13px;
  transition: background-color .15s, color .15s;
}
.nutrition-tabs button:hover { color: var(--color-text); }
.nutrition-tabs button[aria-pressed="true"] {
  background: var(--color-surface);
  color: var(--color-primary);
  box-shadow: var(--shadow-1);
  font-weight: 550;
}
.nutrition-message, .nutrition-state {
  margin-top: var(--space-3);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
  color: var(--color-text-muted);
  font-size: 13px;
}
.nutrition-state { grid-column: 1/-1; min-height: 150px; justify-content: center; text-align: center; }
.nutrition-message[role="alert"] { color: var(--color-danger); }
.nutrition-spinner { animation: spin .9s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.nutrition-chart, .nutrition-composition { margin-top: var(--space-4); font-size: 12px; color: var(--color-text-muted); }
.nutrition-summaryline { font-size: 13px; margin-bottom: var(--space-2); }
.nutrition-card strong { color: var(--color-text); font-weight: 600; overflow-wrap: anywhere; }
.nutrition-chart__bars {
  display: grid;
  grid-template-columns: repeat(7,minmax(0,1fr));
  align-items: end;
  gap: clamp(2px, 1.2cqi, 10px);
  list-style: none;
}
.nutrition-day { min-width: 0; display: flex; flex-direction: column; align-items: center; gap: var(--space-1); text-align: center; }
.nutrition-day__value { max-width: 100%; overflow-wrap: anywhere; }
.nutrition-day__track {
  width: min(100%,30px);
  height: 76px;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
  background: var(--color-surface-2);
  border-radius: var(--radius-sm) var(--radius-sm) 4px 4px;
}
.nutrition-day__track > span {
  width: 100%;
  min-height: 2px;
  background: linear-gradient(var(--color-primary), color-mix(in srgb,var(--color-primary) 60%,var(--color-surface)));
  border-radius: inherit;
  transition: height .18s ease;
}
.nutrition-day__label { display: grid; }
.nutrition-day__label small { font-size: inherit; color: var(--color-text-subtle); }
.nutrition-caption { grid-column: 1/-1; align-self: end; }
.nutrition-chart .nutrition-caption { margin-top: var(--space-3); }

.nutrition-composition {
  display: grid;
  grid-template-columns: clamp(88px, 32cqi, 124px) minmax(0,1fr);
  align-items: center;
  min-height: 184px;
  gap: var(--space-4);
}
.macro-donut {
  width: min(100%,124px);
  aspect-ratio: 1;
  place-self: center;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: conic-gradient(var(--macro-carb) 0 var(--carb-end),
    var(--macro-protein) var(--carb-end) var(--protein-end), var(--macro-fat) var(--protein-end) 100%);
}
.macro-donut span {
  width: 66%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--color-surface);
}
.macro-legend { list-style: none; display: grid; gap: var(--space-3); }
.macro-legend li {
  display: grid;
  grid-template-columns: 8px auto minmax(0,1fr) 36px;
  align-items: center;
  gap: var(--space-2);
}
.macro-dot { width: 8px; height: 8px; border-radius: 50%; }
.macro-legend strong, .macro-legend li > :last-child { text-align: right; }

@container nutrition (max-width: 300px) {
  .nutrition-tabs { width: 100%; }
  .nutrition-tabs button { flex: 1; }
  .nutrition-composition { grid-template-columns: minmax(0,1fr); }
  .macro-donut { width: 96px; }
}
</style>
