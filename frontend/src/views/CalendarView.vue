<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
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
import type { DateClickArg } from "@fullcalendar/interaction";

import { calendarNow, inclusiveCalendarEnd } from "@/utils/calendarPreferences.mjs";

import { getCalendar } from "@/api/calendar";
import { deleteEvent } from "@/api/events";
import { checkinTask, undoTask } from "@/api/rules";
import { getSettings, SettingsNotConfiguredError } from "@/api/settings";
import type { CalendarItem, EventCalendarItem } from "@/types/calendar";
import DayDetailDrawer from "@/components/DayDetailDrawer.vue";
import EventFormModal from "@/components/EventFormModal.vue";

const daysData = ref<Record<string, CalendarItem[]>>({});
const events = shallowRef<EventInput[]>([]);
const loading = ref(false);
const errorMsg = ref("");
const weekStartsOn = ref<1 | 7>(1);
const preferencesReady = ref(false);
const preferencesWarning = ref("");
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
    preferencesReady.value = true;
  }
}

onMounted(loadPreferences);

const drawerOpen = ref(false);
const selectedDate = ref("");
const selectedItems = computed<CalendarItem[]>(
  () => daysData.value[selectedDate.value] ?? [],
);

function toEvents(days: Record<string, CalendarItem[]>): EventInput[] {
  const out: EventInput[] = [];
  for (const [, items] of Object.entries(days)) {
    for (const it of items) {
      if (it.type === "event") {
        out.push({
          id: `event-${it.id}`,
          title: it.title,
          start: it.start_at,
          end: it.end_at ?? undefined,
          allDay: it.is_all_day,
          backgroundColor: it.tags[0]?.color ?? "#4f8cff",
          borderColor: "transparent",
          extendedProps: { item: it },
        });
      } else {
        out.push({
          id: `task-${it.rule_id}-${it.occurrence_date}`,
          title: it.title,
          // Combine date + time so FullCalendar shows the real time (e.g.
          // 18:00) instead of defaulting a date-only timed event to 00:00.
          start: it.time_of_day
            ? `${it.occurrence_date}T${it.time_of_day}`
            : it.occurrence_date,
          allDay: !it.time_of_day,
          backgroundColor: it.tag?.color ?? "#3a3f4b",
          borderColor: "transparent",
          extendedProps: { item: it },
        });
      }
    }
  }
  return out;
}

let rangeRequest = 0;
async function loadRange(start: string, end: string) {
  const request = ++rangeRequest;
  loading.value = true;
  errorMsg.value = "";
  try {
    const resp = await getCalendar(start, end);
    if (request !== rangeRequest) return;
    daysData.value = resp.days;
    events.value = toEvents(resp.days);
  } catch (e) {
    if (request !== rangeRequest) return;
    errorMsg.value = e instanceof Error ? e.message : String(e);
  } finally {
    if (request === rangeRequest) loading.value = false;
  }
}

// Track the visible range so we can refetch after an event mutation.
const curStart = ref("");
const curEnd = ref("");

function onDatesSet(arg: DatesSetArg) {
  curStart.value = arg.startStr.slice(0, 10);
  // FullCalendar reports an exclusive end, while the API accepts an inclusive end date.
  curEnd.value = inclusiveCalendarEnd(arg.endStr);
  loadRange(curStart.value, curEnd.value);
}
function reload() {
  if (curStart.value && curEnd.value) loadRange(curStart.value, curEnd.value);
}
function onDateClick(arg: DateClickArg) {
  selectedDate.value = arg.dateStr;
  drawerOpen.value = true;
}
function onEventClick(arg: EventClickArg) {
  selectedDate.value = arg.event.startStr.slice(0, 10);
  drawerOpen.value = true;
}

// ---- event create / edit / delete ----
const formOpen = ref(false);
const formEditing = ref<EventCalendarItem | null>(null);

function onCreateEvent() {
  formEditing.value = null;
  formOpen.value = true;
}
function onEditEvent(item: EventCalendarItem) {
  formEditing.value = item;
  formOpen.value = true;
}
async function onDeleteEvent(id: number) {
  if (!confirm("删除这个事件？")) return;
  try {
    await deleteEvent(id);
    reload();
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e));
  }
}

// ---- task check-in / undo ----
async function onCheckin(ruleId: number, date: string) {
  try {
    await checkinTask(ruleId, date);
    reload();
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e));
  }
}
async function onUndo(ruleId: number, date: string) {
  if (!confirm("撤销打卡？此操作不可恢复（撤销后无法再打卡这一天）。")) return;
  try {
    await undoTask(ruleId, date);
    reload();
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e));
  }
}

const calendarOptions = computed<CalendarOptions>(() => ({
  plugins: [dayGridPlugin, interactionPlugin],
  initialView: "dayGridMonth",
  height: "auto",
  firstDay: weekStartsOn.value === 7 ? 0 : 1,
  now: () => calendarNow(new Date(), displayClock?.resolvedOptions().timeZone),
  locale: zhCnLocale,
  headerToolbar: { left: "prev,next today", center: "title", right: "" },
  events: events.value,
  datesSet: onDatesSet,
  dateClick: onDateClick,
  eventClick: onEventClick,
  dayMaxEvents: 4,
  fixedWeekCount: false,
  // Render timed events as filled blocks too (not the default dot+text), so
  // the tag color shows consistently for every item.
  eventDisplay: "block",
  // 24h HH:mm instead of the locale's terse "18时".
  eventTimeFormat: { hour: "2-digit", minute: "2-digit", hour12: false },
}));

