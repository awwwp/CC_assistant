// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { mount } from "@vue/test-utils";
import ClothSurface from "@/components/ClothSurface.vue";

let wrapper;
afterEach(() => {
  wrapper?.unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setup(interactive = true) {
  const media = Object.assign(new EventTarget(), { matches: interactive });
  vi.stubGlobal("matchMedia", vi.fn(() => media));
  vi.stubGlobal("devicePixelRatio", 3);
  const disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback) { this.observe = callback; }
    disconnect = disconnect;
  });
  const frames = new Map();
  let time = 0;
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", fn => { frames.set(++id, fn); return id; });
  vi.stubGlobal("cancelAnimationFrame", key => frames.delete(key));
  function settle() {
    for (let i = 0; i < 90 && frames.size; i++) {
      const [key, fn] = frames.entries().next().value;
      frames.delete(key);
      fn(time += 16.67);
    }
    expect(frames.size).toBe(0);
  }

  const proto = HTMLCanvasElement.prototype;
  vi.spyOn(proto, "clientWidth", "get").mockReturnValue(260);
  vi.spyOn(proto, "clientHeight", "get").mockReturnValue(130);
  const points = [];
  vi.spyOn(proto, "getContext").mockReturnValue({
    clearRect() { points.length = 0; },
    lineTo(x, y) { points.push([x, y]); },
    createLinearGradient() { return { addColorStop() {} }; },
    save() {}, restore() {}, setTransform() {}, clip() {}, stroke() {},
    beginPath() {}, closePath() {}, fill() {},
  });
  wrapper = mount(ClothSurface);
  const el = wrapper.element;
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 260, height: 130 });
  el.setPointerCapture = vi.fn();
  el.hasPointerCapture = () => true;
  el.releasePointerCapture = vi.fn();
  function pointer(type, x, y, kind = "mouse") {
    const event = new MouseEvent(type, { clientX: x, clientY: y });
    el.dispatchEvent(Object.assign(event, { pointerType: kind, pointerId: 5 }));
  }
  return { el, media, frames, points, pointer, settle, disconnect };
}

test("mouse drag bends the hem, keeps the top pinned and settles without idle frames", () => {
  const { el, points, pointer, settle, frames } = setup();
  expect(el.getAttribute("aria-hidden")).toBe("true");
  expect([el.width, el.height]).toEqual([520, 260]);
  expect(frames.size).toBe(0);
  const initial = [...points];
  pointer("pointerdown", 110, 70);
  pointer("pointermove", 154, 96);
  expect(frames.size).toBe(1);
  settle();
  expect(points.slice(0, 65)).toEqual(initial.slice(0, 65));
  expect(points.slice(65, 130)).not.toEqual(initial.slice(65, 130));
  pointer("pointerup", 154, 96);
  settle();
  expect(points).toEqual(initial);
  expect(el.releasePointerCapture).toHaveBeenCalledWith(5);
});

test("touch and reduced motion remain static, including a preference change mid-drag", () => {
  const { el, media, pointer, points, frames } = setup();
  const initial = [...points];
  pointer("pointerdown", 110, 70, "touch");
  pointer("pointermove", 155, 95, "touch");
  expect(el.setPointerCapture).not.toHaveBeenCalled();
  pointer("pointerdown", 110, 70);
  pointer("pointermove", 155, 95);
  expect(frames.size).toBe(1);
  media.matches = false;
  media.dispatchEvent(new Event("change"));
  pointer("pointerdown", 110, 70);
  pointer("pointermove", 155, 95);
  expect(el.setPointerCapture).toHaveBeenCalledTimes(1);
  expect(points).toEqual(initial);
  expect(frames.size).toBe(0);
});

test("leaving during a drag releases capture and stops observing and drawing", () => {
  const { el, media, pointer, frames, disconnect } = setup();
  const remove = vi.spyOn(media, "removeEventListener");
  pointer("pointerdown", 110, 70);
  pointer("pointermove", 150, 90);
  wrapper.unmount();
  wrapper = undefined;
  expect(el.releasePointerCapture).toHaveBeenCalledWith(5);
  expect(frames.size).toBe(0);
  expect(remove).toHaveBeenCalledWith("change", expect.any(Function));
  expect(disconnect).toHaveBeenCalledOnce();
});
