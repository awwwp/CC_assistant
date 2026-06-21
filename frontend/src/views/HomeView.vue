<script setup lang="ts">
import { onMounted, ref } from "vue";

import { getHealth } from "@/api/health";

type ConnState = "checking" | "ok" | "error";

const conn = ref<ConnState>("checking");
const detail = ref<string>("");

const sections = [
  { key: "FE2", title: "日历视图", desc: "月视图 + 事件/任务,点开某天看详情" },
  { key: "FE3", title: "备忘 / 事件", desc: "标签管理 + 一次性事件" },
  { key: "FE4", title: "周期任务", desc: "周期计划表 + 打卡 / 撤销" },
  { key: "FE5", title: "饮食库", desc: "食物库 + 餐单模板" },
  { key: "FE6", title: "每日饮食", desc: "按当日任务自动生成 + 吃了打勾" },
];

onMounted(async () => {
  try {
    const res = await getHealth();
    conn.value = res.status === "ok" ? "ok" : "error";
    detail.value = `status=${res.status}`;
  } catch (e) {
    conn.value = "error";
    detail.value = e instanceof Error ? e.message : String(e);
  }
});
</script>

<template>
  <div class="home">
    <section class="hero">
      <h1 class="hero__title">前端骨架已就绪</h1>
      <p class="hero__sub">FE1 完成 · 自定义组件优先 · 下一步接入日历视图</p>
    </section>

    <div class="status-card" :class="`status-card--${conn}`">
      <span class="status-dot" />
      <div class="status-text">
        <strong v-if="conn === 'checking'">正在连接后端…</strong>
        <strong v-else-if="conn === 'ok'">后端连接正常</strong>
        <strong v-else>后端连接失败</strong>
        <span class="status-detail">{{ detail || "GET /health" }}</span>
      </div>
    </div>

    <h2 class="section-heading">接下来的页面</h2>
    <ul class="section-grid">
      <li v-for="s in sections" :key="s.key" class="section-item">
        <span class="section-badge">{{ s.key }}</span>
        <div>
          <div class="section-title">{{ s.title }}</div>
          <div class="section-desc">{{ s.desc }}</div>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.hero {
  margin-bottom: var(--space-6);
}
.hero__title {
  font-size: 28px;
  font-weight: 700;
  margin-bottom: var(--space-2);
}
.hero__sub {
  color: var(--color-text-muted);
}

.status-card {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  margin-bottom: var(--space-6);
}
.status-dot {
  width: 10px;
  height: 10px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
  background: var(--color-warning);
}
.status-card--ok .status-dot {
  background: var(--color-success);
}
.status-card--error .status-dot {
  background: var(--color-danger);
}
.status-text {
  display: flex;
  flex-direction: column;
}
.status-detail {
  color: var(--color-text-muted);
  font-family: var(--font-mono);
  font-size: 12px;
}

.section-heading {
  font-size: 15px;
  font-weight: 600;
  color: var(--color-text-muted);
  margin-bottom: var(--space-3);
}
.section-grid {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: var(--space-3);
}
.section-item {
  display: flex;
  gap: var(--space-3);
  align-items: flex-start;
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.section-badge {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--color-primary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 2px 6px;
  flex-shrink: 0;
}
.section-title {
  font-weight: 600;
  margin-bottom: 2px;
}
.section-desc {
  font-size: 13px;
  color: var(--color-text-muted);
}
</style>
