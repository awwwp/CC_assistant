<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useTheme } from "@/composables/useTheme";

const canvas = ref<HTMLCanvasElement>();
const { theme } = useTheme();
const width = 260;
const height = 130;
const columns = 64;
const rows = 20;
const { sin, cos, PI } = Math;
let context: CanvasRenderingContext2D | null = null;
let observer: ResizeObserver | undefined;
let media: MediaQueryList | undefined;
let frame = 0;
let lastTime = 0;
let grab: { id: number; x: number; y: number } | undefined;
let pullX = 0;
let pullY = 0;

// Model in cloth coordinates. Both the woven picture and the hem follow the
// same threads, including when a fold moves across the sun.
const mesh = Array.from({ length: columns + 1 }, (_, i) => {
  const u = i / columns;
  const top = 29 + 16 * sin(7 * u) - 4 * sin(13 * u);
  const hem = 87 + 16 * sin(7 * u + .9) - 6 * sin(12 * u);
  return Array.from({ length: rows + 1 }, (_, j) => {
    const v = j / rows;
    const x = 20 + 201 * u + v * (13 + 6 * sin(7 * u + v));
    const y = top + (hem - top) * v;
    return { x, y, dx: 0, dy: 0, vx: 0, vy: 0, weight: 0 };
  });
});

function draw() {
  if (!context) return;
  const ctx = context;
  const light = theme.value === "light";
  ctx.clearRect(0, 0, width, height);

  // Sample between adjacent weft threads to draw continuous curves.
  function sample(i: number, v: number) {
    const index = v * rows;
    const j = Math.min(rows - 1, Math.floor(index));
    const t = index - j;
    const a = mesh[i][j];
    const b = mesh[i][j + 1];
    return {
      x: (a.x + a.dx) * (1 - t) + (b.x + b.dx) * t,
      y: (a.y + a.dy) * (1 - t) + (b.y + b.dy) * t,
    };
  }
  function thread(v: number | ((u: number) => number)) {
    ctx.beginPath();
    for (let i = 0; i <= columns; i++) {
      const p = sample(i, typeof v === "number" ? v : v(i / columns));
      ctx.lineTo(p.x, p.y);
    }
  }
  function fillToHem(color: string | CanvasGradient) {
    for (let i = columns; i >= 0; i--) {
      const p = mesh[i][rows];
      ctx.lineTo(p.x + p.dx, p.y + p.dy);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  const sky = ctx.createLinearGradient(0, 5, 0, 100);
  sky.addColorStop(0, light ? "#4da393" : "#236c68");
  sky.addColorStop(1, light ? "#d6e8cd" : "#89cdb2");
  thread(0);
  fillToHem(sky);
  ctx.save();
  ctx.clip();
  const gold = light ? "#ffd58b" : "#ffdf9e";
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const angle = 2 * PI * i / 48;
    const u = 43 + 3.4 * cos(angle) - .65 * sin(angle);
    const v = .328 + .17 * sin(angle) - .04 * cos(angle);
    const left = Math.floor(u);
    const t = u - left;
    const a = sample(left, v);
    const b = sample(left + 1, v);
    ctx.lineTo(a.x * (1 - t) + b.x * t, a.y * (1 - t) + b.y * t);
  }
  ctx.fillStyle = gold;
  ctx.fill();

  const hills = light ? ["#5eaa98", "#32877c", "#145955"] : ["#398f84", "#216864", "#103e44"];
  hills.forEach((color, layer) => {
    thread(u => .48 + layer * .14 + .09 * sin(9 * u + 2 * layer) + .05 * cos(15 * u - layer));
    fillToHem(color);
    ctx.strokeStyle = "rgba(246,246,209,.46)";
    ctx.lineWidth = .65;
    ctx.stroke();
  });

  // Glancing light across the folds. Drawing each warp as one stroke avoids
  // the seams of individually filled mesh cells.
  for (let i = 0; i <= columns; i++) {
    ctx.beginPath();
    for (const p of mesh[i]) ctx.lineTo(p.x + p.dx, p.y + p.dy);
    const shade = .2 * cos(13 * i / columns) + .12 * sin(24 * i / columns);
    ctx.strokeStyle = shade > 0 ? `rgba(242,255,234,${shade})` : `rgba(3,41,49,${-shade})`;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,241,.13)";
    ctx.lineWidth = .55;
    ctx.stroke();
  }
  ctx.lineWidth = .6;
  ctx.strokeStyle = "rgba(236,255,245,.1)";
  for (let j = 1; j < rows; j++) {
    thread(j / rows);
    ctx.stroke();
  }
  ctx.strokeStyle = gold;
  for (const v of [.035, .935, .966]) {
    thread(v);
    ctx.stroke();
  }
  ctx.restore();
}

