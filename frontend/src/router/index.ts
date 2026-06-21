import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";

import CalendarView from "@/views/CalendarView.vue";

// Routes grow per frontend slice: FE3 events/tags, FE4 rules, FE5 meal
// library, FE6 daily plans. Calendar is the default landing view.
const routes: RouteRecordRaw[] = [
  { path: "/", name: "calendar", component: CalendarView },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
