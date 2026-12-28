<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import { Check } from "@lucide/vue";

import BaseModal from "./BaseModal.vue";
import { createEvent, updateEvent } from "@/api/events";
import { useTagsStore } from "@/stores/tags";
import type { EventCalendarItem } from "@/types/calendar";

const props = defineProps<{
  open: boolean;
  date: string; // default date for a new event (YYYY-MM-DD)
  editing: EventCalendarItem | null; // null => create mode
}>();
const emit = defineEmits<{ close: []; saved: [] }>();

const tagsStore = useTagsStore();

interface FormState {
  title: string;
  description: string;
  date: string;
  isAllDay: boolean;
  startTime: string;
  endTime: string;
  tagIds: number[];
}

const form = reactive<FormState>({
  title: "",
  description: "",
  date: props.date,
  isAllDay: false,
  startTime: "09:00",
  endTime: "",
  tagIds: [],
});

const saving = ref(false);
const error = ref("");
const invalidField = ref("");
const eventForm = ref<HTMLFormElement>();

// The editor works in whole minutes. Leave the original timestamps (including
// seconds and any offset) untouched when the user only edits other fields.
function timesChanged(event: EventCalendarItem) {
  return form.date !== event.start_at.slice(0, 10) || form.isAllDay !== event.is_all_day ||
    (!form.isAllDay && (form.startTime !== event.start_at.slice(11, 16) ||
      form.endTime !== (event.end_at?.slice(11, 16) ?? "")));
}

// Preserve the number of calendar days for existing multi-day events. Only
// compare date strings here, without converting the event timestamps.
const spanEnd = computed(() => {
  const event = props.editing;
  if (!event?.end_at || !isValidDate(form.date) || (!form.isAllDay && !form.endTime)) return "";
  const start = event.start_at.slice(0, 10);
  const end = event.end_at.slice(0, 10);
  if (start === end) return "";
  const span = Date.parse(end) - Date.parse(start);
  return new Date(Date.parse(form.date) + span).toISOString().split("T")[0];
});

// (Re)initialize the form whenever the modal opens.
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    void tagsStore.ensureLoaded();
    error.value = "";
    invalidField.value = "";
    const e = props.editing;
    if (e) {
      form.title = e.title;
      form.description = e.description ?? "";
      form.date = e.start_at.slice(0, 10);
      form.isAllDay = e.is_all_day;
      form.startTime = e.is_all_day ? "09:00" : e.start_at.slice(11, 16);
      form.endTime = e.end_at ? e.end_at.slice(11, 16) : "";
      form.tagIds = e.tags.map((t) => t.id);
    } else {
      form.title = "";
      form.description = "";
      form.date = props.date;
      form.isAllDay = false;
      form.startTime = "09:00";
      form.endTime = "";
      form.tagIds = [];
    }
  }, { immediate: true },
);

function toggleTag(id: number): void {
  const i = form.tagIds.indexOf(id);
  if (i === -1) form.tagIds.push(id);
  else form.tagIds.splice(i, 1);
}

