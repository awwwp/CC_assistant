<script setup lang="ts">
import axios from "axios";
import { computed, nextTick, onMounted, reactive, ref } from "vue";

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
const { theme, setTheme } = useTheme();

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
const changed = computed(() => changes.value.some(row => row.local !== row.current));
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
  }
}

onMounted(load);
</script>

<template>
  <section class="settings-page" aria-labelledby="settings-title">
    <h1 id="settings-title" class="page-title">用户设置</h1>
    <p class="page-subtitle">调整外观、日历和时间规划偏好。</p>

    <div class="panel appearance-panel">
      <div class="panel-heading">
        <div>
          <h2>外观</h2>
          <p class="hint">切换后立即生效，仅保存在当前浏览器。</p>
        </div>
        <span class="appearance-mark" aria-hidden="true">✦</span>
      </div>
      <div class="theme-options" role="group" aria-label="主题选择">
        <button
          type="button"
          class="theme-option"
          :class="{ 'theme-option--active': theme === 'dark' }"
          :aria-pressed="theme === 'dark'"
          @click="setTheme('dark')"
        >
          <span class="theme-option__swatch theme-option__swatch--dark" aria-hidden="true" />
          <span><strong>暗色</strong><small>夜间山谷</small></span>
        </button>
        <button
          type="button"
          class="theme-option"
          :class="{ 'theme-option--active': theme === 'light' }"
          :aria-pressed="theme === 'light'"
          @click="setTheme('light')"
        >
          <span class="theme-option__swatch theme-option__swatch--light" aria-hidden="true" />
          <span><strong>浅色</strong><small>晨光山谷</small></span>
        </button>
      </div>
    </div>

    <p v-if="loading" role="status">正在读取设置…</p>
    <div v-else-if="loadFailed" class="panel">
      <p class="error" role="alert">{{ loadFailed }}</p>
      <button class="btn" @click="load">重试加载</button>
    </div>

    <form v-else novalidate @submit.prevent="submit" @input="clearFeedback">
      <div class="panel">
        <h2>日历</h2>
        <p v-if="!settings && !conflict" class="notice">
          {{ deviceZone ? "已预填这台设备的时区，请确认后保存。" : "未检测到设备时区，请手动选择后保存。" }}
        </p>
        <div class="fields">
          <div class="field">
            <label for="settings-timezone">时区</label>
            <input id="settings-timezone" v-model="form.time_zone" class="input"
              list="settings-zones" placeholder="例如 Asia/Taipei" spellcheck="false"
              autocomplete="off" :disabled="saving" required
              :aria-invalid="invalid === 'time_zone'" aria-describedby="zone-help" />
            <datalist id="settings-zones">
              <option v-for="zone in zones" :key="zone" :value="zone" />
            </datalist>
            <span id="zone-help" class="hint">决定日历中的今天。旧事件的时间保持原样。</span>
            <span v-if="invalid === 'time_zone'" class="error" role="alert">{{ messages.time_zone }}</span>
          </div>

          <div class="field">
            <label for="settings-week-start">每周起始日</label>
            <select id="settings-week-start" v-model.number="form.week_starts_on" class="select"
              :disabled="saving" :aria-invalid="invalid === 'week_starts_on'">
              <option :value="1">周一</option>
              <option :value="7">周日</option>
            </select>
            <span class="hint">决定月历第一列显示星期几。</span>
            <span v-if="invalid === 'week_starts_on'" class="error" role="alert">{{ messages.week_starts_on }}</span>
          </div>
        </div>

        <h2>时间规划</h2>
        <div class="fields">
          <div class="field">
            <label for="settings-block-minutes">默认时间块长度（分钟）</label>
            <input id="settings-block-minutes" v-model.number="form.block_minutes"
              class="input" type="number" inputmode="numeric" min="1" max="1440" step="1"
              :disabled="saving" required :aria-invalid="invalid === 'block_minutes'" />
            <span class="hint">可填 1 至 1,440 分钟，供以后新建时间块时预填。</span>
            <span v-if="invalid === 'block_minutes'" role="alert" class="error">{{ messages.block_minutes }}</span>
          </div>

          <div class="field">
            <label for="settings-capacity">每周可用时间（分钟，可选）</label>
            <input id="settings-capacity" v-model.number="form.weekly_capacity_minutes"
              class="input" type="number" inputmode="numeric" min="0" max="10080" step="1"
              :disabled="saving" placeholder="留空表示未设置"
              :aria-invalid="invalid === 'weekly_capacity_minutes'" />
            <span class="hint">最多 10,080 分钟。填 0 表示每周没有可用时间。</span>
            <span v-if="invalid === 'weekly_capacity_minutes'" role="alert" class="error">
              {{ messages.weekly_capacity_minutes }}
            </span>
          </div>
        </div>
        <p class="hint">日历和时间规划偏好保存到服务器后，其他设备刷新即可同步。</p>
      </div>

      <div class="panel" :class="{ conflict }">
        <h2>{{ conflict ? "设置有更新" : "保存预览" }}</h2>
        <p v-if="conflict" class="notice" role="alert">
          服务器上的设置已更新，可能是上次保存已成功，也可能是其他设备做了修改。本地输入仍在，请核对后选择保留哪一份。
        </p>
        <p v-if="checking" role="status">正在读取最新设置…</p>
        <p v-else-if="conflict && !latest" class="error" role="alert">暂时无法读取最新设置，请检查网络后重试。</p>
        <table>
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
              <td v-if="settings || conflict">{{ row.current ?? "—" }}</td>
              <td :class="{ changed: row.local !== row.current }">{{ row.local }}</td>
            </tr>
          </tbody>
        </table>

        <div v-if="conflict" class="actions">
          <button type="button" class="btn" @click="copyDraft">复制本地输入</button>
          <button type="button" class="btn" :disabled="checking" @click="fetchLatest">重新获取最新设置</button>
          <template v-if="latest">
            <button type="button" class="btn" @click="resolveConflict(false)">放弃本地输入，使用最新设置</button>
            <button type="button" class="btn btn--primary" @click="resolveConflict(true)">保留本地输入，继续编辑</button>
          </template>
          <p v-if="copyMessage" role="status">{{ copyMessage }}</p>
          <textarea v-if="manualCopy" ref="copyArea" class="textarea" aria-label="本地输入"
            :value="copyText" rows="4" readonly />
        </div>
        <div v-else class="actions">
          <p v-if="saveError" role="alert" class="error">{{ saveError }}</p>
          <p v-else-if="success" role="status" class="success">设置已保存</p>
          <p v-else-if="changed" class="hint">确认以上内容后保存。</p>
          <p v-else class="hint">与已保存的设置一致。</p>
          <button class="btn btn--primary" type="submit" :disabled="saving || !changed">
            {{ saving ? "保存中…" : saveError ? "重试保存" : "保存设置" }}
          </button>
        </div>
      </div>
    </form>
  </section>
