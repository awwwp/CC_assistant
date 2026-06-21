<script setup lang="ts">
import type {
  CalendarItem,
  EventCalendarItem,
  TaskCalendarItem,
} from "@/types/calendar";

defineProps<{
  open: boolean;
  date: string;
  items: CalendarItem[];
}>();

defineEmits<{
  close: [];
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
  <Teleport to="body">
    <Transition name="drawer">
      <div v-if="open" class="drawer-root" role="dialog" aria-modal="true">
        <div class="drawer-overlay" @click="$emit('close')" />
        <aside class="drawer-panel">
          <header class="drawer-header">
            <h3 class="drawer-title">{{ date }}</h3>
            <button class="drawer-close" aria-label="关闭" @click="$emit('close')">
              ✕
            </button>
          </header>

          <div class="drawer-body">
            <div class="drawer-actions">
              <button
                class="btn btn--primary btn--sm"
                @click="$emit('create-event')"
              >
                + 新建事件
              </button>
            </div>

            <p v-if="items.length === 0" class="drawer-empty">这一天没有安排</p>

            <ul v-else class="item-list">
              <li v-for="(it, i) in items" :key="i" class="item">
                <span
                  class="item__bar"
                  :style="{
                    background: isEvent(it)
                      ? (it.tags[0]?.color ?? 'var(--color-primary)')
                      : (it.tag?.color ?? 'var(--color-surface-2)'),
                  }"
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

                  <!-- task meta -->
                  <div v-if="isTask(it)" class="item__meta">
                    <span
                      class="badge"
                      :class="`badge--${it.status}`"
                    >{{ STATUS_TEXT[it.status] }}</span>
                    <span v-if="it.category" class="item__sub">{{ it.category }}</span>
                    <span v-if="it.duration_minutes" class="item__sub">
                      {{ it.duration_minutes }} 分钟
                    </span>
                  </div>

                  <!-- event meta -->
                  <div v-else class="item__meta">
                    <span class="badge badge--event">事件</span>
                    <span
                      v-for="t in it.tags"
                      :key="t.id"
                      class="chip"
                      :style="{ borderColor: t.color, color: t.color }"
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
                      @click="$emit('checkin', it.rule_id, it.occurrence_date)"
                    >
                      打卡完成
                    </button>
                    <button
                      v-else-if="it.status === 'completed'"
                      class="btn btn--ghost btn--sm"
                      @click="$emit('undo', it.rule_id, it.occurrence_date)"
                    >
                      撤销打卡
                    </button>
                    <span v-else class="item__sub">已撤销（不可恢复）</span>
                  </div>

                  <div v-if="isEvent(it)" class="item__actions">
                    <button
                      class="btn btn--ghost btn--sm"
                      @click="$emit('edit-event', it)"
                    >
                      编辑
                    </button>
                    <button
                      class="btn btn--danger btn--sm"
                      @click="$emit('delete-event', it.id)"
                    >
                      删除
                    </button>
                  </div>
                </div>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.drawer-root {
  position: fixed;
  inset: 0;
  z-index: 100;
}
.drawer-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
}
.drawer-panel {
  position: absolute;
  top: 0;
  right: 0;
  height: 100%;
  width: min(420px, 90vw);
  background: var(--color-surface);
  border-left: 1px solid var(--color-border);
  box-shadow: var(--shadow-2);
  display: flex;
  flex-direction: column;
}
.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-4);
  border-bottom: 1px solid var(--color-border);
}
.drawer-title {
  font-size: 16px;
  font-weight: 600;
  font-family: var(--font-mono);
}
.drawer-close {
  color: var(--color-text-muted);
  font-size: 16px;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
}
.drawer-close:hover {
  background: var(--color-surface-2);
  color: var(--color-text);
}
.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4);
}
.drawer-actions {
  margin-bottom: var(--space-4);
}
.drawer-empty {
  color: var(--color-text-muted);
  text-align: center;
  padding: var(--space-6) 0;
}
.item__actions {
  display: flex;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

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
  font-weight: 600;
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
  color: var(--color-text-muted);
}
.item__desc {
  margin-top: var(--space-2);
  font-size: 13px;
  color: var(--color-text-muted);
  white-space: pre-wrap;
}

.badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  font-weight: 600;
}
.badge--pending {
  background: rgba(245, 158, 11, 0.15);
  color: var(--color-warning);
}
.badge--completed {
  background: rgba(34, 197, 94, 0.15);
  color: var(--color-success);
}
.badge--withdrawn {
  background: rgba(154, 161, 172, 0.15);
  color: var(--color-text-muted);
}
.badge--event {
  background: rgba(79, 140, 255, 0.15);
  color: var(--color-primary);
}
.chip {
  font-size: 11px;
  padding: 1px 8px;
  border: 1px solid;
  border-radius: var(--radius-full);
}

/* slide-in transition */
.drawer-enter-active,
.drawer-leave-active {
  transition: opacity 0.2s ease;
}
.drawer-enter-active .drawer-panel,
.drawer-leave-active .drawer-panel {
  transition: transform 0.25s ease;
}
.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
}
.drawer-enter-from .drawer-panel,
.drawer-leave-to .drawer-panel {
  transform: translateX(100%);
}
</style>
