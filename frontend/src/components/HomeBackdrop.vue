<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from "vue";

const backdrop = ref<HTMLElement>();
let frame = 0;
let motion: MediaQueryList | undefined;

function follow(event: PointerEvent) {
  if (event.pointerType !== "mouse") return;
  if (!motion?.matches) {
    reset();
    return;
  }
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const style = backdrop.value?.style;
    style?.setProperty("--spot-x", event.clientX + "px");
    style?.setProperty("--spot-y", event.clientY + "px");
    style?.setProperty("--drift", (event.clientX / window.innerWidth - .5) * 44 + "px");
    style?.setProperty("--rise", (event.clientY / window.innerHeight - .5) * 24 + "px");
  });
}
function reset() {
  cancelAnimationFrame(frame);
  backdrop.value?.removeAttribute("style");
}
onMounted(() => {
  motion = window.matchMedia?.("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  motion?.addEventListener("change", reset);
  window.addEventListener("pointermove", follow, { passive: true });
  document.documentElement.addEventListener("pointerleave", reset);
  window.addEventListener("blur", reset);
});
onBeforeUnmount(() => {
  reset();
  motion?.removeEventListener("change", reset);
  window.removeEventListener("pointermove", follow);
  document.documentElement.removeEventListener("pointerleave", reset);
  window.removeEventListener("blur", reset);
});
</script>

<template>
  <div ref="backdrop" class="backdrop" aria-hidden="true">
    <div class="grid-light"></div>
    <svg viewBox="0 0 760 145" fill="none" preserveAspectRatio="none">
      <g stroke="currentColor" stroke-width=".9">
        <path v-for="i in 18" :key="i" :opacity=".09 + i * .013"
          :d="`M0 ${88 + i * 2} C170 ${-5 + i * 4}, 250 ${190 - i * 6}, 403 ${75 + i * 2} S580 ${50 + i * 3}, 760 ${72 - i * 2}`" />
      </g>
      <g class="orbit">
        <circle cx="476" cy="40" r="13" fill="var(--color-amber-soft)" />
        <circle cx="476" cy="40" r="5" fill="var(--color-amber)" />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.backdrop {
  pointer-events: none;
  position: fixed;
  z-index: -1;
  inset: 0;
  overflow: hidden;
  color: var(--color-primary);
  background: radial-gradient(ellipse at 68% 0, var(--color-primary-soft), transparent 49%);
}
.backdrop::before, .grid-light {
  content: "";
  position: absolute;
  inset: 0;
  background-image: radial-gradient(currentColor 1px, transparent 1.2px);
  background-size: 22px 22px;
}
.backdrop::before { opacity: .13; }
.grid-light {
  background-color: var(--color-primary-soft);
  mask-image: radial-gradient(260px circle at var(--spot-x, -300px) var(--spot-y, -300px), #0009, transparent);
}
svg {
  position: absolute;
  width: min(60vw, 840px);
  top: 0;
  height: 145px;
  left: calc(50% + var(--rail) / 2);
  mask-image: linear-gradient(90deg, transparent, black 24%, black 70%, transparent);
  transform: translate(calc(-50% + var(--drift, 0px)), var(--rise, 0px));
}
.orbit { transform: translate(var(--drift, 0px), var(--rise, 0px)); }
svg, .orbit { transition: transform .42s ease-out; }
@media (max-width: 760px) {
  svg { top: var(--header-h); width: 76vw; height: 118px; opacity: .58; }
}
@media (max-width: 480px) { svg { display: none; } }
@media (prefers-reduced-motion: reduce) {
  .grid-light { background-color: transparent; mask-image: none; }
  svg, .orbit { transform: none; transition: none; }
}
</style>
