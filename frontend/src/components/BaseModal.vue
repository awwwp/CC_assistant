<script lang="ts">
// A leaving dialog can still be in the DOM. Track active dialogs in opening order.
let nextModalId = 0;
const openDialogs: string[] = [];
</script>

<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { TriangleAlert, X } from "@lucide/vue";

const props = defineProps<{ open: boolean; title: string; busy?: boolean; wide?: boolean; danger?: boolean }>();
const emit = defineEmits<{ close: [] }>();

const titleId = `modal-title-${++nextModalId}`;
const modalRoot = ref<HTMLElement | null>(null);
const modalCard = ref<HTMLElement | null>(null);

function isTopMost() {
  return props.open && openDialogs.at(-1) === titleId;
}

function requestClose() {
  if (isTopMost() && !props.busy) emit("close");
}

function focusableElements() {
  const controls = modalCard.value?.querySelectorAll<HTMLElement>(
    "button, [href], input, select, textarea, [tabindex], [contenteditable=true]",
  );
  return Array.from(controls ?? []).filter((el) =>
    el.tabIndex >= 0 && !el.matches(":disabled, input[type=hidden]") &&
    !el.closest('[inert], [hidden], [aria-hidden="true"]') &&
    getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden",
  );
}

function initialFocus() {
  const elements = focusableElements();
  const first = elements.find(el => el.hasAttribute("autofocus"))
    ?? elements.find(el => el.matches(".modal-body :is(input, textarea, select, [contenteditable=true])"))
    ?? elements.find(el => el.matches("[data-modal-cancel], .modal-footer .btn--ghost"))
    ?? elements[0] ?? modalCard.value;
  first?.focus();
}

function containFocus() {
  if (isTopMost() && !modalCard.value?.contains(document.activeElement)) initialFocus();
}

function onKeydown(event: KeyboardEvent) {
  if (!isTopMost() || event.defaultPrevented || event.isComposing) return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopImmediatePropagation();
    requestClose();
    return;
  }
  if (event.key !== "Tab") return;

  // Let the browser handle navigation within native date/time controls.
  const elements = focusableElements();
  const first = elements[0];
  const last = elements.at(-1);
  const active = document.activeElement;
  if (!elements.includes(active as HTMLElement) || active === (event.shiftKey ? first : last)) {
    event.preventDefault();
    const target = (event.shiftKey ? last : first) ?? modalCard.value;
    target?.focus();
  }
}

// Some mobile keyboards only resize the visual viewport, leaving 100dvh unchanged.
function fitViewport() {
  const viewport = window.visualViewport;
  const root = modalRoot.value;
  if (!root || !viewport) return;
  root.style.top = `${viewport.offsetTop}px`;
  root.style.height = `${viewport.height}px`;
}

watch(() => props.open, (open, _, onCleanup) => {
  if (!open) return;
  const trigger = document.activeElement;
  openDialogs.push(titleId);
  document.addEventListener("keydown", onKeydown);
  document.addEventListener("focusin", containFocus);
  window.visualViewport?.addEventListener("resize", fitViewport);
  window.visualViewport?.addEventListener("scroll", fitViewport);
  nextTick(() => {
    fitViewport();
    if (isTopMost()) initialFocus();
  });

  onCleanup(() => {
    const wasTop = openDialogs.at(-1) === titleId;
    openDialogs.splice(openDialogs.indexOf(titleId), 1);
    document.removeEventListener("keydown", onKeydown);
    document.removeEventListener("focusin", containFocus);
    window.visualViewport?.removeEventListener("resize", fitViewport);
    window.visualViewport?.removeEventListener("scroll", fitViewport);
    if (wasTop && trigger instanceof HTMLElement) nextTick(() => trigger.focus({ preventScroll: true }));
  });
}, { immediate: true });

