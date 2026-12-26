// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { initializeTheme, useTheme } from "@/composables/useTheme";

const key = "cc-assistant-theme";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.removeItem(key);
  delete document.documentElement.dataset.theme;
});

test("missing and unknown device preferences both default to dark", () => {
  initializeTheme();
  expect(document.documentElement.dataset.theme).toBe("dark");
  useTheme().setTheme("light");
  window.localStorage.setItem(key, "unknown");
  initializeTheme();
  expect(useTheme().theme.value).toBe("dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
});

test("the header and settings share the restored theme and persist changes", () => {
  window.localStorage.setItem(key, "light");
  initializeTheme();
  const header = useTheme();
  const settings = useTheme();
  expect(header.theme.value).toBe("light");
  expect(document.documentElement.dataset.theme).toBe("light");
  header.toggleTheme();
  expect(settings.theme.value).toBe("dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(window.localStorage.getItem(key)).toBe("dark");
  settings.setTheme("light");
  expect(header.theme.value).toBe("light");
  expect(window.localStorage.getItem(key)).toBe("light");
});

test("blocked storage still allows switching for the current session", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Storage unavailable", "SecurityError");
  });
  initializeTheme();
  const { theme, toggleTheme } = useTheme();
  expect(theme.value).toBe("dark");
  toggleTheme();
  expect(theme.value).toBe("light");
  expect(document.documentElement.dataset.theme).toBe("light");
});
