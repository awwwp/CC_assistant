<script setup lang="ts">
import axios from "axios";
import { computed, nextTick, onMounted, reactive, ref } from "vue";
import { Check } from "@lucide/vue";

import { getSettings, saveSettings, SettingsNotConfiguredError } from "@/api/settings";
import type { UserSettings } from "@/types/settings";
import { describeSettings, validateSettingsDraft } from "@/utils/calendarPreferences.mjs";
import { useTheme } from "@/composables/useTheme";

const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
const zones = [...new Set([
  deviceZone, "UTC", ...(Intl.supportedValuesOf?.("timeZone") ?? []),
])].filter(Boolean);

const controls = {
  time_zone: "settings-timezone",
  week_starts_on: "settings-week-start",
  block_minutes: "settings-block-minutes",
  weekly_capacity_minutes: "settings-capacity",
};
type Field = keyof typeof controls;
const messages = {
  time_zone: "请选择有效的时区，例如 Asia/Taipei。",
  week_starts_on: "请选择周一或周日。",
  block_minutes: "请输入 1 至 1,440 之间的整数。",
  weekly_capacity_minutes: "请输入 0 至 10,080 之间的整数，或留空。",
};

const settings = ref<UserSettings | null>(null);
const loading = ref(true);
const loadFailed = ref("");
const missingZones = "服务器缺少时区数据，请安装 tzdata 并重启后端。";

function isZoneDataError(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 503
    && error.response.data?.detail === "Time zone data unavailable";
}
const saving = ref(false);
const saveError = ref("");
const success = ref(false);
const invalid = ref<Field | null>(null);
const conflict = ref(false);
const checking = ref(false);
const latest = ref<UserSettings | null>(null);
const copyMessage = ref("");
const manualCopy = ref(false);
const copyArea = ref<HTMLTextAreaElement>();
const previewTitle = ref<HTMLElement>();
const saveResult = ref<HTMLElement>();
const { theme, setTheme } = useTheme();
const themes = [
  { value: "dark", label: "暗色" },
  { value: "light", label: "浅色" },
] as const;

// Vue converts number inputs to numbers unless they are empty.
const form = reactive({
  time_zone: deviceZone,
  week_starts_on: 1 as 1 | 7,
  block_minutes: 60 as number | "",
  weekly_capacity_minutes: "" as number | "",
});

function fill(value: UserSettings) {
  settings.value = value;
  form.time_zone = value.time_zone;
  form.week_starts_on = value.week_starts_on;
  form.block_minutes = value.block_minutes;
  form.weekly_capacity_minutes = value.weekly_capacity_minutes ?? "";
}

function previewParts(label: string, value: string) {
  return label === "时区" ? value.split(/([/_])/u) : [value];
}

async function load() {
  loading.value = true;
  loadFailed.value = "";
  try {
    fill(await getSettings());
  } catch (error) {
    if (error instanceof SettingsNotConfiguredError) {
      settings.value = null;
    } else {
      loadFailed.value = isZoneDataError(error)
        ? missingZones : "暂时无法读取设置，请检查网络和服务状态。";
    }
  } finally {
    loading.value = false;
  }
}

const draft = computed(() => ({
  time_zone: form.time_zone.trim(),
  week_starts_on: form.week_starts_on,
  block_minutes: form.block_minutes,
  weekly_capacity_minutes: form.weekly_capacity_minutes === "" ? null : form.weekly_capacity_minutes,
}));

const changes = computed(() => {
  const baseline = conflict.value ? latest.value : settings.value;
  const previous = baseline && describeSettings(baseline);
  return describeSettings(draft.value).map(([label, local], index) => ({
    label, local, current: previous?.[index][1],
  }));
});
const changeCount = computed(() => changes.value.filter(row => row.local !== row.current).length);
const changed = computed(() => changeCount.value > 0);
const copyText = computed(() => changes.value.map(row => row.label + "　" + row.local).join("\n"));

