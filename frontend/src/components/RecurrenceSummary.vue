<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ArrowRight, Check, ChevronDown, CircleAlert, Clock3, RefreshCw, Repeat2 } from "@lucide/vue";
import { RouterLink } from "vue-router";

import { getCalendar } from "@/api/calendar";
import { checkinTask } from "@/api/rules";
import type { TaskCalendarItem } from "@/types/calendar";
import { calendarWeekRange } from "@/utils/calendarWeek.mjs";

const props = defineProps<{ today: string; weekStartsOn: 1 | 7; busy: boolean }>();
const emit = defineEmits<{ updated: [] }>();

const items = ref<TaskCalendarItem[]>([]);
const loading = ref(true);
const error = ref("");
const saving = ref<number | null>(null);
const notice = ref("");
const uncertain = ref(false);
const expanded = ref("");
let requestId = 0;

const range = computed(() => calendarWeekRange(props.today, props.weekStartsOn));
const statusLabel = { completed: "已完成", pending: "待打卡", withdrawn: "已撤销" };
const priority = { completed: 2, withdrawn: 1, pending: 0 };
type Occurrence = TaskCalendarItem & { overlapping: boolean };

const occurrences = computed(() => {
  const byOccurrence = new Map<string, Occurrence>();
  const ordered = [...items.value].sort((a, b) =>
    a.occurrence_date.localeCompare(b.occurrence_date) || a.rule_id - b.rule_id,
  );
  for (const item of ordered) {
    const key = item.series_id + ":" + item.occurrence_date;
    const current = byOccurrence.get(key);
    const overlapping = !!current && (current.overlapping || current.rule_id !== item.rule_id);
    const chosen = current && priority[current.status] > priority[item.status] ? current : item;
    byOccurrence.set(key, { ...chosen, overlapping });
  }
  return [...byOccurrence.values()];
});

const summaries = computed(() => {
  const bySeries = new Map<string, Occurrence[]>();
  for (const item of occurrences.value) {
    const schedule = bySeries.get(item.series_id) ?? [];
    schedule.push(item);
    bySeries.set(item.series_id, schedule);
  }
  return [...bySeries].map(([seriesId, schedule]) => {
    const expected = schedule.filter(item => item.status !== "withdrawn");
    const done = expected.filter(item => item.status === "completed").length;
    const today = schedule.find(item => item.occurrence_date === props.today);
    return {
      seriesId,
      schedule,
      title: (today ?? schedule[0]).title,
      expected: expected.length,
      done,
      today,
      next: schedule.find(item => item.status === "pending" && item.occurrence_date >= props.today),
    };
  }).sort((a, b) => Number(Boolean(b.today?.status === "pending")) - Number(Boolean(a.today?.status === "pending")) ||
    (a.next?.occurrence_date ?? "9999").localeCompare(b.next?.occurrence_date ?? "9999") ||
    a.title.localeCompare(b.title, "zh-CN"));
});

const completed = computed(() => occurrences.value.filter(item => item.status === "completed").length);
const expected = computed(() => occurrences.value.filter(item => item.status !== "withdrawn").length);

async function refresh(): Promise<TaskCalendarItem[] | undefined> {
  const current = ++requestId;
  loading.value = true;
  error.value = "";
  notice.value = "";
  uncertain.value = false;
  try {
    const { start, end } = range.value;
    const response = await getCalendar(start, end);
    if (current !== requestId) return undefined;
    items.value = Object.values(response.days).flat().filter(
      (item): item is TaskCalendarItem => item.type === "task" &&
        item.occurrence_date >= start && item.occurrence_date <= end,
    );
    return items.value;
  } catch {
    if (current === requestId) error.value = "周期任务暂时无法读取，已有进度可能未更新。";
    return undefined;
  } finally {
    if (current === requestId) loading.value = false;
  }
}

const locked = computed(() => props.busy || loading.value || !!error.value || saving.value !== null);
async function checkin(item: Occurrence) {
  if (locked.value || item.overlapping || item.status !== "pending" || item.occurrence_date !== props.today) return;
  saving.value = item.rule_id;
  notice.value = "";
  error.value = "";
  uncertain.value = false;
  let writeFailed = false;
  try {
    await checkinTask(item.rule_id, item.occurrence_date);
  } catch {
    writeFailed = true;
  } finally {
    emit("updated");
    const latest = await refresh();
    if (item.occurrence_date === props.today) {
      const confirmed = latest?.some(candidate => candidate.rule_id === item.rule_id &&
        candidate.occurrence_date === item.occurrence_date && candidate.status === "completed");
      uncertain.value = writeFailed && !confirmed;
      notice.value = confirmed
        ? writeFailed ? item.title + " 已打卡，已核对最新进度" : item.title + " 已打卡"
        : writeFailed ? "未能确认打卡结果，请核对最新进度。" : item.title + " 已打卡";
    }
    saving.value = null;
  }
}