// FullCalendar's slot arg is loosely typed across versions; read our payload
// through a small helper rather than fighting the wrapper's generics.
function evItem(arg: unknown): CalendarItem {
  return (arg as { event: { extendedProps: { item: CalendarItem } } }).event
    .extendedProps.item;
}
function evDone(arg: unknown): boolean {
  const it = evItem(arg);
  return it.type === "task" && it.status === "completed";
}
function evWithdrawn(arg: unknown): boolean {
  const it = evItem(arg);
  return it.type === "task" && it.status === "withdrawn";
}
function evTitle(arg: unknown): string {
  return (arg as { event: { title: string } }).event.title;
}
function evTime(arg: unknown): string {
  return (arg as { timeText?: string }).timeText ?? "";
}
</script>

<template>
  <div class="calendar-page">
    <div class="calendar-head">
      <h1 class="calendar-h1">日历</h1>
      <span v-if="loading || !preferencesReady" class="calendar-loading">加载中…</span>
    </div>

    <div v-if="preferencesWarning" class="error-banner" role="alert">
      {{ preferencesWarning }}
      <button class="btn btn--sm" @click="loadPreferences">重试设置</button>
    </div>
    <div v-if="errorMsg" class="error-banner" role="alert">
      日历加载失败，请检查网络后重试。
      <button class="btn btn--sm" @click="reload">重试加载</button>
    </div>

    <div v-if="preferencesReady" class="calendar-wrap">
      <FullCalendar :options="calendarOptions">
        <template #eventContent="arg">
          <div
            class="ev"
            :class="{ 'ev--done': evDone(arg), 'ev--withdrawn': evWithdrawn(arg) }"
          >
            <span v-if="evTime(arg)" class="ev__time">{{ evTime(arg) }}</span>
            <span class="ev__title">{{ evTitle(arg) }}</span>
            <span v-if="evDone(arg)" class="ev__check">✓</span>
          </div>
        </template>
      </FullCalendar>
    </div>

    <DayDetailDrawer
      :open="drawerOpen"
      :date="selectedDate"
      :items="selectedItems"
      @close="drawerOpen = false"
      @create-event="onCreateEvent"
      @edit-event="onEditEvent"
      @delete-event="onDeleteEvent"
      @checkin="onCheckin"
      @undo="onUndo"
    />

    <EventFormModal
      :open="formOpen"
      :date="selectedDate"
      :editing="formEditing"
      @close="formOpen = false"
      @saved="reload"
    />
  </div>
</template>

<style scoped>
.calendar-head {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}
.calendar-h1 {
  font-size: 22px;
  font-weight: 700;
}
.calendar-loading {
  font-size: 13px;
  color: var(--color-text-muted);
}
.error-banner {
  background: rgba(239, 68, 68, 0.12);
  color: var(--color-danger);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  margin-bottom: var(--space-4);
  font-size: 14px;
}

/* custom event chip */
.ev {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 4px;
  overflow: hidden;
  cursor: pointer;
}
.ev__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}
.ev__time {
  font-size: 11px;
  opacity: 0.85;
  flex-shrink: 0;
}
.ev__check {
  font-weight: 700;
}
.ev--done {
  opacity: 0.7;
}
.ev--withdrawn .ev__title {
  text-decoration: line-through;
  opacity: 0.55;
}

/* dark-theme FullCalendar via CSS variables */
.calendar-wrap :deep(.fc) {
  --fc-border-color: var(--color-border);
  --fc-page-bg-color: var(--color-bg);
  --fc-neutral-bg-color: var(--color-surface);
  --fc-today-bg-color: rgba(79, 140, 255, 0.1);
  --fc-button-text-color: var(--color-text);
  --fc-button-bg-color: var(--color-surface-2);
  --fc-button-border-color: var(--color-border);
  --fc-button-hover-bg-color: var(--color-surface);
  --fc-button-hover-border-color: var(--color-border);
  --fc-button-active-bg-color: var(--color-primary);
  --fc-button-active-border-color: var(--color-primary);
  color: var(--color-text);
}
.calendar-wrap :deep(.fc .fc-col-header-cell-cushion),
.calendar-wrap :deep(.fc .fc-daygrid-day-number) {
  color: var(--color-text-muted);
  text-decoration: none;
}
.calendar-wrap :deep(.fc .fc-toolbar-title) {
  font-size: 18px;
}
.calendar-wrap :deep(.fc .fc-button) {
  text-transform: none;
  box-shadow: none;
}
.calendar-wrap :deep(.fc .fc-daygrid-event) {
  border-radius: var(--radius-sm);
  padding: 1px 0;
}

@media (max-width: 600px) {
  .calendar-wrap :deep(.fc .fc-toolbar) {
    flex-direction: column;
    gap: var(--space-2);
  }
}
</style>
