import { readonly, ref } from "vue";

export type AppTheme = "dark" | "light";

const storageKey = "cc-assistant-theme";
const theme = ref<AppTheme>("dark");

function applyTheme(value: AppTheme) {
  theme.value = value;
  document.documentElement.dataset.theme = value;
}

export function initializeTheme() {
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(storageKey);
  } catch {
    // Storage may be unavailable in a restricted browser profile.
  }
  applyTheme(stored === "light" ? "light" : "dark");
}

function setTheme(value: AppTheme) {
  applyTheme(value);
  try {
    window.localStorage.setItem(storageKey, value);
  } catch {
    // Keep the selected appearance for this session.
  }
}

function toggleTheme() {
  setTheme(theme.value === "dark" ? "light" : "dark");
}

export function useTheme() {
  return { theme: readonly(theme), setTheme, toggleTheme };
}
