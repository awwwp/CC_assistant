<script setup lang="ts">
import type {
  CalendarItem,
  EventCalendarItem,
  TaskCalendarItem,
} from "@/types/calendar";

import { itemColor } from "@/utils/monthAgenda";
const props = defineProps<{
  date: string;
  items: CalendarItem[];
  loading: boolean;
  error: boolean;
  busy: boolean;
  feedback: string;
  actionError: string;
}>();

defineEmits<{
  retry: [];
  "create-event": [];
  "edit-event": [item: EventCalendarItem];
  "delete-event": [id: number];
  checkin: [ruleId: number, date: string];
  undo: [ruleId: number, date: string];
}>();

function isEvent(it: CalendarItem): it is EventCalendarItem {
  return it.type === "event";
}
function isTask(it: CalendarItem): it is TaskCalendarItem {
  return it.type === "task";
}

function timeLabel(it: CalendarItem): string {
  if (it.type === "event") {
    if (it.start_at.slice(0, 10) < props.date) return "跨日";
    return it.is_all_day ? "全天" : it.start_at.slice(11, 16);
  }
  return it.time_of_day ? it.time_of_day.slice(0, 5) : "全天";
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
      <h3>当日安排 <span v-if="!loading && !error">{{ items.length }}</span></h3>
      <button class="btn btn--primary btn--sm" type="button" :aria-disabled="busy"
        @click="!busy && $emit('create-event')">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
          <path d="M8 2v12M2 8h12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
        新建事件
      </button>
    </header>
    <p v-if="feedback" class="success" role="status">{{ feedback }}</p>
    <p v-if="loading" class="agenda-state" role="status">正在读取当天安排…</p>
    <div v-else-if="error || actionError" class="agenda-state failed">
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
    <ul v-if="items.length" class="item-list" aria-label="当天安排列表">
      <li
        v-for="it in items"
        :key="it.type === 'event' ? `event-${it.id}` : `task-${it.rule_id}-${it.occurrence_date}`"
        class="item"
        :class="{ 'item--busy': busy }"
      >
        <span
          class="item__bar"
          :style="{ background: itemColor(it) }"
        />
        <div class="item__main">
          <div class="item__row">
            <span
              class="item__title"
              :class="{ 'item__title--withdrawn': isTask(it) && it.status === 'withdrawn' }"
            >
              {{ it.title }}
            </span>
            <span class="item__time">{{ timeLabel(it) }}</span>
          </div>

          <div v-if="isTask(it)" class="item__meta">
            <span class="badge" :class="`badge--${it.status}`">{{ STATUS_TEXT[it.status] }}</span>
            <span v-if="it.category" class="item__sub">{{ it.category }}</span>
            <span v-if="it.duration_minutes" class="item__sub">
              {{ it.duration_minutes }} 分钟
            </span>
          </div>

          <div v-else class="item__meta">
            <span class="badge badge--event">事件</span>
            <span
              v-for="t in it.tags"
              :key="t.id"
              class="chip"
              :style="{ '--tag': t.color }"
            >{{ t.name }}</span>
          </div>

          <p v-if="isEvent(it) && it.description" class="item__desc">
            {{ it.description }}
          </p>
          <p v-if="isTask(it) && it.notes" class="item__desc">
            {{ it.notes }}
          </p>

          <div v-if="isTask(it)" class="item__actions">
            <button
              v-if="it.status === 'pending'"
              class="btn btn--primary btn--sm"
              type="button"
              :disabled="busy"
              @click="$emit('checkin', it.rule_id, it.occurrence_date)"
            >
              打卡完成
            </button>
            <button
              v-else-if="it.status === 'completed'"
              class="btn btn--ghost btn--sm"
              type="button"
              :disabled="busy"
              @click="$emit('undo', it.rule_id, it.occurrence_date)"
            >
              撤销打卡
            </button>
            <span v-else class="item__sub">已撤销（不可恢复）</span>
          </div>

          <div v-if="isEvent(it)" class="item__actions">
            <button
              class="btn btn--ghost btn--sm"
              type="button"
              :aria-disabled="busy"
              @click="!busy && $emit('edit-event', it)"
            >
              编辑
            </button>
            <button
              class="btn btn--ghost btn--sm delete-button"
              type="button"
              :disabled="busy"
              @click="$emit('delete-event', it.id)"
            >
              删除
            </button>
          </div>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.agenda {
  min-height: 0;
  overflow-y: auto;
  padding: 18px;
}
.agenda-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-4);
}
.agenda-header h3 { font-size: 17px; font-weight: 600; }
.agenda-header span {
  display: inline-grid;
  place-items: center;
  min-width: 22px;
  height: 22px;
  background: var(--color-surface-2);
  border-radius: 7px;
  font-size: 13px;
  color: var(--color-text-muted);
  vertical-align: 1px;
}
.agenda-header .btn { min-height: 35px; padding-inline: 11px; gap: 5px; }
[aria-disabled=true] { opacity: .6; cursor: not-allowed; }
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
.empty { min-height: 196px; border-top: 1px solid var(--color-border); }
.empty svg { color: var(--color-primary); }
.failed, .delete-button:hover { color: var(--color-danger); }
.success { font-size: 13px; color: var(--color-success); margin-bottom: 12px; }
.item-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.item {
  display: flex;
  gap: var(--space-3);
  padding: var(--space-3);
  background: var(--color-surface-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  transition: border-color 0.16s ease;
}
.item:hover {
  border-color: var(--color-primary-border);
}
.item--busy {
  pointer-events: none;
}
.item__bar {
  width: 4px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
}
.item__main {
  flex: 1;
  min-width: 0;
}
.item__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}
.item__title {
  min-width: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.item__title--withdrawn {
  text-decoration: line-through;
  color: var(--color-text-muted);
}
.item__time {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--color-text-muted);
  flex-shrink: 0;
}
.item__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-2);
}
.item__sub {
  font-size: 12px;
  overflow-wrap: anywhere;
  color: var(--color-text-muted);
}
.item__desc {
  margin-top: var(--space-2);
  font-size: 13px;
  color: var(--color-text-muted);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.item__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-3);
}
.badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  font-weight: 600;
}
.badge--pending {
  background: color-mix(in srgb, var(--color-warning) 15%, transparent);
  color: var(--color-warning);
}
.badge--completed {
  background: color-mix(in srgb, var(--color-success) 15%, transparent);
  color: var(--color-success);
}
.badge--withdrawn {
  background: color-mix(in srgb, var(--color-text-muted) 15%, transparent);
  color: var(--color-text-muted);
}
.badge--event {
  background: color-mix(in srgb, var(--color-primary) 15%, transparent);
  color: var(--color-primary);
}
.chip {
  font-size: 11px;
  padding: 1px 8px;
  border: 1px solid var(--color-border);
  color: var(--color-text);
  background: var(--color-surface);
  border-radius: var(--radius-full);
  overflow-wrap: anywhere;
}
.chip::before {
  content: "";
  display: inline-block;
  width: 7px;
  height: 7px;
  background: var(--tag);
  margin-right: 5px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--color-border);
}
@media (max-width: 760px) {
  .agenda { padding: var(--space-4); }
  .agenda-header .btn { min-height: 40px; }
  .empty { min-height: 132px; padding: 18px 12px; }
}
</style>
