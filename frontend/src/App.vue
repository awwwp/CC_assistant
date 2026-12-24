<script setup lang="ts">
// App shell: slim header with nav + routed content area. Nav links grow as
// each feature view lands. Kept deliberately custom — no UI kit.
const navLinks = [
  { to: "/", label: "日历" },
  { to: "/tags", label: "标签" },
  { to: "/settings", label: "设置" },
];
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="app-header__inner">
        <span class="app-brand">日程 + 饮食助手</span>
        <nav class="app-nav" aria-label="主导航">
          <RouterLink
            v-for="link in navLinks"
            :key="link.to"
            :to="link.to"
            class="app-nav__link"
          >
            {{ link.label }}
          </RouterLink>
        </nav>
      </div>
    </header>
    <main class="app-main">
      <router-view />
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100%;
  display: flex;
  flex-direction: column;
}

.app-header {
  height: var(--header-h);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
  position: sticky;
  top: 0;
  z-index: 10;
}

.app-header__inner {
  max-width: var(--content-max);
  height: 100%;
  margin: 0 auto;
  padding: 0 var(--space-4);
  display: flex;
  align-items: center;
  gap: var(--space-6);
}

.app-brand {
  font-weight: 600;
  font-size: 16px;
  letter-spacing: 0.3px;
}

.app-nav {
  display: flex;
  gap: var(--space-2);
}
.app-nav__link {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  font-size: 14px;
}
.app-nav__link:hover {
  color: var(--color-text);
  background: var(--color-surface-2);
}
.app-nav__link.router-link-exact-active {
  color: var(--color-text);
  background: var(--color-surface-2);
}

.app-main {
  flex: 1;
  width: 100%;
  max-width: var(--content-max);
  margin: 0 auto;
  padding: var(--space-5) var(--space-4);
}

@media (max-width: 560px) {
  .app-header__inner {
    justify-content: space-between;
    gap: var(--space-1);
    padding-inline: var(--space-3);
  }
  .app-brand { font-size: 14px; }
  .app-nav { gap: 0; }
  .app-nav__link {
    padding: var(--space-3) var(--space-2);
    white-space: nowrap;
  }
}
</style>
