<script setup lang="ts">
import { computed } from "vue";
import { CalendarDays, CheckCircle2, Moon, Pencil, Plus, Sunrise, Sun, Trash2, Undo2 } from "@lucide/vue";
import type {
  CalendarItem,
  EventCalendarItem,
  TaskCalendarItem,
} from "@/types/calendar";

import { itemColor } from "@/utils/monthAgenda";
import { agendaTime, groupAgendaItems } from "@/utils/dayAgenda";

const props = defineProps<{
  date: string;
  today?: boolean;
  items: CalendarItem[];
  loading: boolean;
  error: boolean;
  busy: boolean;
  feedback: string;
  actionError: string;
}>();
const sections = computed(() => groupAgendaItems(props.items, props.date));
const counts = computed(() => {
  let events = 0;
  let pending = 0;
  for (const item of props.items) {
    if (item.type === "event") events++;
    else if (item.status === "pending") pending++;
  }
  return { events, pending, hasTasks: events < props.items.length };
});

defineEmits<{
  retry: [];
  "create-event": [];
  "edit-event": [item: EventCalendarItem];
  "delete-event": [item: EventCalendarItem];
  checkin: [ruleId: number, date: string];
  undo: [item: TaskCalendarItem];
}>();

function isEvent(it: CalendarItem): it is EventCalendarItem {
  return it.type === "event";
}
function isTask(it: CalendarItem): it is TaskCalendarItem {
  return it.type === "task";
}

function timeLabel(it: CalendarItem): string {
  if (it.type === "event" && it.start_at.slice(0, 10) < props.date) return "跨日";
  return agendaTime(it, props.date) || "全天";
}

const STATUS_TEXT: Record<TaskCalendarItem["status"], string> = {
  pending: "待完成",
  completed: "已完成",
  withdrawn: "已撤销",
};
</script>

