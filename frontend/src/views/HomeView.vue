<script setup lang="ts">
import { computed, ref } from "vue";
import { ArrowUpRight } from "@lucide/vue";
import CalendarView from "./CalendarView.vue";
import HomeBackdrop from "@/components/HomeBackdrop.vue";
import RecurrenceSummary from "@/components/RecurrenceSummary.vue";
import NutritionSummary from "@/components/NutritionSummary.vue";

const calendar = ref<InstanceType<typeof CalendarView>>();
const week = ref<InstanceType<typeof RecurrenceSummary>>();
const todayLabel = computed(() => {
  const today = calendar.value?.today;
  return today && new Date(today + "T12:00:00Z").toLocaleDateString("zh-CN", {
    month: "long", day: "numeric", weekday: "long", timeZone: "UTC",
  });
});
</script>

<template>
  <div class="home">
    <HomeBackdrop />
    <header class="page-heading">
      <div>
        <span class="eyebrow">OVERVIEW</span>
        <h1>日程总览</h1>
        <p v-if="todayLabel">今天是 {{ todayLabel }}</p>
      </div>
      <RouterLink class="btn full-calendar" :to="{ path: '/calendar', query: { date: calendar?.selectedDate || undefined } }">
        完整日历 <ArrowUpRight :size="17" aria-hidden="true" />
      </RouterLink>
    </header>
    <CalendarView ref="calendar" compact :external-busy="week?.saving != null"
      @tasks-changed="week?.refresh()" />
    <div v-if="calendar?.today" class="summaries">
      <RecurrenceSummary ref="week" :today="calendar.today" :week-starts-on="calendar.weekStartsOn"
        :busy="calendar.acting" @updated="calendar?.refresh()" />
      <NutritionSummary :today="calendar.today" />
    </div>
  </div>
</template>

<style scoped>
.home { isolation: isolate; }
.page-heading { position: relative; min-height: 132px; }
.full-calendar { background: var(--color-surface); }
.full-calendar:hover { color: var(--color-primary); border-color: var(--color-primary-border); }
.summaries {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
  margin-top: var(--surface-gap);
  gap: var(--surface-gap);
}
@media (max-width: 760px) {
  .page-heading { min-height: 112px; }
  .full-calendar { padding-inline: 10px; font-size: 13px; }
  .summaries { grid-template-columns: minmax(0, 1fr); }
}
</style>
