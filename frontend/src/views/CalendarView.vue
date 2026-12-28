<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch, nextTick } from "vue";
import { Check, ChevronLeft, ChevronRight } from "@lucide/vue";
import FullCalendar from "@fullcalendar/vue3";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import zhCnLocale from "@fullcalendar/core/locales/zh-cn";
import type {
  CalendarOptions,
  DatesSetArg,
  EventClickArg,
  EventInput,
} from "@fullcalendar/core";
import { itemColor, localDateKey, monthAgenda } from "@/utils/monthAgenda";
import ClothSurface from "@/components/ClothSurface.vue";
import AgendaDate from "@/components/AgendaDate.vue";
import BaseModal from "@/components/BaseModal.vue";

import { calendarNow, inclusiveCalendarEnd } from "@/utils/calendarPreferences.mjs";

import { getCalendar } from "@/api/calendar";
import { deleteEvent } from "@/api/events";
import { checkinTask, undoTask } from "@/api/rules";
import { getSettings, SettingsNotConfiguredError } from "@/api/settings";
import type { CalendarItem, EventCalendarItem } from "@/types/calendar";
import DayAgenda from "@/components/DayAgenda.vue";
import EventFormModal from "@/components/EventFormModal.vue";

const props = defineProps<{ compact?: boolean; initialDate?: string; externalBusy?: boolean }>();
const emit = defineEmits<{ tasksChanged: [] }>();
function requestedDate() {
  const date = props.initialDate;
  if (!date || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return "";
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : "";
}

const daysData = shallowRef<Record<string, CalendarItem[]>>({});
const events = shallowRef<EventInput[]>([]);
const loading = ref(false);
const loadFailed = ref(false);
const weekStartsOn = ref<1 | 7>(1);
const preferencesReady = ref(false);
const preferencesWarning = ref("");
const initialDate = ref("");
let displayClock: Intl.DateTimeFormat | undefined;

async function loadPreferences() {
  preferencesReady.value = false;
  preferencesWarning.value = "";
  weekStartsOn.value = 1;
  displayClock = undefined;
  try {
    const preferences = await getSettings();
    weekStartsOn.value = preferences.week_starts_on;
    displayClock = new Intl.DateTimeFormat("en-US", {
      timeZone: preferences.time_zone,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
  } catch (error) {
    if (!(error instanceof SettingsNotConfiguredError)) {
      preferencesWarning.value = "暂时无法应用全部设置，今天按设备日期显示。";
    }
  } finally {
    // A deep link may have changed while settings were being read.
    initialDate.value = requestedDate() || todayKey();
    selectedDate.value = initialDate.value;
    preferencesReady.value = true;
  }
}

const calendar = ref<InstanceType<typeof FullCalendar>>();
const grid = ref<HTMLElement>();
const selectedDate = ref("");
const selectedItems = computed(() => daysData.value[selectedDate.value] ?? []);
const today = ref("");
const visibleMonth = ref("");
const scheduledDays = computed(() =>
  Object.keys(daysData.value).filter(key => key.startsWith(visibleMonth.value) && daysData.value[key].length).length,
);
let curStart = "";
let curEnd = "";
let rangeRequest = 0;

function todayKey() {
  const value = calendarNow(new Date(), displayClock?.resolvedOptions().timeZone);
  return value instanceof Date ? localDateKey(value) : value.slice(0, 10);
}

watch(() => props.initialDate, () => {
  if (preferencesReady.value) selectDate(requestedDate() || todayKey(), false);
});

function syncToday() {
  if (document.hidden || !preferencesReady.value || !today.value) return;
  const date = todayKey();
  if (date === today.value) return;
  const followToday = selectedDate.value === today.value && !formOpen.value && !confirmation.value &&
    !acting.value && !props.externalBusy;
  today.value = date;
  if (followToday) {
    const changesMonth = !date.startsWith(visibleMonth.value);
    selectDate(date, false);
    if (changesMonth) return; // FullCalendar's datesSet already reloads the new range.
  }
  if (!acting.value && !props.externalBusy) void reload();
}

// Check the configured calendar day at the minute boundary, including after sleep.
let clockTimer: number;
function tick() {
  syncToday();
  clockTimer = window.setTimeout(tick, 60_000 - Date.now() % 60_000);
}
onMounted(() => {
  void loadPreferences();
  tick();
  document.addEventListener("visibilitychange", syncToday);
  window.addEventListener("focus", syncToday);
});
onUnmounted(() => {
  window.clearTimeout(clockTimer);
  document.removeEventListener("visibilitychange", syncToday);
  window.removeEventListener("focus", syncToday);
});

function toEvent(item: CalendarItem): EventInput {
  const shared = {
    title: item.title,
    extendedProps: { item },
    backgroundColor: "transparent",
    borderColor: "transparent",
  };
  if (item.type === "event") {
    return {
      ...shared, id: `event-${item.id}`, start: item.start_at,
      end: item.end_at ?? undefined, allDay: item.is_all_day,
    };
  }
  return {
    ...shared,
    id: `task-${item.rule_id}-${item.occurrence_date}`,
    start: item.time_of_day ? `${item.occurrence_date}T${item.time_of_day}` : item.occurrence_date,
    allDay: !item.time_of_day,
  };
}

async function reload(): Promise<boolean> {
  if (!curStart || !curEnd) return false;
  const request = ++rangeRequest;
  loading.value = true;
  loadFailed.value = false;
  try {
    const resp = await getCalendar(curStart, curEnd);
    if (request !== rangeRequest) return false;
    const { items, byDay } = monthAgenda(resp.days, curStart, curEnd);
    daysData.value = byDay;
    events.value = items.map(toEvent);
    return true;
  } catch {
    if (request === rangeRequest) loadFailed.value = true;
    return false;
  } finally {
    if (request === rangeRequest) loading.value = false;
  }
}

function onDatesSet(arg: DatesSetArg) {
  curStart = arg.startStr.slice(0, 10);
  curEnd = inclusiveCalendarEnd(arg.endStr);
  const first = localDateKey(arg.view.currentStart);
  const month = first.slice(0, 7);
  const previousMonth = visibleMonth.value;
  visibleMonth.value = month;
  today.value = todayKey();
  if (!selectedDate.value.startsWith(month)) {
    selectedDate.value = today.value.startsWith(month) ? today.value : first;
  }
  feedback.value = "";
  if (previousMonth && previousMonth !== month &&
    window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) {
    void nextTick(() => {
      const surface = grid.value?.querySelector<HTMLElement>(".fc-view-harness-active");
      if (!surface?.animate) return;
      surface.getAnimations().forEach(animation => animation.cancel());
      const direction = month > previousMonth ? 1 : -1;
      surface.animate(
        [{ opacity: 0.55, transform: `translateX(${direction * 7}px)` }, { opacity: 1, transform: "none" }],
        { duration: 170, easing: "cubic-bezier(.2,.75,.25,1)" },
      );
    });
  }
  void reload();
}

function goToday() {
  today.value = todayKey();
  selectDate(today.value);
}

function selectDate(date: string, reveal = true) {
  selectedDate.value = date;
  if (!date.startsWith(visibleMonth.value)) calendar.value?.getApi().gotoDate(date);
  if (!reveal || window.innerWidth > 760) return;
  void nextTick(() => {
    const agenda = document.getElementById("day-agenda");
    agenda?.focus({ preventScroll: true });
    agenda?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  });
}

function onEventClick(arg: EventClickArg) {
  // A continuous event may cover several cells in the same row.
  const cell = arg.el.closest<HTMLElement>(".fc-daygrid-day");
  const cells = cell?.parentElement?.querySelectorAll<HTMLElement>("[data-date]");
  const underPointer = Array.from(cells ?? []).find(el => {
    const box = el.getBoundingClientRect();
    return box.left <= arg.jsEvent.clientX && arg.jsEvent.clientX < box.right;
  });
  selectDate(underPointer?.dataset.date ?? arg.el.closest<HTMLElement>("[data-date]")?.dataset.date
    ?? arg.event.startStr.slice(0, 10));
}

// FullCalendar owns the cells. Give the selected date the grid's single Tab stop.
function syncCell(el: HTMLElement) {
  const selected = el.dataset.date === selectedDate.value;
  el.tabIndex = selected ? 0 : -1;
  el.setAttribute("aria-selected", String(selected));
  const key = el.dataset.date ?? "";
  const count = daysData.value[key]?.length;
  el.setAttribute("aria-label", count ? `${key}，${count} 项安排` : key);
}
watch([selectedDate, daysData], () => {
  grid.value?.querySelectorAll<HTMLElement>(".fc-daygrid-day").forEach(syncCell);
}, { flush: "post" });

watch(selectedDate, () => {
  feedback.value = "";
  actionError.value = "";
}, { flush: "post" });

async function navigateGrid(event: KeyboardEvent) {
  const cell = event.target as HTMLElement;
  if (!cell.matches(".fc-daygrid-day") || !cell.dataset.date) return;
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    selectDate(cell.dataset.date);
    document.getElementById("day-agenda")?.focus({ preventScroll: true });
    return;
  }
  const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  if (!Object.hasOwn(offsets, event.key)) return;
  event.preventDefault();
  const next = new Date(cell.dataset.date + "T12:00:00");
  next.setDate(next.getDate() + offsets[event.key]);
  const key = localDateKey(next);
  selectDate(key, false);
  await nextTick();
  grid.value?.querySelector<HTMLElement>(`.fc-daygrid-day[data-date="${key}"]`)?.focus();
}

const formOpen = ref(false);
const formEditing = ref<EventCalendarItem | null>(null);
const feedback = ref("");
const actionError = ref("");
const acting = ref(false);
const targetName = ref("");
const confirmation = ref<"删除事件" | "撤销打卡" | "">("");
let pendingAction: () => Promise<void>;
type ExpectedTaskStatus = { ruleId: number; date: string; status: "completed" | "withdrawn" };
let pendingTaskStatus: ExpectedTaskStatus | undefined;

function openForm(item: EventCalendarItem | null) {
  formEditing.value = item;
  formOpen.value = true;
  feedback.value = "";
  actionError.value = "";
}
function onSaved() {
  feedback.value = "事件已保存";
  void refreshAfterAction(selectedDate.value);
}

async function refreshAfterAction(date: string) {
  await reload();
  await nextTick();
  // The original control may have gone away after deleting or moving an event.
  if (selectedDate.value === date && document.activeElement === document.body) {
    grid.value?.parentElement?.querySelector<HTMLElement>("#day-agenda")?.focus({ preventScroll: true });
  }
}

function confirmAction(
  title: "删除事件" | "撤销打卡",
  name: string,
  action: () => Promise<void>,
  expected?: ExpectedTaskStatus,
) {
  targetName.value = name;
  confirmation.value = title;
  pendingAction = action;
  pendingTaskStatus = expected;
  actionError.value = "";
}
async function runAction(action: () => Promise<void>, expected?: ExpectedTaskStatus) {
  if (acting.value || loading.value || props.externalBusy) return;
  const date = selectedDate.value;
  const taskStatus = expected ?? pendingTaskStatus;
  acting.value = true;
  actionError.value = "";
  feedback.value = "";
  try {
    await action();
    if (confirmation.value !== "删除事件") emit("tasksChanged");
    if (selectedDate.value === date) {
      feedback.value = confirmation.value === "删除事件" ? "事件已删除"
        : confirmation.value === "撤销打卡" ? "已撤销打卡" : "打卡完成";
    }
    confirmation.value = "";
    pendingTaskStatus = undefined;
    await refreshAfterAction(date);
  } catch {
    if (confirmation.value !== "删除事件") emit("tasksChanged");
    const refreshed = taskStatus ? await reload() : false;
    if (selectedDate.value === date) {
      const confirmed = refreshed && daysData.value[taskStatus?.date ?? ""]?.some(item =>
        item.type === "task" && item.rule_id === taskStatus?.ruleId &&
        item.occurrence_date === taskStatus?.date && item.status === taskStatus?.status,
      );
      if (confirmed && taskStatus) {
        feedback.value = taskStatus.status === "completed" ? "打卡已完成，日历状态已核对。" : "撤销已完成，日历状态已核对。";
        actionError.value = "";
        confirmation.value = "";
        pendingTaskStatus = undefined;
      } else {
        actionError.value = refreshed
          ? "操作结果未确认，已刷新日历。请核对当前状态后再操作。"
          : "读取日历失败，操作结果仍未确认，请刷新日历核对。";
      }
    }
  } finally {
    acting.value = false;
  }
}

const calendarOptions = computed<CalendarOptions>(() => ({
  plugins: [dayGridPlugin, interactionPlugin],
  initialView: "dayGridMonth",
  initialDate: initialDate.value,
  height: "auto",
  firstDay: weekStartsOn.value === 7 ? 0 : 1,
  now: () => calendarNow(new Date(), displayClock?.resolvedOptions().timeZone),
  locale: zhCnLocale,
  headerToolbar: false,
  events: events.value,
  datesSet: onDatesSet,
  dateClick: arg => selectDate(arg.dateStr),
  eventClick: onEventClick,
  dayCellDidMount: arg => syncCell(arg.el),
  // Untimed ends must not let FullCalendar's default hour spill into tomorrow.
  defaultTimedEventDuration: { milliseconds: 1 },
  eventInteractive: false,
  dayMaxEvents: 3,
  moreLinkClick: arg => {
    selectDate(localDateKey(arg.date));
    return "popover";
  },
  fixedWeekCount: false,
  eventDisplay: "block",
  eventTimeFormat: { hour: "2-digit", minute: "2-digit", hour12: false },
}));

function evItem(arg: { event: { extendedProps: Record<string, unknown> } }): CalendarItem {
  return arg.event.extendedProps.item as CalendarItem;
}
defineExpose({ refresh: reload, today, selectedDate, weekStartsOn, acting });
</script>

<template>
  <div class="calendar-page" :class="{ 'calendar-page--compact': props.compact }">
    <header v-if="!props.compact" class="page-heading calendar-heading">
      <div>
        <span class="eyebrow">MY CALENDAR</span>
        <h1>日历</h1>
        <p v-if="!loading && !loadFailed && visibleMonth && scheduledDays">
          {{ Number(visibleMonth.slice(5)) }} 月共 {{ scheduledDays }} 天有安排
        </p>
        <p v-else>选一天，安排你的时间。</p>
      </div>
      <ClothSurface />
    </header>
    <div v-if="preferencesWarning" class="error-banner" role="alert">
      {{ preferencesWarning }}
      <button class="btn btn--sm" @click="loadPreferences">重试设置</button>
    </div>
    <div v-if="loadFailed" class="error-banner" role="alert">
      日历加载失败，已有安排可能未更新。
      <button class="btn btn--sm" @click="reload">重试加载</button>
    </div>

    <div v-if="preferencesReady" class="calendar-layout">
      <section ref="grid" class="calendar-surface surface-card" aria-label="月历" @keydown="navigateGrid">
        <header class="month-toolbar">
          <h2 class="fc-toolbar-title" aria-live="polite">
            {{ visibleMonth ? visibleMonth.slice(0, 4) + "年" + Number(visibleMonth.slice(5)) + "月" : "" }}
          </h2>
          <button type="button" class="btn fc-goToday-button" aria-label="回到今天" @click="goToday">今天</button>
          <button type="button" class="btn fc-prev-button" aria-label="上个月" @click="calendar?.getApi().prev()">
            <ChevronLeft :size="19" aria-hidden="true" />
          </button>
          <button type="button" class="btn fc-next-button" aria-label="下个月" @click="calendar?.getApi().next()">
            <ChevronRight :size="19" aria-hidden="true" />
          </button>
        </header>
        <FullCalendar ref="calendar" :options="calendarOptions">
          <template #dayCellContent="{ date }">
            <span>{{ date.getDate() }}</span>
            <span class="day-dots" aria-hidden="true">
              <i v-for="(item, i) in daysData[localDateKey(date)]?.slice(0, 3)"
                :key="i" :style="{ backgroundColor: itemColor(item) }" />
            </span>
          </template>
          <template #eventContent="arg">
            <div class="ev" :class="'ev--' + (arg.event.extendedProps.item.status ?? 'event')"
              :style="{ '--tag': itemColor(evItem(arg)) }" :title="arg.event.title">
              <span v-if="arg.timeText" class="ev__time">{{ arg.timeText }}</span>
              <span class="ev__title">{{ arg.event.title }}</span>
              <Check v-if="arg.event.extendedProps.item.status === 'completed'" :size="13" aria-label="已完成" />
            </div>
          </template>
        </FullCalendar>
      </section>

      <section id="day-agenda" class="agenda-surface surface-card" tabindex="-1" aria-labelledby="agenda-date">
        <AgendaDate v-if="selectedDate" :date="selectedDate" :today="selectedDate === today" />
        <DayAgenda
          :key="selectedDate"
          :date="selectedDate"
          :today="selectedDate === today"
          :items="selectedItems"
          :loading="loading"
          :error="loadFailed"
          :busy="acting || props.externalBusy || loading || loadFailed"
          :feedback="feedback"
          :action-error="confirmation ? '' : actionError"
          @retry="actionError = ''; reload()"
          @create-event="openForm(null)"
          @edit-event="openForm"
          @delete-event="item => confirmAction('删除事件', item.title, () => deleteEvent(item.id))"
          @checkin="(id, date) => runAction(() => checkinTask(id, date), { ruleId: id, date, status: 'completed' })"
          @undo="item => confirmAction('撤销打卡', item.title,
            () => undoTask(item.rule_id, item.occurrence_date),
            { ruleId: item.rule_id, date: item.occurrence_date, status: 'withdrawn' })"
        />
      </section>
    </div>

    <div v-else class="calendar-loading" role="status">正在准备日历…</div>
    <EventFormModal :open="formOpen" :date="selectedDate" :editing="formEditing"
      @close="formOpen = false" @saved="onSaved" />
    <BaseModal danger :open="!!confirmation" :title="confirmation" :busy="acting"
      @close="confirmation = ''; pendingTaskStatus = undefined; actionError = ''">
      <p class="confirm-target">{{ targetName }}</p>
      <p class="confirm-detail">{{ confirmation === '删除事件'
        ? '确定从日历中删除整个事件吗？删除后无法在此恢复。'
        : '撤销后，这一天不能再次打卡。确定撤销吗？' }}</p>
      <p v-if="actionError" role="alert" class="error-banner">{{ actionError }}</p>
      <template #footer>
        <button class="btn btn--ghost" :disabled="acting"
          @click="confirmation = ''; pendingTaskStatus = undefined; actionError = ''">取消</button>
        <button class="btn btn--danger" :disabled="acting" @click="runAction(pendingAction)">
          {{ acting ? "处理中…" : confirmation }}
        </button>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.calendar-heading { padding-block: 8px; }
.calendar-heading > div { flex: none; }
.calendar-heading .cloth-surface { margin-right: clamp(0px, 3vw, 48px); }
.confirm-target { font-weight: 600; overflow-wrap: anywhere; }
.confirm-detail { color: var(--color-text-muted); font-size: 14px; margin: 8px 0 0; }
.confirm-detail + .error-banner { margin: 12px 0 0; }
.calendar-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(292px, 26vw, 360px);
  align-items: start;
  gap: var(--surface-gap);
}
.calendar-surface, .agenda-surface, .calendar-loading {
  min-width: 0;
  background: var(--color-surface);
}
.calendar-surface { overflow: hidden; }
.agenda-surface {
  position: sticky;
  top: 20px;
  overflow: clip;
  max-height: calc(100dvh - var(--header-h) - 40px);
  display: flex;
  flex-direction: column;
}
.agenda-surface > :first-child { flex: none; }
.calendar-loading {
  display: grid;
  min-height: 280px;
  place-items: center;
  color: var(--color-text-muted);
}
.error-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  background: var(--color-danger-soft);
  color: var(--color-danger);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  margin-bottom: var(--space-4);
  font-size: 14px;
}
.error-banner .btn { flex: none; }
.calendar-surface {
  container-type: inline-size;
}
.calendar-surface :deep(.fc) {
  --fc-border-color: var(--color-border-soft);
  --fc-page-bg-color: var(--color-surface);
  --fc-neutral-bg-color: var(--color-surface-2);
  --fc-today-bg-color: transparent;
  color: var(--color-text);
  font-size: 14px;
}
.month-toolbar {
  display: flex;
  align-items: center;
  min-height: 76px;
  padding-inline: var(--surface-padding);
  gap: var(--space-2);
}
.fc-toolbar-title {
  margin-right: auto;
  font-size: clamp(20px, 1.6vw, 24px);
  letter-spacing: -.035em;
  font-weight: 650;
}
.month-toolbar .btn {
  padding: 0;
  background: transparent;
  min-width: 44px;
}
.month-toolbar .btn:hover { background: var(--color-surface-2); color: var(--color-primary); }
.month-toolbar .fc-goToday-button {
  padding-inline: 15px;
  color: var(--color-primary);
  background: var(--color-primary-soft);
  border-color: transparent;
  font-weight: 550;
}
.calendar-surface :deep(.fc .fc-scrollgrid) {
  overflow: hidden;
  border-left: none;
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
}
.calendar-surface :deep(.fc .fc-scrollgrid tr > :last-child) { border-right: none; }
.calendar-surface :deep(.fc .fc-scrollgrid-section:last-child > td),
.calendar-surface :deep(.fc .fc-scrollgrid-sync-table tr:last-child > td) { border-bottom: none; }
.calendar-surface :deep(.fc .fc-col-header-cell) {
  background: var(--color-surface-2);
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-muted);
  padding-block: 9px;
}
.calendar-surface :deep(.fc .fc-daygrid-day) {
  cursor: pointer;
  scroll-margin-block: 6px;
}
.calendar-surface :deep(.fc .fc-daygrid-day-frame::before) {
  content: "";
  position: absolute;
  inset: 3px;
  border-radius: var(--radius-sm);
  transition: background-color .15s, box-shadow .15s;
}
.calendar-surface :deep(.fc .fc-daygrid-day:hover .fc-daygrid-day-frame::before) { background: var(--color-surface-2); }
.calendar-surface :deep(.fc .fc-daygrid-day[aria-selected=true] .fc-daygrid-day-frame::before) {
  background: var(--color-primary-soft);
  box-shadow: inset 0 0 0 1.5px var(--color-primary);
}
.calendar-surface :deep(.fc .fc-daygrid-day:focus-visible) {
  outline: 2px dashed var(--color-text);
  outline-offset: -4px;
}
.calendar-surface :deep(.fc .fc-daygrid-day-frame) {
  min-height: clamp(82px, calc((100dvh - 310px) / 5), 136px);
}
.calendar-surface :deep(.fc .fc-daygrid-day-top) {
  flex-direction: row;
  padding: 6px 6px 2px;
}
.calendar-surface :deep(.fc .fc-daygrid-day-number) {
  width: 28px;
  height: 28px;
  padding: 0;
  display: grid;
  place-items: center;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  border-radius: 50%;
}
.calendar-surface :deep(.fc .fc-day-other .fc-daygrid-day-top) { opacity: .48; }
.calendar-surface :deep(.fc :is(.fc-day-sat, .fc-day-sun)) { color: var(--color-primary); }
.calendar-surface :deep(.fc .fc-day-today .fc-daygrid-day-number) {
  background: var(--color-primary);
  color: var(--color-primary-contrast);
}
.calendar-surface :deep(.fc .fc-daygrid-day-events) { margin-bottom: 5px; }
.calendar-surface :deep(.fc .fc-daygrid-event) {
  border: none;
  border-radius: 7px;
  margin-inline: 4px;
  margin-top: 2px;
}
.calendar-surface :deep(.fc .fc-daygrid-more-link) {
  margin-left: 6px;
  color: var(--color-text-muted);
}
.calendar-surface :deep(.fc .fc-popover) {
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-2);
  overflow: hidden;
  color: var(--color-text);
}
.calendar-surface :deep(.fc .fc-popover-header) { padding: 8px; }
.ev {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 5px;
  border-left: 3px solid var(--tag);
  background: color-mix(in srgb, var(--tag) 16%, var(--color-surface));
  color: var(--color-text);
  font-size: 12px;
  line-height: 1.4;
  overflow: hidden;
  cursor: pointer;
  border-radius: 7px;
}
.ev:hover { background: color-mix(in srgb, var(--tag) 25%, var(--color-surface-2)); }
.ev__title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ev__time { font-size: 11px; font-variant-numeric: tabular-nums; }
.ev--done, .ev--completed, .ev--withdrawn { color: var(--color-text-muted); }
.ev--withdrawn .ev__title { text-decoration: line-through; }
.agenda-surface :deep(.agenda) { animation: reveal-agenda .19s ease-out; }
@keyframes reveal-agenda {
  from { opacity: .35; transform: translateY(5px); }
}
.calendar-page--compact .calendar-layout { align-items: stretch; }
.calendar-page--compact .agenda-surface { top: 16px; max-height: min(66dvh, 720px); }
.calendar-page--compact .calendar-surface :deep(.fc .fc-daygrid-day-frame) {
  min-height: clamp(68px, calc((100dvh - 448px) / 5), 108px);
}
.day-dots { display: none; }
@container (max-width: 700px) {
  .ev__time { display: none; }
}
@media (max-width: 760px), (max-height: 530px) {
  .agenda-surface, .calendar-page--compact .agenda-surface { position: static; max-height: none; }
}
@media (max-width: 760px) {
  .calendar-layout { grid-template-columns: minmax(0, 1fr); }
  .calendar-heading .cloth-surface { margin-right: 0; max-width: 44%; }
  .calendar-heading p { font-size: 12px; }
  .agenda-surface { scroll-margin-top: 4px; }
  .month-toolbar { min-height: 66px; }
  .fc-toolbar-title { font-size: 20px; }
  .month-toolbar .fc-goToday-button { padding-inline: 10px; }
  .calendar-surface :deep(.fc .fc-col-header-cell) { font-size: 12px; padding-block: 6px; }
  .calendar-surface :deep(.fc .fc-daygrid-day-frame) { min-height: clamp(46px, 13vw, 68px); }
  .calendar-surface :deep(.fc .fc-daygrid-day-top) {
    padding: 0;
    position: absolute;
    inset: 0;
    align-items: center;
    justify-content: center;
  }
  .calendar-surface :deep(.fc .fc-daygrid-day-number) { margin-bottom: 8px; }
  .calendar-surface :deep(.fc .fc-daygrid-day-events) { display: none; }
  .day-dots {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(50% + 13px);
    display: flex;
    gap: 3px;
    justify-content: center;
  }
  .day-dots i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    box-shadow: 0 0 0 1px var(--color-border);
  }
  .error-banner { align-items: flex-start; flex-direction: column; }
  .calendar-page--compact .agenda-surface { max-height: none; }
  .calendar-page--compact .calendar-surface :deep(.fc .fc-daygrid-day-frame) {
    min-height: clamp(48px, 13vw, 72px);
  }
}
@container (max-width: 480px) {
  .month-toolbar { padding-inline: 10px; gap: 6px; }
  .fc-toolbar-title { font-size: 18px; }
  .month-toolbar .fc-goToday-button { padding-inline: 9px; }
  .calendar-surface :deep(.fc .fc-col-header-cell) { font-size: 12px; }
  .ev { font-size: 11px; padding: 2px 3px; }
}
@media (min-width: 761px) and (max-width: 1140px) {
  .calendar-layout { grid-template-columns: minmax(0, 1fr) clamp(260px, 29vw, 302px); }
}
</style>