<template>
  <div class="agenda">
    <header class="agenda-header">
      <div>
        <h3>{{ today ? "今日安排" : "当日安排" }} <span v-if="!loading && !error">{{ items.length }}</span></h3>
        <p v-if="!loading && !error && counts.hasTasks" class="agenda-summary">
          待打卡 {{ counts.pending }} · 事件 {{ counts.events }}
        </p>
      </div>
      <button class="btn btn--primary btn--sm" type="button" :disabled="busy" @click="$emit('create-event')">
        <Plus :size="16" aria-hidden="true" />
        新建事件
      </button>
    </header>
    <p v-if="feedback" class="success" role="status">{{ feedback }}</p>
    <p v-if="loading" class="agenda-state" role="status">正在读取当天安排…</p>
    <div v-else-if="error || actionError" class="agenda-state failed" role="alert">
      <p>{{ actionError || "暂时无法更新当天安排。" }}</p>
      <button class="btn btn--sm" type="button" @click="$emit('retry')">刷新日历</button>
    </div>
    <div v-else-if="!items.length" class="agenda-state empty">
      <svg aria-hidden="true" width="100" height="64" viewBox="0 0 100 64"
        fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">
        <path d="M3 48q15 11 28-4c11-16-14-17-10-3q6 19 32 2" stroke-dasharray="3 4" />
        <path d="M35 25L91 6 74 51 60 38 51 45V33Z" fill="var(--color-primary-soft)" />
        <path d="M51 33L91 6 57 35l-6 10m6-10 3 3M22 10v10m-5-5h10M90 40v6m-3-3h6" />
      </svg>
      <p>这一天还没有安排</p>
    </div>
    <div v-if="items.length" class="agenda-sections" role="group" aria-label="当天安排列表">
      <section v-for="section in sections" :key="section.key" class="agenda-section"
        :aria-labelledby="'agenda-period-' + section.key">
        <h4 :id="'agenda-period-' + section.key" class="agenda-section__heading">
          <CalendarDays v-if="section.key === 'all-day'" :size="15" aria-hidden="true" />
          <Sunrise v-else-if="section.key === 'morning'" :size="15" aria-hidden="true" />
          <Sun v-else-if="section.key === 'afternoon'" :size="15" aria-hidden="true" />
          <Moon v-else :size="15" aria-hidden="true" />
          {{ section.label }}
          <span>{{ section.items.length }}</span>
        </h4>
        <ul class="item-list">
          <li v-for="it in section.items"
            :key="it.type === 'event' ? `event-${it.id}` : `task-${it.rule_id}-${it.occurrence_date}`"
            class="item" :style="{ '--item-color': itemColor(it) }">
            <div class="item__time">{{ timeLabel(it) }}</div>
            <div class="item__main">
              <h5 class="item__title" :class="{ 'item__title--withdrawn': isTask(it) && it.status === 'withdrawn' }">
                {{ it.title }}
              </h5>
              <div v-if="isTask(it)" class="item__meta">
                <span class="badge" :class="`badge--${it.status}`">{{ STATUS_TEXT[it.status] }}</span>
                <span v-if="it.duration_minutes">{{ it.duration_minutes }} 分钟</span>
                <span v-if="it.category">{{ it.category }}</span>
                <span v-if="it.tag" class="chip">{{ it.tag.name }}</span>
              </div>
              <div v-else class="item__meta">
                <span class="badge">事件</span>
                <span v-for="tag in it.tags" :key="tag.id" class="chip" :style="{ '--tag': tag.color }">
                  {{ tag.name }}
                </span>
              </div>
              <p v-if="isEvent(it) && it.description" class="item__desc">{{ it.description }}</p>
              <p v-if="isTask(it) && it.notes" class="item__desc">{{ it.notes }}</p>
              <div v-if="isTask(it)" class="item__actions">
                <button v-if="it.status === 'pending'" class="btn btn--sm checkin" type="button"
                  :disabled="busy" :aria-label="'打卡完成 ' + it.title"
                  @click="$emit('checkin', it.rule_id, it.occurrence_date)">
                  <CheckCircle2 :size="16" aria-hidden="true" />打卡完成
                </button>
                <button v-else-if="it.status === 'completed'" class="btn btn--ghost btn--sm" type="button"
                  :disabled="busy" :aria-label="'撤销打卡 ' + it.title" @click="$emit('undo', it)">
                  <Undo2 :size="16" aria-hidden="true" />撤销打卡
                </button>
                <span v-else>已撤销（不可恢复）</span>
              </div>
              <div v-else class="item__actions">
                <button class="btn btn--ghost btn--sm" type="button" :disabled="busy"
                  :aria-label="'编辑事件 ' + it.title" @click="$emit('edit-event', it)">
                  <Pencil :size="15" aria-hidden="true" />编辑
                </button>
                <button class="btn btn--ghost btn--sm delete-button" type="button" :disabled="busy"
                  :aria-label="'删除事件 ' + it.title" @click="$emit('delete-event', it)">
                  <Trash2 :size="15" aria-hidden="true" />删除
                </button>
              </div>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.agenda {
  --inset: var(--surface-padding);
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  scroll-padding-top: 92px;
}
.agenda-header {
  position: sticky;
  z-index: 1;
  top: 0;
  padding: 16px var(--inset);
  background: var(--color-surface);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  border-bottom: 1px solid var(--color-border);
}
.agenda-header h3 { font-size: 16px; font-weight: 600; }
.agenda-header span {
  display: inline-grid;
  place-items: center;
  padding-inline: 6px;
  min-width: 22px;
  min-height: 22px;
  background: var(--color-surface-2);
  border-radius: 7px;
  font-size: 13px;
  color: var(--color-text-muted);
  vertical-align: 1px;
}
.agenda-header .btn { padding-inline: 12px; gap: 5px; flex: none; }
.agenda-summary { margin-top: 4px; font-size: 12px; color: var(--color-text-muted); }
.agenda-state {
  display: grid;
  place-items: center;
  align-content: center;
  gap: var(--space-3);
  padding: 24px 12px;
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: center;
}
.empty { min-height: 212px; }
.empty svg { color: var(--color-primary); }
.failed, .delete-button:enabled:hover { color: var(--color-danger); }
.success { font-size: 13px; color: var(--color-success); padding: 12px var(--inset) 0; }
.agenda-sections { padding: 4px var(--inset) 12px; }
.agenda-section { margin-top: 9px; }
.agenda-section__heading {
  display: flex; align-items: center; gap: 7px;
  min-height: 30px; padding-block: 4px; color: var(--color-text-muted);
  font-size: 12px; font-weight: 550;
}
.agenda-section__heading > svg { color: var(--color-primary); }
.agenda-section__heading > span {
  display: grid; place-items: center; min-width: 19px; height: 19px;
  padding-inline: 4px; border-radius: 6px;
  background: var(--color-surface-2); color: var(--color-text-muted); font-size: 11px;
}
.item-list { list-style: none; padding: 0 0 2px; }
.item {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr);
  gap: 18px;
  padding: 20px 0 8px;
  position: relative;
}
.item:not(:last-child)::before {
  content: "";
  position: absolute;
  top: 30px;
  left: 56px;
  bottom: -30px;
  border-left: 1px solid var(--color-border);
}
.item__time {
  position: relative;
  line-height: 24px;
  font-size: 13px;
  font-weight: 550;
}
.item__time::after {
  content: "";
  width: 9px;
  height: 9px;
  border-radius: 50%;
  position: absolute;
  top: 8px;
  right: -5px;
  background: var(--item-color);
  box-shadow: 0 0 0 3px var(--color-surface), 0 0 0 4px var(--color-border);
}
.item__main { min-width: 0; overflow-wrap: anywhere; }
.item__title { font-size: 16px; font-weight: 600; line-height: 24px; }
.item__title--withdrawn { text-decoration: line-through; color: var(--color-text-muted); }
.item__meta, .item__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--color-text-muted);
}
.item__actions { margin-left: -8px; gap: 2px; }
.item__actions .btn { gap: 5px; }
.item__actions > span { margin: 4px 0 16px 8px; }
.item__actions .checkin {
  margin: 4px 0 6px 8px;
  color: var(--color-primary);
  background: var(--color-primary-soft);
  border-color: transparent;
  padding-inline: 12px;
}
.item__actions .checkin > svg, .item__actions .btn > svg,
.agenda-header .btn > svg { flex: none; }
.item__actions .checkin:enabled:hover { border-color: var(--color-primary); }
.item__desc {
  margin-top: var(--space-2);
  font-size: 13px;
  color: var(--color-text-muted);
  white-space: pre-wrap;
}
.badge {
  padding: 2px 7px;
  border-radius: 5px;
  font-weight: 500;
  background: var(--color-surface-2);
}
.badge--pending { color: var(--color-warning); background: var(--color-warning-soft); }
.badge--completed { color: var(--color-success); background: var(--color-success-soft); }
.chip::before {
  content: "";
  display: inline-block;
  width: 7px;
  height: 7px;
  background: var(--tag, var(--item-color));
  margin-right: 5px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--color-border);
}
@media (max-width: 760px), (max-height: 530px) {
  .agenda { overflow-y: visible; }
  .agenda-header { position: static; }
  .empty { min-height: 132px; padding: 18px 12px; }
}
</style>
