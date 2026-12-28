import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";

import CalendarView from "@/views/CalendarView.vue";
import HomeView from "@/views/HomeView.vue";
import SettingsView from "@/views/SettingsView.vue";
import TagsView from "@/views/TagsView.vue";

// Calendar remains available before preferences have been confirmed.
const routes: RouteRecordRaw[] = [
  { path: "/", name: "home", component: HomeView },
  {
    path: "/calendar", name: "calendar", component: CalendarView,
    props: route => ({ initialDate: typeof route.query.date === "string" ? route.query.date : undefined }),
  },
  { path: "/tags", name: "tags", component: TagsView },
  { path: "/settings", name: "settings", component: SettingsView },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