function animate(time: number) {
  frame = 0;
  const dt = lastTime ? Math.min((time - lastTime) / 16.67, 1.5) : 1;
  lastTime = time;
  const damping = .78 ** dt;
  let moving = false;
  for (const thread of mesh) {
    // The top edge is pinned. Nearby fabric responds first, giving a ripple.
    for (let j = 1; j <= rows; j++) {
      const p = thread[j];
      const x = p.weight * pullX;
      const y = p.weight * pullY;
      const tension = (.09 + .12 * p.weight) * dt;
      p.vx = (p.vx + (x - p.dx) * tension) * damping;
      p.vy = (p.vy + (y - p.dy) * tension) * damping;
      p.dx += p.vx * dt;
      p.dy += p.vy * dt;
      if (Math.abs(x - p.dx) + Math.abs(y - p.dy) + Math.abs(p.vx) + Math.abs(p.vy) > .04) {
        moving = true;
      } else {
        p.dx = x;
        p.dy = y;
        p.vx = p.vy = 0;
      }
    }
  }
  draw();
  if (moving) frame = requestAnimationFrame(animate);
  else lastTime = 0;
}

function start(event: PointerEvent) {
  if (!media?.matches || grab || event.pointerType !== "mouse" || event.button !== 0) return;
  const el = canvas.value!;
  const rect = el.getBoundingClientRect();
  const x = (event.clientX - rect.left) * width / rect.width;
  const y = (event.clientY - rect.top) * height / rect.height;
  for (const thread of mesh) {
    thread.forEach((p, j) => {
      const distance = ((p.x + p.dx - x) / 52) ** 2 + ((p.y + p.dy - y) / 39) ** 2;
      p.weight = Math.min(1, j / 9) * Math.exp(-distance);
    });
  }
  grab = { id: event.pointerId, x: event.clientX, y: event.clientY };
  el.setPointerCapture(grab.id);
}

function drag(event: PointerEvent) {
  if (!grab || grab.id !== event.pointerId) return;
  pullX = 21 * Math.tanh((event.clientX - grab.x) / 21);
  pullY = 16 * Math.tanh((event.clientY - grab.y) / 16);
  if (!frame) frame = requestAnimationFrame(animate);
}

function release(event?: PointerEvent) {
  if (!grab || (event && grab.id !== event.pointerId)) return;
  const id = grab.id;
  grab = undefined;
  pullX = pullY = 0;
  const el = canvas.value;
  if (el?.hasPointerCapture(id)) el.releasePointerCapture(id);
  if (media?.matches && !frame) frame = requestAnimationFrame(animate);
}

function reset() {
  if (!grab && !frame) return;
  release();
  cancelAnimationFrame(frame);
  frame = lastTime = 0;
  for (const thread of mesh) {
    for (const p of thread) p.dx = p.dy = p.vx = p.vy = 0;
  }
  draw();
}

function resize() {
  const el = canvas.value!;
  if (!el.clientWidth || !el.clientHeight) return;
  context = el.getContext("2d");
  if (!context) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  el.width = Math.round(el.clientWidth * scale);
  el.height = Math.round(el.clientHeight * scale);
  context.setTransform(el.width / width, 0, 0, el.height / height, 0, 0);
  draw();
}

watch(theme, draw);
onMounted(() => {
  resize();
  if (window.ResizeObserver) {
    observer = new ResizeObserver(resize);
    observer.observe(canvas.value!);
  }
  window.addEventListener("resize", resize);
  media = window.matchMedia?.("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  media?.addEventListener("change", reset);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener("resize", resize);
  media?.removeEventListener("change", reset);
  release();
  cancelAnimationFrame(frame);
});
</script>

<template>
  <canvas ref="canvas" class="cloth-surface" aria-hidden="true"
    @pointerdown="start" @pointermove="drag" @pointerup="release"
    @pointercancel="release" @lostpointercapture="release" />
</template>

<style scoped>
.cloth-surface {
  display: block;
  width: 260px;
  height: 130px;
  max-width: 100%;
  min-width: 0;
  pointer-events: none;
  user-select: none;
}
@media (max-width: 760px) {
  .cloth-surface { width: 150px; height: 90px; }
}
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .cloth-surface { pointer-events: auto; cursor: grab; }
  .cloth-surface:active { cursor: grabbing; }
}
</style>
