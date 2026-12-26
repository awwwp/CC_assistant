<script setup lang="ts">
import { computed, nextTick, reactive, ref } from "vue";
import { isAxiosError } from "axios";

import BaseModal from "@/components/BaseModal.vue";
import { useTagsStore } from "@/stores/tags";
import type { Tag } from "@/types/tag";

const tagsStore = useTagsStore();
const ready = computed(() => tagsStore.loaded && !tagsStore.loading && !tagsStore.error);
const modalOpen = ref(false);
const mode = ref<"新建标签" | "编辑标签" | "删除标签">("新建标签");
const selected = ref<Tag>();
const saving = ref(false);
const error = ref("");
const success = ref("");
const createButton = ref<HTMLButtonElement>();
const nameInput = ref<HTMLInputElement>();
const colorInput = ref<HTMLInputElement>();
const form = reactive({ name: "", color: "", description: "" });
const validColor = computed(() => /^#[0-9a-f]{6}$/i.test(form.color));
const defaultColor = "#359d87";

void tagsStore.ensureLoaded();

function openDialog(action: typeof mode.value, tag?: Tag) {
  if (!ready.value || modalOpen.value) return;
  mode.value = action;
  selected.value = tag;
  form.name = tag?.name ?? "";
  form.color = tag?.color ?? defaultColor;
  form.description = tag?.description ?? "";
  error.value = "";
  success.value = "";
  modalOpen.value = true;
}

function closeDialog() {
  if (!saving.value) modalOpen.value = false;
}

async function submit() {
  if (!modalOpen.value || saving.value) return;
  const tag = selected.value;
  const deleting = mode.value === "删除标签";
  const name = form.name.trim();
  error.value = "";
  if (!deleting && !name) {
    error.value = "名称不能为空";
    nameInput.value?.focus();
    return;
  }
  if (!deleting && !validColor.value) {
    error.value = "请输入 # 和六位十六进制颜色值，例如 #359d87。";
    colorInput.value?.focus();
    return;
  }

  saving.value = true;
  try {
    if (deleting && tag) {
      await tagsStore.remove(tag.id);
      success.value = `已删除标签「${tag.name}」`;
    } else {
      const payload = {
        name, color: form.color, icon: tag?.icon ?? null,
        description: form.description.trim() || null,
      };
      if (tag) await tagsStore.update(tag.id, payload);
      else await tagsStore.create(payload);
      success.value = `已保存标签「${name}」`;
    }
    modalOpen.value = false;
    // The delete trigger no longer exists after the list is updated.
    if (deleting) await nextTick(() => createButton.value?.focus());
  } catch (e) {
    const status = isAxiosError(e) ? e.response?.status : undefined;
    if (status === 409) {
      error.value = deleting ? "标签仍在使用，无法删除。" : "已有同名标签，请换一个名称。";
    } else {
      error.value = deleting ? "暂时无法确认删除结果，请检查网络。" : "未能确认保存结果，请检查网络后重试。";
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="tags-page">
    <header class="tags-head">
      <div>
        <h1 class="page-title">标签</h1>
        <p class="page-subtitle">用颜色区分日历中的不同安排。</p>
      </div>
      <button ref="createButton" type="button" class="btn btn--primary"
        :disabled="!ready" @click="openDialog('新建标签')">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M8 2v12M2 8h12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
        新建标签
      </button>
    </header>

    <p v-if="tagsStore.loading" class="tags-state" role="status">正在加载标签…</p>
    <div v-else-if="tagsStore.error || !tagsStore.loaded" class="tags-state tags-state--error" role="alert">
      <span>标签加载失败，请检查网络后重试。</span>
      <button class="btn btn--sm" type="button" @click="tagsStore.load()">重新加载</button>
    </div>
    <p v-else-if="success" class="tags-state tags-state--success" role="status">{{ success }}</p>

    <div v-if="ready && !tagsStore.tags.length" class="tags-empty">
      <svg viewBox="0 0 90 68" aria-hidden="true" width="90" height="68"
        stroke-width="1.6" stroke-linejoin="round" stroke="currentColor">
        <path d="M31 22h27l21 21-19 19-29-29Z" fill="var(--color-primary-soft)" opacity=".55" />
        <path d="M14 18h26l26 26-20 20-32-32Z" fill="var(--color-surface)" />
        <path d="M18 7h23l25 25-23 23-25-25Z" fill="var(--color-surface)" />
        <path d="M18 7h23l25 25-23 23-25-25Z" fill="var(--color-primary-soft)" />
        <circle cx="29" cy="18" r="3" fill="var(--color-surface)" />
        <path d="M66 5v12m-6-6h12M78 18v6m-3-3h6" stroke-linecap="round" />
      </svg>
      <h2>还没有标签</h2>
      <p>新建「工作」或「旅行」等标签，添加事件时就可以选择。</p>
    </div>
    <ul v-else-if="tagsStore.tags.length" class="tag-list" aria-label="标签列表">
      <li v-for="tag in tagsStore.tags" :key="tag.id" class="tag-row" :style="{ '--tag-color': tag.color }">
        <div class="tag-info">
          <h2 class="tag-name">{{ tag.name }}</h2>
          <span class="tag-color"><span class="tag-swatch" aria-hidden="true" />{{ tag.color }}</span>
        </div>
        <p v-if="tag.description" class="tag-desc">{{ tag.description }}</p>
        <div class="tag-actions">
          <button type="button" class="btn btn--ghost btn--sm" :disabled="!ready"
            :aria-label="'编辑标签 ' + tag.name" @click="openDialog('编辑标签', tag)">编辑</button>
          <button type="button" class="btn btn--ghost btn--sm tag-delete" :disabled="!ready"
            :aria-label="'删除标签 ' + tag.name" @click="openDialog('删除标签', tag)">删除</button>
        </div>
      </li>
    </ul>

    <BaseModal :open="modalOpen" :title="mode" :busy="saving" @close="closeDialog">
      <p v-if="error" class="tags-state tags-state--error" role="alert" id="tag-error">{{ error }}</p>
      <p v-if="mode === '删除标签'" class="delete-question">
        确认删除「{{ selected?.name }}」？删除后将无法在新事件中选择此标签。
      </p>
      <form v-else id="tag-form" @submit.prevent="submit">
        <div class="field">
          <label class="field__label" for="tag-name">名称</label>
          <input id="tag-name" ref="nameInput" v-model="form.name" class="input" placeholder="例如：旅行"
            :disabled="saving" maxlength="50" :aria-describedby="error ? 'tag-error' : undefined" />
        </div>
        <div class="field">
          <label class="field__label" for="tag-color">颜色</label>
          <div class="color-row">
            <input id="tag-color" type="color" class="color-input" :disabled="saving"
              :value="validColor ? form.color : defaultColor"
              @input="form.color = ($event.target as HTMLInputElement).value" />
            <input id="tag-color-text" ref="colorInput" v-model="form.color" class="input" maxlength="7"
              :disabled="saving" aria-label="颜色值" :aria-invalid="!validColor" />
          </div>
        </div>
        <div class="field">
          <label class="field__label" for="tag-description">备注（可选）</label>
          <textarea id="tag-description" v-model="form.description" class="textarea" rows="2"
            maxlength="200" :disabled="saving" />
        </div>
      </form>
      <template #footer>
        <button class="btn btn--ghost" type="button" :disabled="saving" @click="closeDialog">取消</button>
        <button v-if="mode === '删除标签'" type="button" class="btn btn--danger" :disabled="saving" @click="submit">
          {{ saving ? "删除中…" : "确认删除" }}
        </button>
        <button v-else type="submit" form="tag-form" class="btn btn--primary" :disabled="saving">
          {{ saving ? "保存中…" : "保存" }}
        </button>
      </template>
    </BaseModal>
  </section>
</template>

<style scoped>
.tags-head, .tags-state, .tag-info, .color-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.tags-head { margin-bottom: var(--space-5); }
.tags-head .btn, .tags-state .btn { flex: none; }
.tags-state {
  padding: var(--space-3) var(--space-4);
  margin-bottom: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-muted);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.tags-state--error { background: var(--color-danger-soft); color: var(--color-danger); }
.tags-state--success { background: var(--color-success-soft); color: var(--color-success); }
.tags-empty, .tag-row {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-1);
}
.tags-empty {
  display: grid;
  justify-items: center;
  text-align: center;
  padding: clamp(40px, 8vw, 96px) var(--space-5);
  background-image: radial-gradient(ellipse at top, var(--color-decoration-1), transparent 70%);
}
.tags-empty svg { color: var(--color-primary); margin-bottom: var(--space-4); }
.tags-empty h2, .tag-name { font-size: 17px; font-weight: 600; }
.tags-empty p, .tag-desc { color: var(--color-text-muted); font-size: 14px; margin-top: var(--space-2); }
.tag-list {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(310px, 100%), 1fr));
  gap: var(--space-4);
}
.tag-row {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: var(--space-4) var(--space-4) var(--space-2) var(--space-5);
  overflow-wrap: anywhere;
}
.tag-row::before {
  content: "";
  position: absolute;
  inset: var(--space-4) auto var(--space-4) 0;
  width: 4px;
  background: var(--tag-color);
  border-radius: 0 4px 4px 0;
}
.tag-color {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--color-text-muted);
  font: 12px var(--font-mono);
  text-transform: uppercase;
  flex: none;
}
.tag-swatch {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--tag-color);
  border: 1px solid var(--color-border);
}
.tag-desc { white-space: pre-wrap; }
.tag-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-1);
  margin-top: auto;
  padding-top: var(--space-3);
}
.tag-actions .btn { font-size: 13px; min-height: 36px; }
.tag-actions .tag-delete:hover { background: var(--color-danger-soft); color: var(--color-danger); }
.delete-question { overflow-wrap: anywhere; }
.color-row .input { flex: 1; min-width: 0; font-family: var(--font-mono); }
.color-row .color-input { height: 40px; }
.field:last-child { margin-bottom: 0; }
@media (max-width: 600px) {
  .tags-head { align-items: flex-start; }
  .tags-state { flex-wrap: wrap; }
  .tag-actions .btn { min-height: 44px; min-width: 54px; }
}
</style>
