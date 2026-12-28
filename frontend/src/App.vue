<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute } from "vue-router";
import { CalendarDays, LayoutDashboard, Moon, Settings2, Sun, Tags } from "@lucide/vue";
import { useTheme } from "@/composables/useTheme";

const navLinks = [
  { to: "/", label: "首页", icon: LayoutDashboard },
  { to: "/calendar", label: "日历", icon: CalendarDays },
  { to: "/tags", label: "标签", icon: Tags },
  { to: "/settings", label: "设置", icon: Settings2 },
];
const { theme, toggleTheme } = useTheme();

const route = useRoute();
const main = ref<HTMLElement>();
watch(() => route.path, (path, previous) => {
  const title = navLinks.find(link => link.to === path)?.label;
  document.title = title ? title + " · CC Assistant" : "CC Assistant";
  if (previous !== undefined) {
    window.scrollTo(0, 0);
    main.value?.focus({ preventScroll: true });
  }
}, { immediate: true, flush: "post" });
</script>

<template>
  <div class="app-shell">
    <a class="skip" href="#main">跳到正文</a>
    <header class="app-header">
      <RouterLink to="/" class="app-brand" aria-label="CC Assistant，返回首页">
        <svg aria-hidden="true" viewBox="0 0 36 36" fill="none" width="36" height="36">
          <rect x="1" y="1" width="34" height="34" rx="11" fill="var(--color-primary)" />
          <g stroke="var(--color-primary-contrast)" stroke-width="3.1" stroke-linecap="round">
            <path d="M17 10a8 8 0 1 0 0 16" />
            <path d="M26.5 10a8 8 0 1 0 0 16" />
          </g>
          <circle cx="25.5" cy="18" r="2" fill="var(--color-primary-contrast)" />
        </svg>
        <span>CC Assistant</span>
      </RouterLink>
      <nav class="app-nav" aria-label="主导航">
        <span class="nav-caption" aria-hidden="true">工作区</span>
        <RouterLink v-for="link in navLinks" :key="link.to" :to="link.to" class="app-nav__link">
          <component :is="link.icon" :size="20" aria-hidden="true" />
          {{ link.label }}
        </RouterLink>
      </nav>
      <div class="appearance">
        <button type="button" class="theme-toggle"
          :aria-label="theme === 'dark' ? '切换到浅色主题' : '切换到暗色主题'"
          :title="theme === 'dark' ? '切换到浅色主题' : '切换到暗色主题'"
          @click="toggleTheme">
          <component :is="theme === 'dark' ? Moon : Sun" :size="20" aria-hidden="true" />
          <span>{{ theme === "dark" ? "暗色" : "浅色" }}模式</span>
          <i class="switch" aria-hidden="true" />
        </button>
        <p>仅保存在当前浏览器</p>
      </div>
    </header>
    <main id="main" ref="main" class="app-main" tabindex="-1">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.app-shell { min-height: 100%; padding-left: var(--rail); }
.skip {
  position: fixed;
  inset: 8px auto auto 8px;
  padding: 10px 18px;
  background: var(--color-surface);
  border-radius: var(--radius-sm);
  z-index: 20;
}
.skip:not(:focus) { transform: translateY(-160%); }
.app-header {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 10;
  width: var(--rail);
  display: flex;
  flex-direction: column;
  gap: 48px;
  padding: 32px 16px 24px;
  background: var(--color-surface);
  border-right: 1px solid var(--color-border);
  overflow-y: auto;
}
.app-brand, .app-nav__link, .theme-toggle {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 46px;
  padding-inline: 14px;
  white-space: nowrap;
}
.app-brand {
  padding-inline: 8px;
  gap: 10px;
  font-size: 19px;
  letter-spacing: -.65px;
  font-weight: 650;
}
.app-nav { display: grid; gap: 6px; }
.nav-caption, .appearance p {
  color: var(--color-text-muted);
  font-size: 12px;
  padding: 0 14px;
}
.nav-caption { margin-bottom: 6px; letter-spacing: .1em; }
.app-nav__link, .theme-toggle {
  position: relative;
  color: var(--color-text-muted);
  font-size: 15px;
  font-weight: 500;
  border-radius: var(--radius-sm);
  transition: color .16s, background-color .16s;
}
.app-nav__link:hover, .theme-toggle:hover {
  background: var(--color-surface-2);
  color: var(--color-text);
}
.app-nav__link.router-link-exact-active {
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-weight: 600;
}
.app-nav__link.router-link-exact-active::after {
  content: "";
  position: absolute;
  right: 16px;
  width: 6px;
  height: 6px;
  background: currentColor;
  border-radius: 50%;
}
.appearance {
  margin-top: auto;
  padding-top: 16px;
  border-top: 1px solid var(--color-border);
}
.theme-toggle { width: 100%; font-size: 14px; color: var(--color-text); }
.switch {
  margin-left: auto;
  width: 32px;
  height: 19px;
  padding: 3px;
  border-radius: 10px;
  background: var(--color-primary);
}
.switch::before {
  content: "";
  display: block;
  background: var(--color-primary-contrast);
  width: 13px;
  height: 13px;
  border-radius: 50%;
  transform: translateX(13px);
  transition: transform .18s ease;
}
:root[data-theme="light"] .switch { background: var(--color-text-muted); }
:root[data-theme="light"] .switch::before { transform: none; }
.theme-toggle svg { transition: transform .18s ease; }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .theme-toggle:hover svg { transform: rotate(20deg); }
}
.app-main {
  width: 100%;
  max-width: var(--content-max);
  margin-inline: auto;
  padding: 0 var(--gutter) 32px;
  outline: none;
}
@media (max-width: 1023px) {
  .app-header { padding-inline: 10px; }
  .app-brand, .theme-toggle { justify-content: center; padding-inline: 0; }
  .app-brand span, .theme-toggle span, .appearance p, .switch, .nav-caption { display: none; }
  .app-nav__link {
    flex-direction: column;
    justify-content: center;
    font-size: 12px;
    min-height: 58px;
    gap: 3px;
    padding-inline: 0;
  }
  .app-nav__link.router-link-exact-active::after { display: none; }
}
@media (max-width: 760px) {
  .app-header {
    position: sticky;
    inset: 0 0 auto;
    width: 100%;
    height: calc(var(--header-h) + env(safe-area-inset-top));
    padding: env(safe-area-inset-top) var(--gutter) 0;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    border: 0;
    border-bottom: 1px solid var(--color-border);
    overflow: visible;
  }
  .app-brand { font-size: 17px; }
  .app-brand svg { width: 30px; }
  .app-brand span { display: inline; }
  .appearance { padding: 0; margin: 0; border: 0; }
  .theme-toggle { width: 44px; }
  .app-nav {
    position: fixed;
    inset: auto 0 0;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    background: var(--color-surface);
    border-top: 1px solid var(--color-border);
    padding: 6px var(--gutter) calc(6px + env(safe-area-inset-bottom));
  }
  .app-nav__link { min-height: 52px; }
  .app-main { padding-bottom: calc(var(--bottom-nav) + 20px); }
}
</style>
