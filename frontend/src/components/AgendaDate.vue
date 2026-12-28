<script setup lang="ts">
import { computed, onBeforeUnmount } from "vue";

const props = defineProps<{ date: string; today: boolean }>();
const selected = computed(() => new Date(props.date + "T12:00:00"));
const weekday = computed(() => selected.value.toLocaleDateString("zh-CN", { weekday: "long" }));
let frame = 0;

function follow(event: PointerEvent) {
  if (event.pointerType !== "mouse" ||
    !window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
  const card = event.currentTarget as HTMLElement;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    card.style.setProperty("--x", String(x));
    card.style.setProperty("--y", String(y));
  });
}
function reset(event: PointerEvent) {
  cancelAnimationFrame(frame);
  const card = event.currentTarget as HTMLElement;
  card.style.removeProperty("--x");
  card.style.removeProperty("--y");
}
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <header class="scene" @pointermove="follow" @pointerleave="reset" @pointercancel="reset">
    <svg aria-hidden="true" viewBox="0 0 360 158" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sky" x1=".2" y1="0" x2=".7" y2="1">
          <stop stop-color="var(--sky-top)" />
          <stop offset="1" stop-color="var(--sky-base)" />
        </linearGradient>
        <path id="pine" d="M0 0l-4 10h2l-5 9h3l-6 10h8v4h4v-4h8l-6-10h3l-5-9h2Z" />
        <path id="star" d="M0-4Q0 0 3 0Q0 0 0 4Q0 0-3 0Q0 0 0-4" />
      </defs>
      <rect width="360" height="158" fill="url(#sky)" />
      <g class="sky-detail">
        <g fill="var(--sun)">
          <circle cx="273" cy="48" r="42" opacity=".07" />
          <circle cx="273" cy="48" r="31" opacity=".13" />
          <circle cx="273" cy="48" r="20" />
        </g>
        <g class="stars" fill="#f4f8d5">
          <use href="#star" x="171" y="49" /><use href="#star" x="226" y="22" />
          <use href="#star" x="323" y="36" />
          <circle v-for="(point, i) in [[147,23],[196,65],[154,70],[305,57],[336,18],[206,39],[248,14],[122,10],[182,19],[308,23],[235,64]]"
            :key="i" :cx="point[0]" :cy="point[1]" :r="i % 2 ? 1 : .7" />
        </g>
        <path class="birds" d="M186 58q6-2 9 3q1-6 8-8m8-14q4-1 7 3q2-5 7-6m80 21q5-3 9 1q0-5 5-7"
          fill="none" stroke="var(--far)" stroke-width="1.6" stroke-linecap="round" />
      </g>
      <g class="peaks">
        <path fill="var(--far)" d="M-16 141L124 98 155 104 207 70 225 78 257 52 271 63 281 61 313 84 370 58V170H-16Z" />
        <path fill="var(--snow)" d="M221 81l36-29 14 11 10-2 16 12-17-6-9 5-13-10-4 12-5-6Z" />
        <path fill="var(--middle)" d="M-16 135L60 117 98 121 172 88 217 106 265 90 336 106 374 92V170H-16Z" />
        <path fill="var(--lake)" d="M-16 110Q67 115 114 109T252 109L375 105V170H-16Z" />
        <path stroke="var(--snow)" opacity=".65" d="M190 115h18m-60 6h54m-31 7h19m-67-11h15m62 7h20m-100 9h38m-8 5h18" />
      </g>
      <g class="shore" fill="var(--near)">
        <path d="M-15 90Q22 105 71 115L151 125 90 128 176 149 229 138 191 130 261 113 375 91V174H-15Z" />
        <use v-for="(tree, i) in [[9,74,1.16],[26,94,.78],[41,95,.81],[53,102,.7],[67,108,.43],[246,101,.58],[255,91,.83],[267,99,.45],[322,76,1.2],[336,55,1.7],[352,62,1.5]]"
          :key="i" href="#pine" :transform="`translate(${tree[0]} ${tree[1]}) scale(${tree[2]})`" />
        <path d="M280 112V96l11-10 20 6v17Z" />
        <path fill="var(--cabin)" d="M279 98l12-12 10 12v15h-22Z" />
        <path d="M276 99l15-16h16l12 15h-19l-9-11-12 13Z" />
        <path fill="#ffd98a" d="M286 99h4v5h-4zm6 0h4v5h-4zm12 1h4v4h-4Z" />
      </g>
      <g class="foreground" fill="var(--front)">
        <path d="M-16 117Q32 113 104 145T254 140L375 110V175H-16Z" />
        <use href="#pine" transform="translate(326 103) scale(1.6)" />
        <use href="#pine" transform="translate(350 80) scale(2.45)" />
        <use href="#pine" transform="translate(304 123) scale(.87)" />
        <use href="#pine" transform="translate(37 99) scale(1.6)" />
        <use href="#pine" transform="translate(13 81) scale(2)" />
      </g>
    </svg>
    <h2 id="agenda-date" aria-live="polite" aria-atomic="true">
      <time :key="date" :datetime="date">{{ selected.getMonth() + 1 }}月{{ selected.getDate() }}日
        <span>{{ weekday }}{{ today ? " · 今天" : "" }}</span>
      </time>
    </h2>
  </header>
</template>

<style scoped>
.scene {
  --sky-top: #1c3248;
  --sky-base: #549998;
  --sun: #fff3c6;
  --far: #507d8a;
  --snow: #b9dfd7;
  --middle: #325c6b;
  --lake: #67abae;
  --near: #1b424b;
  --front: #122e35;
  --cabin: #854f3d;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  height: clamp(124px, 10.75vw, 156px);
  background: var(--sky-top);
  color: #fff;
}
:root[data-theme="light"] .scene {
  --sky-top: #d5efec;
  --sky-base: #ffedc5;
  --sun: #ffb865;
  --far: #98bcb7;
  --snow: #f8ffed;
  --middle: #79aaa3;
  --lake: #bcddd4;
  --near: #467e77;
  --front: #255653;
  --cabin: #d77e4a;
  color: #193f40;
}
svg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
h2 { padding: 16px 20px; font-weight: 500; }
time { display: block; font-size: 28px; font-weight: 650; letter-spacing: -.04em; animation: date-in .2s ease-out; }
h2 span { display: block; font-size: 14px; letter-spacing: normal; font-weight: 500; }
@keyframes date-in { from { opacity: .4; transform: translateX(-6px); } }
.birds, :root[data-theme="light"] .stars { display: none; }
:root[data-theme="light"] .birds { display: inline; }
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .sky-detail, .peaks, .shore, .foreground {
    transform-origin: center;
    transition: transform .38s ease-out;
  }
  .sky-detail { transform: translate(calc(var(--x, 0) * -6px), calc(var(--y, 0) * -4px)); }
  .peaks { transform: translateX(calc(var(--x, 0) * 4px)); }
  .shore { transform: translate(calc(var(--x, 0) * 9px), calc(var(--y, 0) * 4px)); }
  .foreground {
    transform: perspective(500px) rotateY(calc(var(--x, 0) * 6deg))
      translate(calc(var(--x, 0) * 18px), calc(var(--y, 0) * 8px));
  }

}
@media (max-width: 760px) {
  .scene { height: clamp(128px, 36vw, 184px); }
  h2 { padding: 15px 20px; }
}
</style>