function clearFeedback() {
  invalid.value = null;
  saveError.value = "";
  success.value = false;
  copyMessage.value = "";
  manualCopy.value = false;
}

async function copyDraft() {
  try {
    await navigator.clipboard.writeText(copyText.value);
    copyMessage.value = "本地输入已复制";
  } catch {
    manualCopy.value = true;
    copyMessage.value = "浏览器不允许自动复制，请复制下方已选中的内容。";
    await nextTick();
    copyArea.value?.select();
  }
}

async function fetchLatest() {
  if (checking.value) return;
  checking.value = true;
  latest.value = null;
  try {
    latest.value = await getSettings();
  } catch {
    // Keep the draft and the original version until the user can compare both.
    latest.value = null;
  } finally {
    checking.value = false;
  }
}

function resolveConflict(keepDraft: boolean) {
  if (!latest.value || checking.value) return;
  if (keepDraft) settings.value = latest.value;
  else fill(latest.value);
  conflict.value = false;
  latest.value = null;
  clearFeedback();
  void nextTick(() => saveResult.value?.focus());
}

function invalidField(): Field | null {
  const capacity = document.getElementById(controls.weekly_capacity_minutes) as HTMLInputElement;
  return validateSettingsDraft(draft.value, capacity.validity.badInput);
}

function showInvalid(field: Field) {
  invalid.value = field;
  void nextTick(() => document.getElementById(controls[field])?.focus());
}

async function submit() {
  if (saving.value || conflict.value || loading.value || loadFailed.value) return;
  clearFeedback();
  const field = invalidField();
  if (field) return showInvalid(field);
  if (!changed.value || draft.value.block_minutes === "") return;
  saving.value = true;
  try {
    fill(await saveSettings({
      ...draft.value,
      block_minutes: draft.value.block_minutes,
      version: settings.value?.version ?? null,
    }));
    success.value = true;
  } catch (error) {
    const response = axios.isAxiosError(error) ? error.response : undefined;
    if (response?.status === 409) {
      conflict.value = true;
      void fetchLatest();
    } else if (response?.status === 422) {
      const detail = response.data?.detail;
      const name = Array.isArray(detail) ? detail[0]?.loc?.at(-1) : null;
      if (Object.hasOwn(controls, name)) showInvalid(name as Field);
      else saveError.value = "请检查设置内容后再保存。";
    } else {
      saveError.value = isZoneDataError(error)
        ? missingZones : "未能确认保存结果，已保留输入。请检查网络后重试。";
    }
  } finally {
    saving.value = false;
    // On narrow screens the preview may be below the fold when Enter submits a field.
    if (!invalid.value) void nextTick(() => (conflict.value ? previewTitle : saveResult).value?.focus());
  }
}

onMounted(load);
</script>

