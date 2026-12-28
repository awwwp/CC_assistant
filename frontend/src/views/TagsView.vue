<script setup lang="ts">
import { computed, nextTick, reactive, ref } from "vue";
import { isAxiosError } from "axios";
import { Check, Pencil, Plus, Trash2 } from "@lucide/vue";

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
const errorField = ref<"name" | "color">();
const form = reactive({ name: "", color: "", description: "" });
const validColor = computed(() => /^#[0-9a-f]{6}$/i.test(form.color));
const palette = [
  { color: "#359d87", name: "青绿" },
  { color: "#548bdd", name: "天蓝" },
  { color: "#9870cb", name: "藤紫" },
  { color: "#ce6280", name: "玫红" },
  { color: "#df8050", name: "柿橙" },
  { color: "#c89b36", name: "琥珀" },
];
const defaultColor = palette[0].color;

void tagsStore.ensureLoaded();

function openDialog(action: typeof mode.value, tag?: Tag) {
  if (!ready.value || modalOpen.value) return;
  mode.value = action;
  selected.value = tag;
  form.name = tag?.name ?? "";
  form.color = tag?.color ?? defaultColor;
  form.description = tag?.description ?? "";
  error.value = "";
  errorField.value = undefined;
  success.value = "";
  modalOpen.value = true;
}

function closeDialog() {
  if (!saving.value) modalOpen.value = false;
}

function clearFieldError(field: "name" | "color") {
  if (errorField.value !== field) return;
  error.value = "";
  errorField.value = undefined;
}

async function submit() {
  if (!modalOpen.value || saving.value) return;
  const tag = selected.value;
  const deleting = mode.value === "删除标签";
  const name = form.name.trim();
  error.value = "";
  errorField.value = undefined;
  if (!deleting && !name) {
    errorField.value = "name";
    error.value = "名称不能为空";
    await nextTick(() => nameInput.value?.focus());
    return;
  }
  if (!deleting && !validColor.value) {
    errorField.value = "color";
    error.value = "请输入 # 和六位十六进制颜色值，例如 #359d87。";
    await nextTick(() => colorInput.value?.focus());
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
    // Both the empty-state button and a deleted row can disappear on save.
    if (deleting || !tag) await nextTick(() => createButton.value?.focus());
  } catch (e) {
    const status = isAxiosError(e) ? e.response?.status : undefined;
    if (status === 409) {
      if (!deleting) errorField.value = "name";
      error.value = deleting ? "标签仍在使用，请先解除关联后再删除。" : "已有同名标签，请换一个名称。";
    } else {
      error.value = deleting ? "暂时无法确认删除结果，请检查网络。" : "未能确认保存结果，请检查网络后重试。";
    }
  } finally {
    saving.value = false;
    if (errorField.value === "name") await nextTick(() => nameInput.value?.focus());
  }
}
</script>

<template>
  <section class="tags-page">
    <header class="page-heading tags-head">
      <div>
        <span class="eyebrow">LABELS</span>
        <h1>标签</h1>
        <p>用颜色区分日历中的不同安排。</p>
      </div>
      <button ref="createButton" type="button" class="btn btn--primary"
        :disabled="!ready" @click="openDialog('新建标签')">
        <Plus :size="18" aria-hidden="true" />
        新建标签
      </button>
    </header>

    <p v-if="tagsStore.loading" class="tags-state" role="status">正在加载标签…</p>
    <div v-else-if="tagsStore.error || !tagsStore.loaded" class="tags-state tags-state--error" role="alert">
      <span>标签加载失败，请检查网络后重试。</span>
      <button class="btn btn--sm" type="button" @click="tagsStore.load()">重新加载</button>
    </div>
    <p v-else-if="success" class="tags-state tags-state--success" role="status">{{ success }}</p>

    <div v-if="ready && !tagsStore.tags.length" class="tags-empty surface-card">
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
      <button type="button" class="btn" @click="openDialog('新建标签')">创建第一个标签</button>
    </div>
    <section v-else-if="tagsStore.tags.length" aria-labelledby="tag-list-heading">
      <h2 id="tag-list-heading" class="tag-count">
        全部标签 <span>{{ tagsStore.tags.length }}</span>
      </h2>
      <ul class="tag-list" aria-label="标签列表">
        <li v-for="tag in tagsStore.tags" :key="tag.id" class="tag-row surface-card"
          :style="{ '--tag-color': tag.color }">
          <div class="tag-info">
            <div>
              <h3 class="tag-name">{{ tag.name }}</h3>
              <span class="tag-color"><span class="tag-swatch" aria-hidden="true" />{{ tag.color }}</span>
            </div>
            <svg class="tag-mark" viewBox="0 0 74 52" aria-hidden="true" fill="currentColor">
              <path opacity=".2" d="M25 14h35a4 4 0 0 1 4 4v23a4 4 0 0 1-4 4H25l-14-15Z" />
              <g class="tag-mark__front">
                <path d="M23 7h37a4 4 0 0 1 4 4v23a4 4 0 0 1-4 4H23L9 23Z" />
                <circle cx="23" cy="22.5" r="3.5" fill="var(--color-surface)" />
                <path d="M52 7v31" fill="none" stroke="var(--color-surface)"
                  stroke-dasharray="3 3" opacity=".8" />
              </g>
            </svg>
          </div>
          <p v-if="tag.description" class="tag-desc">{{ tag.description }}</p>
          <div class="tag-actions">
            <button type="button" class="btn btn--ghost btn--sm" :disabled="!ready"
              :aria-label="'编辑标签 ' + tag.name" @click="openDialog('编辑标签', tag)">
              <Pencil :size="16" aria-hidden="true" />
              编辑
            </button>
            <button type="button" class="btn btn--ghost btn--sm tag-delete" :disabled="!ready"
              :aria-label="'删除标签 ' + tag.name" @click="openDialog('删除标签', tag)">
              <Trash2 :size="16" aria-hidden="true" />
              删除
            </button>
          </div>
        </li>
      </ul>
    </section>

    <BaseModal :open="modalOpen" :title="mode" :danger="mode === '删除标签'" :busy="saving" @close="closeDialog">
      <div v-if="mode === '删除标签'" class="delete-question">
        <p><span class="tag-swatch" :style="{ '--tag-color': selected?.color }" aria-hidden="true" />
          确认删除「{{ selected?.name }}」？
        </p>
        <p>删除后，新建事件时将无法再选择这个标签。</p>
      </div>
      <form v-else id="tag-form" @submit.prevent="submit">
        <div class="field">
          <label class="field__label" for="tag-name">名称</label>
          <input id="tag-name" ref="nameInput" v-model="form.name" class="input" placeholder="例如：旅行"
            :disabled="saving" maxlength="50" aria-required="true" @input="clearFieldError('name')"
            :aria-invalid="errorField === 'name'" :aria-describedby="errorField === 'name' ? 'tag-error' : undefined" />
          <p v-if="errorField === 'name'" id="tag-error" class="field-error" role="alert">{{ error }}</p>
        </div>
        <div class="field">
          <span id="palette-label" class="field__label">颜色</span>
          <div class="palette" role="radiogroup" aria-labelledby="palette-label">
            <label v-for="preset in palette" :key="preset.color" :title="preset.name"
              :style="{ '--tag-color': preset.color }">
              <input type="radio" name="preset" class="sr-only" :disabled="saving"
                :aria-label="preset.name" :checked="form.color.toLowerCase() === preset.color"
                :value="preset.color" @change="form.color = preset.color; clearFieldError('color')" />
              <span aria-hidden="true">
                <Check :size="18" :stroke-width="2.5" aria-hidden="true" />
              </span>
            </label>
          </div>
          <div class="color-row">
            <label class="field__label" for="tag-color">自定义颜色</label>
            <input id="tag-color" type="color" class="color-input" :disabled="saving"
              :value="validColor ? form.color : defaultColor"
              @input="form.color = ($event.target as HTMLInputElement).value; clearFieldError('color')" />
            <input id="tag-color-text" ref="colorInput" v-model="form.color" class="input" maxlength="7"
              :disabled="saving" aria-label="颜色值" :aria-invalid="!validColor"
              :aria-describedby="errorField === 'color' ? 'tag-error' : undefined" @input="clearFieldError('color')"
              autocapitalize="off" spellcheck="false" />
          </div>
          <p v-if="errorField === 'color'" id="tag-error" class="field-error" role="alert">{{ error }}</p>
        </div>
        <div class="field">
          <label class="field__label" for="tag-description">备注（可选）</label>
          <textarea id="tag-description" v-model="form.description" class="textarea" rows="2"
            placeholder="哪些安排适合使用这个标签？" maxlength="200" :disabled="saving" />
        </div>
      </form>
      <p v-if="error && !errorField" class="tags-state tags-state--error" role="alert">{{ error }}</p>
      <template #footer>
        <button class="btn btn--ghost" type="button" :disabled="saving" @click="closeDialog">取消</button>
        <button v-if="mode === '删除标签'" type="button" class="btn btn--danger" :disabled="saving" @click="submit">
          {{ saving ? "删除中…" : "确认删除" }}
        </button>
        <button v-else type="submit" form="tag-form" class="btn btn--primary" :disabled="saving">
          {{ saving ? "保存中…" : "保存标签" }}
        </button>
      </template>
    </BaseModal>
  </section>
</template>

<style scoped>
.tags-state, .tag-info, .color-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.tags-head .btn, .tags-state .btn { flex: none; }
.tags-state {
  padding: var(--space-3) var(--space-4);
  margin-bottom: var(--surface-gap);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-muted);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.tags-state--error { background: var(--color-danger-soft); color: var(--color-danger); }
.tags-state--success { background: var(--color-success-soft); color: var(--color-success); }
.tags-state:last-child { margin: var(--space-4) 0 0; }
.tags-empty {
  display: grid;
  justify-items: center;
  text-align: center;
  padding: clamp(40px, 8vw, 96px) var(--surface-padding);
  background-image: radial-gradient(ellipse at top, var(--color-primary-soft), transparent 70%);
}
.tags-empty svg { color: var(--color-primary); margin-bottom: var(--space-4); }
.tags-empty h2, .tag-name { font-size: 18px; font-weight: 600; }
.tags-empty p, .tag-desc { color: var(--color-text-muted); font-size: 14px; margin-top: var(--space-2); }
.tags-empty .btn { margin-top: var(--space-5); }
.tag-count {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--surface-gap);
  font-size: 15px;
  font-weight: 600;
}
.tag-count span {
  color: var(--color-text-muted);
  padding: 1px 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.tag-list {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--surface-gap);
}
.tag-row {
  display: flex;
  flex-direction: column;
  padding: var(--surface-padding) var(--surface-padding) var(--space-1);
  overflow-wrap: anywhere;
}
.tag-info { position: relative; margin-bottom: var(--space-1); }
.tag-info::before {
  content: "";
  position: absolute;
  inset: 0 auto auto calc(-1px - var(--surface-padding));
  height: 54px;
  width: 4px;
  background-color: var(--tag-color);
  border-radius: 0 4px 4px 0;
}
.tag-mark { width: 72px; flex: none; color: var(--tag-color); }
.tag-mark__front {
  transform: rotate(-10deg);
  transform-origin: 23px 23px;
  stroke: color-mix(in srgb, var(--color-text) 12%, transparent);
  transition: transform .18s ease;
}
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .tag-row:hover .tag-mark__front { transform: rotate(-17deg); }
}
.tag-color {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-2);
  color: var(--color-text-muted);
  font: 12px var(--font-mono);
  text-transform: uppercase;
}
.tag-swatch {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background-color: var(--tag-color);
  border: 1px solid color-mix(in srgb, var(--color-text) 16%, transparent);
}
.tag-desc { white-space: pre-wrap; line-height: 1.7; }
.tag-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-1);
  margin-top: auto;
  padding-top: var(--space-5);
  position: relative;
}
.tag-actions::before {
  content: "";
  position: absolute;
  inset: 20px 0 auto;
  height: 1px;
  background: var(--color-border);
}
.tag-actions .btn { font-size: 13px; min-height: 44px; padding-inline: 8px; }
.tag-actions .btn:first-child { margin-left: -8px; color: var(--color-text); }
.tag-actions .tag-delete { margin-right: -8px; }
.tag-actions .tag-delete:enabled:is(:hover, :focus-visible) {
  background: var(--color-danger-soft);
  color: var(--color-danger);
}
.delete-question { overflow-wrap: anywhere; }
.delete-question .tag-swatch { margin-right: var(--space-1); }
.delete-question p:first-child { font-weight: 600; }
.delete-question p + p { font-size: 14px; color: var(--color-text-muted); margin-top: var(--space-2); }
.palette {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: var(--space-1);
}
.palette label {
  display: grid;
  place-items: center;
  position: relative;
  height: 44px;
  cursor: pointer;
}
.palette label:has(input:disabled) { opacity: .55; cursor: wait; }
.palette span {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background-color: var(--tag-color);
  color: white;
}
.palette input:checked + span { outline: 2px solid var(--tag-color); outline-offset: 2px; }
.palette input:focus-visible + span { outline: 2px solid var(--color-text); outline-offset: 3px; }
.palette input:not(:checked) + span svg { display: none; }
.color-row { margin-top: var(--space-2); }
.color-row .input { flex: 1; min-width: 0; font-family: var(--font-mono); }
.color-row .color-input { height: 44px; padding: 4px; }
.color-input::-webkit-color-swatch-wrapper { padding: 0; }
.color-input::-webkit-color-swatch { border: 0; border-radius: 5px; }
.color-input::-moz-color-swatch { border: 0; border-radius: 5px; }
.field-error { color: var(--color-danger); font-size: 13px; }
.field:last-child { margin-bottom: 0; }
@media (max-width: 1100px) {
  .tag-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 760px) {
  .tag-list { grid-template-columns: minmax(0, 1fr); }
  .tags-head .btn { padding-inline: var(--space-3); }
  .tags-state { flex-wrap: wrap; }
  .color-row { gap: var(--space-2); }
}
@media (max-width: 350px) {
  .palette { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
