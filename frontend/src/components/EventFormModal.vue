<script setup lang="ts">
import { reactive, ref, watch } from "vue";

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

// (Re)initialize the form whenever the modal opens.
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    void tagsStore.ensureLoaded();
    error.value = "";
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
  },
);

function toggleTag(id: number): void {
  const i = form.tagIds.indexOf(id);
  if (i === -1) form.tagIds.push(id);
  else form.tagIds.splice(i, 1);
}

function buildTimes(): { start_at: string; end_at: string | null } {
  if (form.isAllDay) {
    return { start_at: `${form.date}T00:00:00`, end_at: null };
  }
  const start_at = `${form.date}T${form.startTime}:00`;
  const end_at = form.endTime ? `${form.date}T${form.endTime}:00` : null;
  return { start_at, end_at };
}

async function submit(): Promise<void> {
  error.value = "";
  if (!form.title.trim()) {
    error.value = "标题不能为空";
    return;
  }
  if (!form.isAllDay && !form.startTime) {
    error.value = "请填写开始时间，或勾选全天";
    return;
  }
  const { start_at, end_at } = buildTimes();
  if (end_at && end_at < start_at) {
    error.value = "结束时间不能早于开始时间";
    return;
  }

  saving.value = true;
  try {
    const body = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      start_at,
      end_at,
      is_all_day: form.isAllDay,
      tag_ids: [...form.tagIds],
    };
    if (props.editing) {
      await updateEvent(props.editing.id, body);
    } else {
      await createEvent(body);
    }
    emit("saved");
    emit("close");
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="editing ? '编辑事件' : '新建事件'"
    @close="$emit('close')"
  >
    <div v-if="error" class="form-error">{{ error }}</div>

    <div class="field">
      <label class="field__label">标题</label>
      <input v-model="form.title" class="input" placeholder="例如：去看牙医" />
    </div>

    <div class="field">
      <label class="field__label">日期</label>
      <input v-model="form.date" type="date" class="input" />
    </div>

    <label class="check-row" style="margin-bottom: var(--space-4)">
      <input v-model="form.isAllDay" type="checkbox" />
      全天
    </label>

    <div v-if="!form.isAllDay" class="form-row">
      <div class="field">
        <label class="field__label">开始时间</label>
        <input v-model="form.startTime" type="time" class="input" />
      </div>
      <div class="field">
        <label class="field__label">结束时间（可选）</label>
        <input v-model="form.endTime" type="time" class="input" />
      </div>
    </div>

    <div class="field">
      <label class="field__label">备注（可选）</label>
      <textarea v-model="form.description" class="textarea" />
    </div>

    <div class="field">
      <label class="field__label">标签</label>
      <div v-if="tagsStore.tags.length === 0" class="tag-empty">
        还没有标签，去「标签」页面新建。
      </div>
      <div v-else class="tag-pick">
        <button
          v-for="t in tagsStore.tags"
          :key="t.id"
          type="button"
          class="tag-opt"
          :class="{ 'tag-opt--on': form.tagIds.includes(t.id) }"
          :style="{
            borderColor: t.color,
            background: form.tagIds.includes(t.id) ? t.color : 'transparent',
            color: form.tagIds.includes(t.id) ? '#fff' : t.color,
          }"
          @click="toggleTag(t.id)"
        >
          {{ t.name }}
        </button>
      </div>
    </div>

    <template #footer>
      <button class="btn btn--ghost" @click="$emit('close')">取消</button>
      <button class="btn btn--primary" :disabled="saving" @click="submit">
        {{ saving ? "保存中…" : "保存" }}
      </button>
    </template>
  </BaseModal>
</template>

<style scoped>
.form-error {
  background: rgba(239, 68, 68, 0.12);
  color: var(--color-danger);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-sm);
  padding: var(--space-2) var(--space-3);
  margin-bottom: var(--space-4);
  font-size: 13px;
}
.tag-pick {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.tag-opt {
  font-size: 13px;
  padding: 4px 10px;
  border: 1px solid;
  border-radius: var(--radius-full);
  transition: background 0.15s ease;
}
.tag-empty {
  font-size: 13px;
  color: var(--color-text-muted);
}
</style>