<template>
  <section class="settings-page" aria-labelledby="settings-title">
    <header class="page-heading">
      <div>
        <span class="eyebrow">PREFERENCES</span>
        <h1 id="settings-title">设置</h1>
        <p>选择界面主题，调整日历和时间规划偏好。</p>
      </div>
    </header>

    <div class="settings-layout">
      <nav class="section-nav" aria-label="设置分组">
        <a href="#appearance">外观</a>
        <template v-if="!loading && !loadFailed">
          <a href="#calendar-settings">日历</a>
          <a href="#planning">时间规划</a>
        </template>
      </nav>

      <div class="settings-sections">
        <section id="appearance" tabindex="-1" class="panel surface-card" aria-labelledby="appearance-title">
          <h2 id="appearance-title">外观</h2>
          <p class="hint">主题切换立即生效，只保存在当前浏览器。</p>
          <div class="theme-options" role="group" aria-label="主题选择">
            <button v-for="option in themes" :key="option.value" type="button" class="theme-option"
              :class="'theme-option--' + option.value" :aria-pressed="theme === option.value"
              @click="setTheme(option.value)">
              <span class="theme-preview" aria-hidden="true">
                <svg viewBox="0 0 160 60" fill="none">
                  <rect x="7" width="146" height="70" rx="6" fill="var(--preview-bg)" />
                  <rect x="12" y="5" width="32" height="58" rx="3" fill="var(--preview-surface)" />
                  <path d="M18 13h14M55 13h22" stroke="currentColor" stroke-width="4" stroke-linecap="round" />
                  <path d="M18 33h12M18 40h16" stroke="currentColor" opacity=".3" stroke-width="3" stroke-linecap="round" />
                  <rect x="15" y="20" width="25" height="7" rx="2" fill="var(--preview-accent)" />
                  <rect x="50" y="22" width="59" height="43" rx="3" fill="var(--preview-surface)" />
                  <rect x="113" y="22" width="34" height="43" rx="3" fill="var(--preview-surface)" />
                  <path d="M55 30h50M55 39h50M55 48h50M55 57h50" stroke="currentColor"
                    stroke-dasharray="4 3.5" stroke-width="4" opacity=".25" />
                  <rect x="76" y="35" width="7" height="8" rx="1.5" fill="var(--preview-accent)" />
                  <path d="M120 30h18M120 39h12M120 48h15" stroke="var(--preview-accent)"
                    stroke-linecap="round" stroke-width="3.5" />
                </svg>
              </span>
              <span class="theme-label">
                {{ option.label }}
                <Check v-if="theme === option.value" :size="17" :stroke-width="2.5" aria-hidden="true" />
              </span>
            </button>
          </div>
        </section>

        <p v-if="loading" role="status" class="panel surface-card hint">正在读取设置…</p>
        <div v-else-if="loadFailed" class="panel surface-card load-error">
          <p class="error" role="alert">{{ loadFailed }}</p>
          <button type="button" class="btn" @click="load">重试加载</button>
        </div>

        <form v-else id="settings-form" novalidate @submit.prevent="submit" @input="clearFeedback">
          <section id="calendar-settings" tabindex="-1" class="panel surface-card" aria-labelledby="calendar-title">
            <h2 id="calendar-title">日历</h2>
            <p v-if="!settings && !conflict" class="notice">
              {{ deviceZone ? "已预填这台设备的时区，请确认后保存。" : "未检测到设备时区，请手动选择后保存。" }}
            </p>
            <div class="fields">
              <div class="field">
                <label for="settings-timezone">时区</label>
                <input id="settings-timezone" v-model="form.time_zone" class="input"
                  list="settings-zones" placeholder="例如 Asia/Taipei" spellcheck="false"
                  autocomplete="off" :disabled="saving" required
                  :aria-invalid="invalid === 'time_zone'"
                  :aria-describedby="invalid === 'time_zone' ? 'zone-help zone-error' : 'zone-help'" />
                <datalist id="settings-zones">
                  <option v-for="zone in zones" :key="zone" :value="zone" />
                </datalist>
                <span id="zone-help" class="hint">决定哪天是“今天”，旧事件时间不变。</span>
                <span v-if="invalid === 'time_zone'" id="zone-error" class="error" role="alert">{{ messages.time_zone }}</span>
              </div>

              <div class="field">
                <label for="settings-week-start">每周起始日</label>
                <select id="settings-week-start" v-model.number="form.week_starts_on" class="select"
                  :disabled="saving" :aria-invalid="invalid === 'week_starts_on'"
                  :aria-describedby="invalid === 'week_starts_on' ? 'week-help week-error' : 'week-help'">
                  <option :value="1">周一</option>
                  <option :value="7">周日</option>
                </select>
                <span id="week-help" class="hint">决定月历第一列显示星期几。</span>
                <span v-if="invalid === 'week_starts_on'" id="week-error" class="error" role="alert">{{ messages.week_starts_on }}</span>
              </div>
            </div>
          </section>

          <section id="planning" tabindex="-1" class="panel surface-card" aria-labelledby="planning-title">
            <h2 id="planning-title">时间规划</h2>
            <div class="fields">
              <div class="field">
                <label for="settings-block-minutes">默认时间块长度（分钟）</label>
                <input id="settings-block-minutes" v-model.number="form.block_minutes"
                  class="input" type="number" inputmode="numeric" min="1" max="1440" step="1"
                  :disabled="saving" required :aria-invalid="invalid === 'block_minutes'"
                  :aria-describedby="invalid === 'block_minutes' ? 'block-help block-error' : 'block-help'" />
                <span id="block-help" class="hint">可填 1 至 1,440 分钟，供以后新建时间块时预填。</span>
                <span v-if="invalid === 'block_minutes'" id="block-error" role="alert" class="error">{{ messages.block_minutes }}</span>
              </div>

              <div class="field">
                <label for="settings-capacity">每周可用时间（分钟，可选）</label>
                <input id="settings-capacity" v-model.number="form.weekly_capacity_minutes"
                  class="input" type="number" inputmode="numeric" min="0" max="10080" step="1"
                  :disabled="saving" placeholder="留空表示未设置"
                  :aria-invalid="invalid === 'weekly_capacity_minutes'"
                  :aria-describedby="invalid === 'weekly_capacity_minutes' ? 'capacity-help capacity-error' : 'capacity-help'" />
                <span id="capacity-help" class="hint">最多 10,080 分钟。填 0 表示每周没有可用时间。</span>
                <span v-if="invalid === 'weekly_capacity_minutes'" id="capacity-error" role="alert" class="error">
                  {{ messages.weekly_capacity_minutes }}
                </span>
              </div>
            </div>
          </section>
        </form>
      </div>

      <aside v-if="!loading && !loadFailed" class="panel surface-card preview" :class="{ conflict }" aria-labelledby="preview-title">
        <h2 id="preview-title" ref="previewTitle" tabindex="-1">{{ conflict ? "设置有更新" : "保存预览" }}</h2>
        <p v-if="conflict" class="notice" role="alert">
          服务器上的设置已更新，可能是上次保存已成功，也可能是其他设备做了修改。已保留本地输入，请核对后选择。
        </p>
        <p v-else class="hint">日历和时间规划保存到服务器后，其他设备刷新即可同步。</p>
        <p v-if="checking" role="status" class="hint">正在读取最新设置…</p>
        <p v-else-if="conflict && !latest" class="error" role="alert">暂时无法读取最新设置，请检查网络后重试。</p>
        <table class="preview-table" aria-labelledby="preview-title">
          <thead>
            <tr>
              <th scope="col">项目</th>
              <th v-if="settings || conflict" scope="col">{{ conflict ? "最新设置" : "已保存" }}</th>
              <th scope="col">{{ conflict ? "本地输入" : "本次设置" }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in changes" :key="row.label">
              <th scope="row">{{ row.label }}</th>
              <td v-if="settings || conflict">
                <span v-for="(part, index) in previewParts(row.label, row.current ?? '—')" :key="index"
                  class="preview-value-part">{{ part }}<wbr></span>
              </td>
              <td :class="{ changed: row.current != null && row.local !== row.current }">
                <span v-if="row.current != null && row.local !== row.current" class="sr-only">已修改，</span>
                <span v-for="(part, index) in previewParts(row.label, row.local)" :key="index"
                  class="preview-value-part">{{ part }}<wbr></span>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="preview-compact" aria-label="设置值对照">
          <section v-for="row in changes" :key="row.label" class="preview-compact__row">
            <h3>{{ row.label }}</h3>
            <dl class="preview-compact__values" :class="{ 'preview-compact__values--single': !settings && !conflict }">
              <div v-if="settings || conflict" class="preview-compact__value">
                <dt>{{ conflict ? "最新设置" : "已保存" }}</dt>
                <dd>
                  <span v-for="(part, index) in previewParts(row.label, row.current ?? '—')" :key="index"
                    class="preview-value-part">{{ part }}<wbr></span>
                </dd>
              </div>
              <div class="preview-compact__value">
                <dt>{{ conflict ? "本地输入" : "本次设置" }}</dt>
                <dd :class="{ changed: row.current != null && row.local !== row.current }">
                  <span v-if="row.current != null && row.local !== row.current" class="sr-only">已修改，</span>
                  <span v-for="(part, index) in previewParts(row.label, row.local)" :key="index"
                    class="preview-value-part">{{ part }}<wbr></span>
                </dd>
              </div>
            </dl>
          </section>
        </div>

        <div v-if="conflict" class="actions">
          <button type="button" class="btn" @click="copyDraft">复制本地输入</button>
          <p v-if="copyMessage" role="status" class="hint">{{ copyMessage }}</p>
          <textarea v-if="manualCopy" ref="copyArea" class="textarea" aria-label="本地输入"
            :value="copyText" rows="4" readonly />
          <button type="button" class="btn" :disabled="checking" @click="fetchLatest">重新获取最新设置</button>
          <template v-if="latest">
            <button type="button" class="btn" @click="resolveConflict(false)">放弃本地输入，使用最新设置</button>
            <button type="button" class="btn btn--primary" @click="resolveConflict(true)">保留本地输入，继续编辑</button>
          </template>
        </div>
        <div v-else ref="saveResult" class="actions" tabindex="-1">
          <p v-if="saveError" role="alert" class="error">{{ saveError }}</p>
          <p v-else-if="success" role="status" class="success">设置已保存</p>
          <p v-else-if="!settings" class="hint">请核对首次设置。</p>
          <p v-else-if="changed" class="hint pending">{{ changeCount }} 项修改待保存</p>
          <p v-else class="hint">与已保存的设置一致。</p>
          <button form="settings-form" class="btn btn--primary" type="submit" :disabled="saving || !changed">
            {{ saving ? "保存中…" : saveError ? "重试保存" : "保存设置" }}
          </button>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.settings-layout {
  display: grid;
  grid-template-columns: clamp(88px, 9vw, 144px) minmax(0, 1fr) clamp(278px, 26vw, 388px);
  align-items: start;
  gap: var(--surface-gap);
}
.section-nav, .preview:not(.conflict) { position: sticky; top: 24px; }
.section-nav { display: grid; gap: 4px; }
.section-nav a {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding-left: 14px;
  border-left: 2px solid var(--color-border);
  color: var(--color-text-muted);
  font-size: 14px;
  transition: border-color .15s, color .15s;
}
.section-nav a:is(:hover, :focus-visible),
.settings-layout:has(#appearance:target) a[href="#appearance"],
.settings-layout:has(#calendar-settings:target) a[href="#calendar-settings"],
.settings-layout:has(#planning:target) a[href="#planning"] {
  color: var(--color-primary);
  border-color: var(--color-primary);
}
.settings-sections, form { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--surface-gap); }
.settings-sections { container-type: inline-size; }
.panel {
  padding: var(--surface-padding);
  scroll-margin-block-start: 24px;
  overflow-wrap: anywhere;
}
h2 { font-size: 18px; font-weight: 650; }
h2 + p, .preview p + p { margin-top: 6px; }
.theme-options, .fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);
  margin-top: var(--space-4);
}
.theme-option {
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  transition: border-color .16s, box-shadow .16s;
}
.theme-option[aria-pressed="true"], .theme-option:hover { border-color: var(--color-primary); }
.theme-option[aria-pressed="true"] { box-shadow: 0 0 0 1px var(--color-primary); }
.theme-option--dark {
  --preview-bg: #0e1317;
  --preview-surface: #1b272d;
  --preview-accent: #72d6bf;
  --preview-text: #ecf1ef;
  --preview-backdrop: #354449;
}
.theme-option--light {
  --preview-bg: #f5f4ee;
  --preview-surface: #fffdf8;
  --preview-accent: #087a68;
  --preview-text: #202824;
  --preview-backdrop: #e2e0d7;
}
.theme-preview {
  display: grid;
  place-items: end center;
  background: var(--preview-backdrop);
  padding-top: 12px;
  color: var(--preview-text);
  overflow: hidden;
}
.theme-preview svg {
  width: 90%;
  max-width: 198px;
  transition: transform .16s ease;
  transform-origin: center bottom;
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .theme-option:hover .theme-preview svg { transform: translateY(-2px) scale(1.03); }
}
.theme-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  font-size: 14px;
  font-weight: 550;
}
.theme-label > svg {
  flex: none;
  color: var(--color-primary-contrast);
  background: var(--color-primary);
  border-radius: var(--radius-full);
  padding: 2px;
}
.field { gap: var(--space-2); min-width: 0; margin: 0; }
label { font-weight: 500; font-size: 14px; }
.input, .select, .btn { min-height: 44px; }
.hint, .error, .notice, .success { font-size: 13px; line-height: 1.65; }
.hint, th { color: var(--color-text-muted); }
.notice, .pending, .changed { color: var(--color-primary); }
.error { color: var(--color-danger); }
.success { color: var(--color-success); }
.load-error .btn { margin-top: 12px; }
[aria-invalid="true"] { border-color: var(--color-danger); }
.conflict { border-color: var(--color-warning); }
.conflict .notice { color: var(--color-warning); }
.preview { container: preview / inline-size; }
.preview :is(td, dd, .hint) { text-wrap: balance; }
.preview :is(td, dd) { overflow-wrap: anywhere; word-break: normal; hyphens: none; }
.preview-table {
  margin-top: var(--space-4);
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
  font-size: 13px;
}
th, td { padding: 14px 0; text-align: left; vertical-align: top; }
thead th { padding-block: 8px; font-size: 12px; }
th { font-weight: 500; }
tbody th { color: var(--color-text); }
th:not(:last-child), td:not(:last-child) { padding-right: var(--space-2); }
tr { border-bottom: 1px solid var(--color-border); }
td:not(:last-child) { color: var(--color-text-muted); }
.changed { font-weight: 600; }
.changed::before {
  content: "";
  display: inline-block;
  vertical-align: 2px;
  margin-right: 5px;
  width: 6px;
  height: 6px;
  background: currentColor;
  border-radius: 50%;
}
.actions { display: grid; gap: 12px; margin-top: var(--space-4); }
.actions .btn { line-height: 1.55; }
.preview-compact { display: none; }
@container (max-width: 480px) {
  .fields { grid-template-columns: minmax(0, 1fr); }
  .theme-options { gap: 12px; }
}
@media (max-width: 1023px) {
  .settings-layout { grid-template-columns: minmax(0, 1fr) minmax(278px, 38%); }
  .section-nav { display: none; }
}
/* The preview can become narrower when the section navigation appears. */
@container preview (max-width: 300px) {
  .preview-table { display: none; }
  .preview-compact { display: grid; margin-top: var(--space-4); }
  .preview-compact__row { padding-block: 12px; border-bottom: 1px solid var(--color-border); }
  .preview-compact__row:first-child { padding-top: 0; }
  .preview-compact__row:last-child { padding-bottom: 0; border-bottom: 0; }
  .preview-compact__row h3 { font-size: 13px; font-weight: 550; }
  .preview-compact__values {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin: 8px 0 0;
  }
  .preview-compact__values > div { min-width: 0; }
  .preview-compact__values dt { color: var(--color-text-muted); font-size: 11px; }
  .preview-compact__values dd {
    margin: 4px 0 0;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  .preview-compact__values--single { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 760px) {
  .settings-layout { grid-template-columns: minmax(0, 1fr); }
  .preview:not(.conflict) { position: static; }
  .fields { grid-template-columns: minmax(0, 1fr); }
  .input, .select { font-size: 16px; }
  .input, .select, #preview-title, .actions { scroll-margin-block: 88px; }
  .actions button { scroll-margin-bottom: calc(84px + env(safe-area-inset-bottom)); }
}
@media (max-height: 540px) {
  .preview:not(.conflict) { position: static; }
}
</style>