watch(() => props.busy, () => {
  if (!isTopMost()) return;
  const active = document.activeElement;
  if (active === modalCard.value || active?.matches(":disabled") || !modalCard.value?.contains(active)) {
    initialFocus();
  }
}, { flush: "post" });
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="open"
        ref="modalRoot"
        class="modal-root"
        role="dialog"
        aria-modal="true"
        :aria-busy="busy"
        :aria-labelledby="titleId"
      >
        <div class="modal-overlay" @click="requestClose" />
        <div ref="modalCard" class="modal-card" :class="{ wide, danger }" tabindex="-1">
          <header class="modal-header">
            <h2 :id="titleId" class="modal-title">
              <TriangleAlert v-if="danger" aria-hidden="true" :size="21" />
              {{ title }}
            </h2>
            <button type="button" class="modal-close" aria-label="关闭" :disabled="busy" @click="requestClose">
              <X aria-hidden="true" :size="18" />
            </button>
          </header>
          <div class="modal-body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="modal-footer">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-root {
  position: fixed;
  inset: 0 0 auto;
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: max(var(--space-4), env(safe-area-inset-top))
    max(var(--space-4), env(safe-area-inset-right))
    max(var(--space-4), env(safe-area-inset-bottom))
    max(var(--space-4), env(safe-area-inset-left));
}
.modal-overlay {
  position: absolute;
  inset: 0;
  background: var(--color-overlay);
  backdrop-filter: blur(4px);
}
.modal-card {
  position: relative;
  width: min(480px, 100%);
  min-width: 0;
  max-height: min(100%, 720px);
  display: flex;
  flex-direction: column;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-dialog);
  overflow: clip;
  box-shadow: var(--shadow-2);
}
.modal-card.wide { width: min(600px, 100%); }
.modal-card.danger { width: min(424px, 100%); }
.danger .modal-title svg { color: var(--color-danger); }
.modal-header, .modal-footer {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-shrink: 0;
  padding: var(--space-3) var(--space-5);
}
.modal-header {
  justify-content: space-between;
  border-bottom: 1px solid var(--color-border);
}
.modal-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 19px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.modal-close {
  color: var(--color-text-muted);
  width: 44px;
  height: 44px;
  margin-right: -10px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: var(--radius-sm);
}
.modal-close:hover:not(:disabled) {
  background: var(--color-surface-2);
  color: var(--color-text);
}
.modal-close:disabled {
  opacity: .55;
  cursor: wait;
}
.modal-body {
  min-height: 0;
  padding: var(--space-5);
  overflow-y: auto;
  overscroll-behavior: contain;
}
.modal-footer {
  justify-content: flex-end;
  flex-wrap: wrap;
  background: color-mix(in srgb, var(--color-surface-2) 50%, var(--color-surface));
  border-top: 1px solid var(--color-border);
}

.modal-footer :slotted(button) { min-width: 84px; }
.modal-leave-active { pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .modal-enter-active,
  .modal-leave-active {
    transition: opacity 0.18s ease;
  }
  .modal-enter-active .modal-card,
  .modal-leave-active .modal-card {
    transition: transform 0.18s ease;
  }
  .modal-enter-from,
  .modal-leave-to {
    opacity: 0;
  }
  .modal-enter-from .modal-card,
  .modal-leave-to .modal-card {
    transform: translateY(12px) scale(0.98);
  }
}

@media (max-width: 560px) {
  .modal-header, .modal-footer { padding: var(--space-2) var(--space-4); }
  .modal-root { align-items: flex-end; padding: max(8px, env(safe-area-inset-top)) 0 0; }
  .modal-card { border-radius: var(--radius-dialog) var(--radius-dialog) 0 0; max-height: 100%; }
  .modal-footer { padding-bottom: max(12px, env(safe-area-inset-bottom)); }
  .modal-footer :slotted(button) { flex: 1; }
  .modal-title { font-size: 17px; }
  .modal-body { padding: var(--space-4); }
}
</style>
