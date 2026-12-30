import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

interface ZoomOptions {
  scroller: RefObject<HTMLElement | null>;
  /** What grows and shrinks. It's moved with a transform during a gesture, so nothing is laid out or drawn again until the fingers lift. */
  target: () => HTMLElement | null;
  /** What's under a spot, to hold on to while everything is laid out in its new size. */
  under: (x: number, y: number) => Element | null;
  limits: [least: number, most: number];
  /** Something on the page is being dragged, by one finger or by two. */
  held?: () => string | undefined;
  /** After everything has its new size and place. */
  onLanded?: () => void;
}
interface Gesture {
  /** The spot on the target that was first under the fingers, and how far the target was from the scroller's corner. */
  from: { x: number; y: number };
  base: { x: number; y: number };
  by: number;
  at: { x: number; y: number };
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Smooth zoom with two fingers, or Ctrl and the wheel, which is also how a touchpad reports a pinch. */
export function useZoom(options: ZoomOptions) {
  const [zoom, setZoom] = useState(1);
  const now = useRef(zoom);
  /** True while the new size is being laid out, when scrolling shouldn't be adjusted by anyone else. */
  const landing = useRef(false);
  const o = useRef(options);
  useEffect(() => {
    o.current = options;
  });
  const gesture = useRef<Gesture | null>(null);
  const glide = useRef<Animation | null>(null);

  const start = useCallback((x: number, y: number) => {
    const [view, target] = [o.current.scroller.current!, o.current.target()];
    glide.current?.cancel();
    if (!target) return null;
    const [box, frame] = [target.getBoundingClientRect(), view.getBoundingClientRect()];
    target.style.transformOrigin = '0 0';
    target.style.willChange = 'transform';
    return (gesture.current = { from: { x: x - box.left, y: y - box.top }, base: { x: box.left - frame.left + view.scrollLeft, y: box.top - frame.top + view.scrollTop }, by: 1, at: { x, y } });
  }, []);
  const show = useCallback(() => {
    const [g, view, target] = [gesture.current, o.current.scroller.current, o.current.target()];
    if (!g || !view || !target) return;
    const [least, most] = o.current.limits;
    const wanted = now.current * g.by;
    // Past the limits it gives a little, like something elastic.
    const edge = Math.min(most, Math.max(least, wanted));
    const by = (edge * (wanted / edge) ** 0.35) / now.current;
    const frame = view.getBoundingClientRect();
    const x = g.at.x - (frame.left + g.base.x - view.scrollLeft) - g.from.x * by;
    const y = g.at.y - (frame.top + g.base.y - view.scrollTop) - g.from.y * by;
    target.style.transform = `translate(${x}px, ${y}px) scale(${by})`;
  }, []);
  /** Take on a size for real, with the spot staying put, then ease over whatever difference is left. */
  const land = useCallback((next: number, x: number, y: number) => {
    const [view, target] = [o.current.scroller.current!, o.current.target()];
    gesture.current = null;
    if (!target) return;
    const [least, most] = o.current.limits;
    const kept = Math.min(most, Math.max(least, Math.round(next * 100) / 100));
    const spot = o.current.under(x, y);
    const before = spot?.getBoundingClientRect();
    target.style.transform = target.style.willChange = '';
    landing.current = true;
    now.current = kept;
    flushSync(() => setZoom(kept));
    landing.current = false;
    if (spot && before && before.width) {
      const laid = spot.getBoundingClientRect();
      view.scrollLeft += laid.left + ((x - before.left) / before.width) * laid.width - x;
      view.scrollTop += laid.top + ((y - before.top) / before.height) * laid.height - y;
    }
    o.current.onLanded?.();
    if (!spot || !before || !before.width || calm()) return;
    const [after, box] = [spot.getBoundingClientRect(), target.getBoundingClientRect()];
    const by = before.width / after.width;
    const dx = before.left - box.left + (box.left - after.left) * by;
    const dy = before.top - box.top + (box.top - after.top) * by;
    if (Math.abs(by - 1) < 0.004 && Math.hypot(dx, dy) < 1.5) return;
    target.style.transformOrigin = '0 0';
    glide.current = target.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${by})` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  }, []);
  /** Zoom about a spot on screen, or the middle. */
  const zoomTo = useCallback((next: number, x?: number, y?: number) => {
    const { left, top, width, height } = o.current.scroller.current!.getBoundingClientRect();
    glide.current?.cancel();
    if (next !== now.current) land(next, x ?? left + width / 2, y ?? top + height / 2);
  }, [land]);

  const { scroller } = options;
  useEffect(() => {
    const view = scroller.current!;
    let pinch: { apart: number } | null = null;
    let frame = 0;
    const draw = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(show);
    };
    const finish = () => {
      cancelAnimationFrame(frame);
      const g = gesture.current;
      if (!g) return;
      show();
      land(now.current * g.by, g.at.x, g.at.y);
    };
    const touch = (e: TouchEvent) => {
      // Something on the page is being dragged. Without this the browser takes the finger for scrolling, and lets go of it.
      const held = o.current.held?.();
      if (held && e.type === 'touchmove' && e.cancelable) e.preventDefault();
      if (e.touches.length !== 2 || held === 'two') {
        if (pinch) finish();
        pinch = null;
        if (held === 'two' && e.cancelable) e.preventDefault();
        return;
      }
      if (e.cancelable) e.preventDefault();
      const [a, b] = [e.touches[0]!, e.touches[1]!];
      const at = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
      const apart = Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
      if (!pinch) {
        finish(); // a turn of the wheel that hadn't settled
        if (start(at.x, at.y)) pinch = { apart };
        return;
      }
      Object.assign(gesture.current!, { by: apart / pinch.apart, at });
      draw();
    };
    let settle: ReturnType<typeof setTimeout>;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (pinch) return;
      const g = gesture.current ?? start(e.clientX, e.clientY);
      if (!g) return;
      g.by *= Math.exp(-Math.max(-100, Math.min(100, e.deltaY * (e.deltaMode ? 16 : 1))) * 0.003);
      draw();
      clearTimeout(settle);
      settle = setTimeout(finish, 140);
    };
    const types = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;
    for (const type of types) view.addEventListener(type, touch, { passive: false });
    view.addEventListener('wheel', wheel, { passive: false });
    return () => {
      clearTimeout(settle);
      cancelAnimationFrame(frame);
      for (const type of types) view.removeEventListener(type, touch);
      view.removeEventListener('wheel', wheel);
    };
  }, [scroller, start, show, land]);

  return { zoom, zoomTo, landing };
}
