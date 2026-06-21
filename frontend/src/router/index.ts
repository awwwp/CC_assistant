import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";

import HomeView from "@/views/HomeView.vue";

// Routes grow per frontend slice: FE2 calendar, FE3 events/tags, FE4 rules,
// FE5 meal library, FE6 daily plans.
const routes: RouteRecordRaw[] = [
  { path: "/", name: "home", component: HomeView },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
