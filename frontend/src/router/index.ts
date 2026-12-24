import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";

import CalendarView from "@/views/CalendarView.vue";
import SettingsView from "@/views/SettingsView.vue";
import TagsView from "@/views/TagsView.vue";

// Routes grow per frontend slice: FE4 rules, FE5 meal library, FE6 daily
// plans. Calendar is the default landing view.
const routes: RouteRecordRaw[] = [
  { path: "/", name: "calendar", component: CalendarView },
  { path: "/tags", name: "tags", component: TagsView },
  { path: "/settings", name: "settings", component: SettingsView },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