function nextLabel(date: string) {
  if (date === props.today) return "今天";
  return new Date(date + "T12:00:00Z").toLocaleDateString("zh-CN", {
    month: "numeric", day: "numeric", timeZone: "UTC",
  });
}

watch(range, () => {
  items.value = [];
  expanded.value = "";
  void refresh();
}, { immediate: true });
defineExpose({ refresh, saving });
</script>

<template>
  <section class="dashboard-card surface-card recurrence-card" aria-labelledby="recurrence-title">
    <header class="dashboard-card__header">
      <div class="dashboard-card__heading">
        <span class="dashboard-card__icon" aria-hidden="true"><Repeat2 :size="18" /></span>
        <div>
          <h2 id="recurrence-title">本周周期任务</h2>
          <p>{{ range.start.slice(5).replace("-", "/") }} – {{ range.end.slice(5).replace("-", "/") }}</p>
        </div>
      </div>
      <RouterLink class="dashboard-card__link" :to="{ path: '/calendar', query: { date: today } }">
        打开日历 <ArrowRight :size="15" aria-hidden="true" />
      </RouterLink>
    </header>

    <p v-if="loading && !items.length" class="dashboard-state" role="status">
      <span class="loading-dot" aria-hidden="true"></span> 正在读取本周任务…
    </p>
    <div v-else-if="error && !items.length" class="dashboard-state dashboard-state--error" role="alert">
      <CircleAlert :size="17" aria-hidden="true" />
      <span>{{ error }}</span>
      <button class="btn btn--ghost btn--sm" type="button" @click="refresh">
        <RefreshCw :size="15" aria-hidden="true" />重试
      </button>
    </div>
    <div v-else-if="!summaries.length" class="dashboard-state dashboard-state--empty">
      <Repeat2 :size="21" aria-hidden="true" />
      <span>本周没有周期任务。</span>
    </div>
    <template v-else>
      <div class="recurrence-progress">
        <div class="recurrence-progress__label">
          <span>本周完成<template v-if="occurrences.length > expected"> · 已撤销 {{ occurrences.length - expected }} 次</template></span>
          <strong v-if="expected">{{ completed }} <span>/ {{ expected }}</span></strong>
          <strong v-else>暂无有效计划</strong>
        </div>
        <div v-if="expected" class="recurrence-progress__track" role="progressbar" aria-label="本周周期任务完成进度"
          :aria-valuemin="0" :aria-valuemax="expected" :aria-valuenow="completed">
          <span :style="{ width: (completed / expected * 100) + '%' }"></span>
        </div>
      </div>
      <p v-if="notice" class="dashboard-status" :class="{ 'dashboard-status--error': uncertain }" role="status">
        <component :is="uncertain ? CircleAlert : Check" :size="15" aria-hidden="true" />{{ notice }}
      </p>
      <p v-if="error" class="dashboard-status dashboard-status--error" role="alert">{{ error }}
        <button class="btn btn--sm" type="button" @click="refresh">重试</button>
      </p>
      <ul class="recurrence-list" aria-label="本周周期任务列表">
        <li v-for="summary in summaries" :key="summary.seriesId" class="recurrence-row">
          <button type="button" class="recurrence-row__body" :aria-expanded="expanded === summary.seriesId"
            @click="expanded = expanded === summary.seriesId ? '' : summary.seriesId">
            <ChevronDown :size="15" aria-hidden="true" />
            <strong>{{ summary.title }}</strong>
            <span v-if="summary.today?.overlapping" class="recurrence-row__next">规则重叠，请在日历核对</span>
            <span v-else-if="summary.today?.status === 'pending'" class="recurrence-row__next">今天待打卡</span>
            <span v-else-if="summary.today?.status === 'completed'" class="recurrence-row__next recurrence-row__next--done">今天已完成</span>
            <span v-else-if="summary.today?.status === 'withdrawn'" class="recurrence-row__next">今天已撤销</span>
            <span v-else-if="summary.next" class="recurrence-row__next">下次 {{ nextLabel(summary.next.occurrence_date) }}</span>
            <span v-else class="recurrence-row__next">本周暂无后续安排</span>
          </button>
          <span v-if="summary.expected" class="recurrence-row__count">{{ summary.done }}/{{ summary.expected }}</span>
          <button v-if="summary.today?.status === 'pending' && !summary.today.overlapping" class="btn btn--primary btn--sm recurrence-checkin"
            type="button" :disabled="locked" :aria-label="'为 ' + summary.title + ' 打卡'"
            @click="checkin(summary.today)">
            <Clock3 v-if="saving === summary.today.rule_id" :size="15" aria-hidden="true" />
            <Check v-else :size="15" aria-hidden="true" />
            {{ saving === summary.today.rule_id ? "正在保存" : "打卡" }}
          </button>
          <span v-else-if="summary.today?.status === 'completed'" class="recurrence-done" aria-label="今天已完成">
            <Check :size="16" aria-hidden="true" />
          </span>
          <div v-if="expanded === summary.seriesId" class="occurrences">
            <RouterLink v-for="item in summary.schedule" :key="item.occurrence_date"
              :to="{ path: '/calendar', query: { date: item.occurrence_date } }">
              <span>{{ nextLabel(item.occurrence_date) }} · {{ item.time_of_day?.slice(0, 5) || '全天' }}</span>
              <span>{{ item.overlapping ? "请核对" : statusLabel[item.status] }}</span>
              <ArrowRight :size="14" aria-hidden="true" />
            </RouterLink>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.dashboard-card__link { display:flex; align-items:center; min-height:44px; gap:5px; color:var(--color-primary); font-size:12px; font-weight:550; white-space:nowrap; }