</template>

<style scoped>
.settings-page { max-width: 800px; margin: 0 auto; }
h2 { margin-bottom: var(--space-3); font-size: 17px; }
.page-subtitle { margin-bottom: var(--space-5); }
.panel {
  margin-bottom: var(--space-4);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-1);
}
.panel-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
}
.panel-heading h2 { margin-bottom: var(--space-1); }
.appearance-mark {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  flex: 0 0 auto;
  color: var(--color-primary);
  border: 1px solid var(--color-primary-border);
  border-radius: 50%;
  background: var(--color-primary-soft);
}
.theme-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  margin-top: var(--space-4);
}
.theme-option {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 72px;
  padding: var(--space-3);
  color: var(--color-text-muted);
  text-align: left;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
  transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease;
}
.theme-option:hover,
.theme-option--active {
  border-color: var(--color-primary);
  background: var(--color-primary-soft);
}
.theme-option--active { color: var(--color-text); }
.theme-option span:last-child { display: grid; gap: 2px; }
.theme-option small { color: var(--color-text-muted); font-size: 12px; }
.theme-option__swatch {
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  border-radius: 10px;
  box-shadow: inset 0 0 0 1px var(--color-border);
}
.theme-option__swatch--dark { background: linear-gradient(135deg, #0f1115 45%, #5dd6bf); }
.theme-option__swatch--light { background: linear-gradient(135deg, #fffefa 45%, #178e7b); }
.notice, .panel > .error { margin-bottom: var(--space-3); }
.notice, .changed { color: var(--color-primary); }
.notice, label, table, .actions { font-size: 14px; }
.fields { display: grid; gap: var(--space-5); grid-template-columns: repeat(2, minmax(0, 1fr)); }
.field { gap: var(--space-2); }
.input, .select, .btn { min-height: 42px; }
.hint, .error { font-size: 13px; }
.hint, th, td { color: var(--color-text-muted); }
.error { color: var(--color-danger); }
.success { color: var(--color-success); }
[aria-invalid="true"] { border-color: var(--color-danger); }
.conflict { border-color: var(--color-warning); }
.conflict .notice { color: var(--color-warning); }
table { width: 100%; table-layout: fixed; border-collapse: collapse; }
th, td { padding-block: var(--space-2); text-align: left; overflow-wrap: anywhere; }
th { font-weight: 500; }
td { color: var(--color-text); }
th:not(:last-child), td:not(:last-child) { padding-right: var(--space-2); }
tr { border-bottom: 1px solid var(--color-border); }
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-top: var(--space-4);
}
@media (max-width: 560px) {
  .panel { padding: var(--space-4); }
  .theme-options { gap: 8px; }
  .theme-option { min-height: 60px; padding: 9px; gap: 8px; }
  .theme-option small { display: none; }
  .fields { grid-template-columns: minmax(0, 1fr); gap: 0; }
  .input, .select { font-size: 16px; }
  .actions .btn { width: 100%; }
}
</style>