function buildTimes() {
  const start = form.isAllDay ? "00:00" : form.startTime;
  const end = form.isAllDay ? (spanEnd.value ? "00:00" : "") : form.endTime;
  return {
    start_at: `${form.date}T${start}:00`,
    end_at: end ? `${spanEnd.value || form.date}T${end}:00` : null,
    is_all_day: form.isAllDay,
  };
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function clearValidation(event: Event) {
  const target = event.target as HTMLInputElement;
  if (target.id === invalidField.value || target.type === "checkbox" ||
    (invalidField.value === "event-end-time" && target.id === "event-start-time")) {
    invalidField.value = "";
    error.value = "";
  }
}

function invalid(id: string, message: string) {
  invalidField.value = id;
  error.value = message;
  nextTick(() => eventForm.value?.querySelector<HTMLElement>(`#${id}`)?.focus());
}

async function submit(): Promise<void> {
  if (!props.open || saving.value) return;
  error.value = "";
  invalidField.value = "";
  const title = form.title.trim();
  if (!title) return invalid("event-title", "标题不能为空");
  if (!isValidDate(form.date) || (spanEnd.value && !isValidDate(spanEnd.value))) {
    return invalid("event-date", "请选择有效日期");
  }
  if (!form.isAllDay && !form.startTime) {
    return invalid("event-start-time", "请填写开始时间，或勾选全天");
  }
  const event = props.editing;
  const includeTimes = !event || timesChanged(event);
  const times = buildTimes();
  if (includeTimes && times.end_at && times.end_at < times.start_at) {
    return invalid("event-end-time", "结束时间不能早于开始时间");
  }

  saving.value = true;
  try {
    const body = { title, description: form.description.trim() || null };
    const tags = { tag_ids: [...form.tagIds] };
    if (event) {
      const tagsChanged = event.tags.length !== form.tagIds.length ||
        event.tags.some(tag => !form.tagIds.includes(tag.id));
      await updateEvent(event.id, {
        ...body, ...(includeTimes ? times : {}), ...(tagsChanged ? tags : {}),
      });
    } else {
      await createEvent({ ...body, ...tags, ...times });
    }
    emit("saved");
    emit("close");
  } catch {
    error.value = "未能确认保存结果，输入已保留。请检查网络和标签后重试。";
    nextTick(() => eventForm.value?.querySelector<HTMLElement>("#event-error")?.focus());
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="editing ? '编辑事件' : '新建事件'"
    wide :busy="saving"
    @close="$emit('close')"
  >
    <form id="event-form" ref="eventForm" novalidate @input="clearValidation" @submit.prevent="submit">
      <p v-if="error && !invalidField" id="event-error" role="alert" class="form-error" tabindex="-1">{{ error }}</p>
      <div class="field">
        <label class="field__label" for="event-title">标题</label>
        <input id="event-title" v-model="form.title" class="input" placeholder="给这件事起个名字"
          required maxlength="200" :disabled="saving" :aria-invalid="invalidField === 'event-title'"
          :aria-describedby="invalidField === 'event-title' ? 'event-error' : undefined" />
        <span v-if="invalidField === 'event-title'" id="event-error" role="alert" class="input-error">{{ error }}</span>
      </div>

      <div class="date-row">
        <div class="field">
          <label class="field__label" for="event-date">{{ spanEnd ? "开始日期" : "日期" }}</label>
          <input id="event-date" v-model="form.date" type="date" class="input" required max="9999-12-31"
            :disabled="saving" :aria-invalid="invalidField === 'event-date'"
            :aria-describedby="invalidField === 'event-date' ? 'event-error' : undefined" />
          <span v-if="invalidField === 'event-date'" id="event-error" role="alert" class="input-error">{{ error }}</span>
        </div>
        <label class="check-row">
          <input v-model="form.isAllDay" class="sr-only" type="checkbox" :disabled="saving" />
          <span class="toggle-track" aria-hidden="true" />全天
        </label>
      </div>
      <p v-if="spanEnd" class="span-end">跨日事件，结束日期为 {{ spanEnd }}。</p>

      <div v-if="!form.isAllDay" class="form-row">
        <div class="field">
          <label class="field__label" for="event-start-time">开始时间</label>
          <input id="event-start-time" v-model="form.startTime" type="time" class="input"
            required :disabled="saving" :aria-invalid="invalidField === 'event-start-time'"
            :aria-describedby="invalidField === 'event-start-time' ? 'event-error' : undefined" />
          <span v-if="invalidField === 'event-start-time'" id="event-error" role="alert" class="input-error">{{ error }}</span>
        </div>
        <div class="field">
          <label class="field__label" for="event-end-time">结束时间 <small>可选</small></label>
          <input id="event-end-time" v-model="form.endTime" type="time" class="input"
            :disabled="saving" :aria-invalid="invalidField === 'event-end-time'"
            :aria-describedby="invalidField === 'event-end-time' ? 'event-error' : undefined" />
          <span v-if="invalidField === 'event-end-time'" id="event-error" role="alert" class="input-error">{{ error }}</span>
        </div>
      </div>

      <div class="field">
        <label class="field__label" for="event-description">备注 <small>可选</small></label>
        <textarea id="event-description" v-model="form.description" class="textarea" rows="2"
          placeholder="地点、提醒或其他细节" maxlength="10000" :disabled="saving" />
      </div>

      <div class="field tag-field" role="group" aria-labelledby="event-tags">
        <span id="event-tags" class="field__label">标签 <small>可多选</small></span>
        <p v-if="tagsStore.loading" class="tag-state" role="status">正在加载标签…</p>
        <div v-else-if="tagsStore.error || !tagsStore.loaded" class="tag-state tag-state--error" role="alert">
          <span>标签加载失败{{ editing ? "，原标签将保留" : "" }}。</span>
          <button class="btn btn--sm" type="button" :disabled="saving" @click="tagsStore.load()">重新加载</button>
        </div>
        <p v-else-if="!tagsStore.tags.length" class="tag-state">还没有标签，可在「标签」页新建。</p>
        <div v-else class="tag-pick">
          <button
            v-for="tag in tagsStore.tags"
            :key="tag.id"
            type="button"
            class="tag-opt"
            :aria-pressed="form.tagIds.includes(tag.id)"
            :disabled="saving"
            @click="toggleTag(tag.id)"
          >
            <span class="tag-dot" aria-hidden="true" :style="{ backgroundColor: tag.color }" />
            <span class="tag-name">{{ tag.name }}</span>
            <Check v-if="form.tagIds.includes(tag.id)" aria-hidden="true" :size="14" />
          </button>
        </div>
      </div>
    </form>

    <template #footer>
      <button type="button" class="btn btn--ghost" :disabled="saving" @click="$emit('close')">取消</button>
      <button type="submit" form="event-form" class="btn btn--primary" :disabled="saving">
        {{ saving ? "保存中…" : editing ? "保存修改" : "保存事件" }}
      </button>
    </template>
  </BaseModal>
</template>

<style scoped>
.form-error, .tag-state--error {
  background: var(--color-danger-soft);
  border-radius: var(--radius-sm);
  padding: var(--space-2) var(--space-3);
}
.form-error, .tag-state, .span-end {
  font-size: 13px;
  color: var(--color-text-muted);
}
.form-error, .tag-state--error, .input-error { color: var(--color-danger); }
.input-error, .field__label small { font-size: 12px; }
.field__label small { margin-left: 4px; color: var(--color-text-muted); font-weight: 400; }
#event-title { font-weight: 550; font-size: 17px; min-height: 48px; }
#event-title::placeholder { font-weight: 400; }
.input::placeholder, .textarea::placeholder { color: var(--color-text-subtle); }
.input[aria-invalid="true"] { border-color: var(--color-danger); }
.form-error, .date-row, .span-end { margin-bottom: var(--space-4); }
.date-row {
  display: flex;
  align-items: flex-end;
  gap: var(--space-4);
}
.date-row .field { flex: 1; min-width: 0; margin: 0; }
.check-row { flex: none; min-height: 44px; cursor: pointer; }
.toggle-track {
  width: 34px;
  height: 20px;
  border-radius: var(--radius-full);
  background: var(--color-text-muted);
  padding: 3px;
}
.toggle-track::before {
  content: "";
  display: block;
  width: 14px;
  height: 14px;
  background: var(--color-surface);
  border-radius: 50%;
  transition: transform .16s;
}
.check-row input:checked + span { background: var(--color-primary); }
.check-row input:checked + span::before { transform: translateX(14px); }
.check-row input:focus-visible + span { outline: 2px solid var(--color-primary); outline-offset: 3px; }
.span-end { margin-top: calc(-1 * var(--space-2)); }
.tag-field { margin-bottom: 0; }
.tag-pick, .tag-state--error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
.tag-state--error { justify-content: space-between; }
.tag-opt {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  max-width: 100%;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: 13px;
  text-align: start;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.tag-opt:hover:enabled { border-color: var(--color-primary); }
.tag-opt[aria-pressed="true"] {
  background: var(--color-primary-soft);
  border-color: var(--color-primary-border);
}
.tag-opt:disabled { opacity: .6; cursor: wait; }
.tag-opt svg { flex: none; color: var(--color-primary); }
.tag-dot {
  flex: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1px solid var(--color-text-subtle);
}
.tag-name { min-width: 0; overflow-wrap: anywhere; }

@media (max-width: 420px) {
  .form-row { gap: 8px; }
  .form-row .input { padding-inline: 6px; }
  .tag-opt { padding-inline: 10px; }
}
@media (max-width: 349px) {
  .form-row { flex-direction: column; gap: 0; }
  .date-row { gap: var(--space-2); }
}
</style>
