<script setup lang="ts">
import { useTheme } from "@/composables/useTheme";

const navLinks = [
  { to: "/", label: "日历", icon: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M7 15h3" },
  { to: "/tags", label: "标签", icon: "M3 5v7l9 9a1.5 1.5 0 0 0 2 0l7-7a1.5 1.5 0 0 0 0-2l-9-9H5a2 2 0 0 0-2 2ZM8 7a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" },
  { to: "/settings", label: "设置", icon: "M3 7h3m5 0h10M3 17h10m5 0h3M6 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m7 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0" },
];
const { theme, toggleTheme } = useTheme();
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="app-header__inner">
        <RouterLink to="/" class="app-brand" aria-label="CC Assistant，返回日历">
          <svg aria-hidden="true" viewBox="0 0 36 36" fill="none" width="34" height="34">
            <rect x="2" y="4" width="32" height="30" rx="9" fill="var(--color-primary)" />
            <path d="M10 24l6-8 4 5 3-4 4 7Z" fill="var(--color-primary-contrast)" />
            <circle cx="24.5" cy="12" r="2.2" fill="var(--color-primary-contrast)" />
            <path d="M11 3v5m14-5v5" stroke="var(--color-surface)" stroke-width="3" stroke-linecap="round" />
          </svg>
          <span>CC Assistant</span>
        </RouterLink>
        <nav class="app-nav" aria-label="主导航">
          <RouterLink v-for="link in navLinks" :key="link.to" :to="link.to" class="app-nav__link">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <path :d="link.icon" />
            </svg>
            {{ link.label }}
          </RouterLink>
        </nav>
        <button type="button" class="theme-toggle"
          :aria-label="theme === 'dark' ? '切换到浅色主题' : '切换到暗色主题'"
          :title="theme === 'dark' ? '切换到浅色主题' : '切换到暗色主题'"
          @click="toggleTheme">
          <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <g v-if="theme === 'dark'">
              <circle cx="12" cy="12" r="4.2" />
              <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
            </g>
            <path v-else d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z" />
          </svg>
          <span>{{ theme === "dark" ? "浅色" : "暗色" }}</span>
        </button>
      </div>
    </header>
    <main class="app-main">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100%;
  background:
    radial-gradient(ellipse at 10% 0, var(--color-decoration-1), transparent 48%),
    radial-gradient(ellipse at 95% 45%, var(--color-decoration-2), transparent 55%);
}
.app-header {
  height: var(--header-h);
  border-bottom: 1px solid var(--color-border);
  background: color-mix(in srgb, var(--color-surface) 90%, transparent);
  backdrop-filter: blur(16px);
  position: sticky;
  top: 0;
  z-index: 10;
}
.app-header__inner, .app-main {
  width: 100%;
  max-width: var(--content-max);
  margin: 0 auto;
  padding-inline: var(--gutter);
}
.app-header__inner {
  height: 100%;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: var(--space-3);
}
.app-brand, .app-nav, .app-nav__link, .theme-toggle {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.app-brand {
  justify-self: start;
  font-weight: 650;
  font-size: 19px;
  letter-spacing: -0.6px;
  white-space: nowrap;
}
.app-nav { height: 100%; }
.app-nav__link, .theme-toggle {
  color: var(--color-text-muted);
  font-size: 14px;
  white-space: nowrap;
  transition: color .16s, background .16s;
}
.app-nav__link {
  position: relative;
  height: 100%;
  padding-inline: var(--space-4);
}
.app-nav__link::after {
  content: "";
  position: absolute;
  inset: auto 12px -1px;
  height: 3px;
  border-radius: 2px 2px 0 0;
  background: var(--color-primary);
  transform: scaleX(0);
  transition: transform .2s ease-out;
}
.app-nav__link:hover, .theme-toggle:hover { color: var(--color-text); }
.app-nav__link.router-link-exact-active { color: var(--color-primary); font-weight: 600; }
.app-nav__link.router-link-exact-active::after { transform: scaleX(1); }
.theme-toggle {
  justify-self: end;
  min-height: 36px;
  padding-inline: 13px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  font-size: 13px;
}
.theme-toggle:hover { background: var(--color-surface-2); }
.theme-toggle svg { transition: transform .3s ease; }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .theme-toggle:hover svg { transform: rotate(25deg); }
}
.app-main { padding-block: clamp(20px, 3.8vh, 42px) 40px; }
@media (max-width: 760px) {
  .app-header__inner { gap: 4px; }
  .app-brand span, .theme-toggle span { display: none; }
  .app-brand, .theme-toggle { width: 40px; height: 40px; justify-content: center; padding: 0; }
  .theme-toggle { border: 0; }
  .app-nav { gap: 0; }
  .app-nav__link { gap: 5px; padding-inline: clamp(7px, 2.6vw, 16px); }
  .app-nav__link::after { inset-inline: 8px; }
  .app-main { padding-block: 16px max(24px, env(safe-area-inset-bottom)); }
}
@media (max-width: 350px) {
  .app-nav__link svg { display: none; }
  .app-nav__link { padding-inline: 14px; }
}
</style>
