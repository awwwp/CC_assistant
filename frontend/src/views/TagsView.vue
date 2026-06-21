<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";

import BaseModal from "@/components/BaseModal.vue";
import { useTagsStore } from "@/stores/tags";
import type { Tag } from "@/types/tag";

const tagsStore = useTagsStore();

const modalOpen = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const error = ref("");

const form = reactive({
  name: "",
  color: "#4f8cff",
  icon: "",
  description: "",
});

onMounted(() => {
  void tagsStore.ensureLoaded();
});

function openCreate(): void {
  editingId.value = null;
  form.name = "";
  form.color = "#4f8cff";
  form.icon = "";
  form.description = "";
  error.value = "";
  modalOpen.value = true;
}

function openEdit(tag: Tag): void {
  editingId.value = tag.id;
  form.name = tag.name;
  form.color = tag.color;
  form.icon = tag.icon ?? "";
  form.description = tag.description ?? "";
  error.value = "";
  modalOpen.value = true;
}

async function submit(): Promise<void> {
  error.value = "";
  if (!form.name.trim()) {
    error.value = "名称不能为空";
    return;
  }
  saving.value = true;
  try {
    const payload = {
      name: form.name.trim(),
      color: form.color,
      icon: form.icon.trim() || null,
      description: form.description.trim() || null,
    };
    if (editingId.value === null) {
      await tagsStore.create(payload);
    } else {
      await tagsStore.update(editingId.value, payload);
    }
    modalOpen.value = false;
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    saving.value = false;
  }
}

async function remove(tag: Tag): Promise<void> {
  if (!confirm(`删除标签「${tag.name}」？已使用它的历史事件不受影响。`)) return;
  try {
    await tagsStore.remove(tag.id);
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e));
  }
}
</script>

<template>
  <div class="tags-page">
    <div class="tags-head">
      <h1 class="tags-h1">标签</h1>
      <button class="btn btn--primary" @click="openCreate">+ 新建标签</button>
    </div>

    <p v-if="tagsStore.loading" class="tags-hint">加载中…</p>
    <p v-else-if="tagsStore.tags.length === 0" class="tags-hint">
      还没有标签。点右上角新建一个,用来给事件分类(不同颜色)。
    </p>

    <ul v-else class="tag-list">
      <li v-for="t in tagsStore.tags" :key="t.id" class="tag-row">
        <span class="tag-swatch" :style="{ background: t.color }" />
        <div class="tag-info">
          <span class="tag-name">{{ t.name }}</span>
          <span v-if="t.description" class="tag-desc">{{ t.description }}</span>
        </div>
        <div class="tag-actions">
          <button class="btn btn--ghost btn--sm" @click="openEdit(t)">编辑</button>
          <button class="btn btn--danger btn--sm" @click="remove(t)">删除</button>
        </div>
      </li>
    </ul>

    <BaseModal
      :open="modalOpen"
      :title="editingId === null ? '新建标签' : '编辑标签'"
      @close="modalOpen = false"
    >
      <div v-if="error" class="form-error">{{ error }}</div>
      <div class="field">
        <label class="field__label">名称</label>
        <input v-model="form.name" class="input" placeholder="例如：旅行" />
      </div>
      <div class="field">
        <label class="field__label">颜色</label>
        <div class="color-row">
          <input v-model="form.color" type="color" class="color-input" />
          <input v-model="form.color" class="input" style="flex: 1" />
        </div>
      </div>
      <div class="field">
        <label class="field__label">备注（可选）</label>
        <input v-model="form.description" class="input" />
      </div>
      <template #footer>
        <button class="btn btn--ghost" @click="modalOpen = false">取消</button>
        <button class="btn btn--primary" :disabled="saving" @click="submit">
          {{ saving ? "保存中…" : "保存" }}
        </button>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.tags-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-5);
}
.tags-h1 {
  font-size: 22px;
  font-weight: 700;
}
.tags-hint {
  color: var(--color-text-muted);
}
.tag-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.tag-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.tag-swatch {
  width: 20px;
  height: 20px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
}
.tag-info {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.tag-name {
  font-weight: 600;
}
.tag-desc {
  font-size: 12px;
  color: var(--color-text-muted);
}
.tag-actions {
  display: flex;
  gap: var(--space-2);
}
.color-row {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}
.form-error {
  background: rgba(239, 68, 68, 0.12);
  color: var(--color-danger);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-sm);
  padding: var(--space-2) var(--space-3);
  margin-bottom: var(--space-4);
  font-size: 13px;
}
</style>