.dashboard-state { display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:10px; min-height:126px; margin-top:12px; color:var(--color-text-muted); text-align:center; font-size:13px; }
.dashboard-state--empty > svg { color:var(--color-primary); }
.dashboard-state--empty a { color:var(--color-primary); }
.dashboard-state--error { color:var(--color-danger); }
.loading-dot { width:8px; height:8px; background:var(--color-primary); border-radius:50%; animation:pulse 1.1s ease-in-out infinite alternate; }
.recurrence-progress { margin-top:18px; }
.recurrence-progress__label { display:flex; justify-content:space-between; align-items:baseline; color:var(--color-text-muted); font-size:12px; }
.recurrence-progress__label strong { color:var(--color-text); font-size:13px; font-weight:600; }
.recurrence-progress__label strong span { color:var(--color-text-muted); font-weight:450; }
.recurrence-progress__track { margin-top:7px; height:6px; overflow:hidden; background:var(--color-surface-2); border-radius:99px; }
.recurrence-progress__track > span { display:block; height:100%; min-width:0; border-radius:inherit; background:var(--color-primary); transition:width .18s ease; }
.recurrence-list { list-style:none; margin-top:11px; }
.recurrence-row { display:grid; grid-template-columns:minmax(0,1fr) auto auto; align-items:center; gap:10px; padding:10px 0; border-top:1px solid var(--color-border-soft); }
.recurrence-row__body { min-width:0; min-height:44px; display:grid; text-align:left; grid-template-columns:auto 1fr; gap:2px 8px; }
.recurrence-row__body svg { grid-row:1/3; align-self:center; color:var(--color-text-muted); transition:transform .18s ease; }
.recurrence-row__body[aria-expanded=true] svg { transform:rotate(180deg); }
.recurrence-row__body:hover { color:var(--color-primary); }
.occurrences { grid-column:1/-1; background:var(--color-surface-2); border-radius:var(--radius-sm); }
.occurrences a { display:flex; align-items:center; gap:8px; min-height:44px; padding:6px 12px; font-size:13px; }
.occurrences a:hover { color:var(--color-primary); }
.occurrences a span:first-child { margin-right:auto; }
.recurrence-row__body strong { font-size:13px; font-weight:550; overflow-wrap:anywhere; }
.recurrence-row__next { color:var(--color-text-muted); font-size:11px; }
.recurrence-row__next--done { color:var(--color-success); }
.recurrence-row__count { color:var(--color-text-muted); font-size:12px; font-variant-numeric:tabular-nums; white-space:nowrap; }
.recurrence-checkin { padding-inline:10px; gap:5px; }
.recurrence-done { color:var(--color-success); display:grid; place-items:center; width:36px; height:36px; }
.dashboard-status { display:flex; align-items:center; gap:5px; margin-top:9px; color:var(--color-success); font-size:12px; overflow-wrap:anywhere; }
.dashboard-status--error { color:var(--color-danger); }
@keyframes pulse { to { opacity:.3; transform:scale(.75); } }
@media (prefers-reduced-motion:reduce) { .loading-dot { animation:none; } }
@media (max-width:420px) { .recurrence-row { gap:7px; } .dashboard-card__header { gap:6px; } }
</style>
