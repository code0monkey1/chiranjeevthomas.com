"use client";
// KEPT BUT UNUSED: an orbiting-planet alternative to the droplet halo. To use it, import HeroPhotoPlanet in
// components/Hero.tsx in place of HeroPhotoAtoms (and drop the aspect prop). Its styles (.planet-*) are in app/globals.css.
import { useEffect, useRef, type ReactNode } from "react";

/*
 * A Saturn-like planet with rings orbiting the hero photo, all in the site's orange (--sand) and tints of it.
 *
 * The orbit is a circle in 3D, tilted towards the viewer and rolled a little, then projected onto the page. As the
 * planet swings towards the viewer it grows, and as it swings away it shrinks. Two canvases sandwich the photo:
 * while the planet is on the far side of the photo it is drawn on the canvas behind it, so the photo hides it, and
 * once it comes round to the near side it is drawn on the canvas in front. Drawn with the browser's own 2D canvas,
 * so there is no 3D library to download. With reduced motion a single still frame is drawn.
 */

const TILT = Math.asin(0.36); // how far the orbit plane leans towards the viewer
const ROLL = (-17 * Math.PI) / 180; // and how far it is turned on the page
const SPEED = 0.42; // radians a second: one lap takes about 15 s
const DEPTH = 0.4; // how much bigger/smaller the planet gets at the nearest/farthest point of the orbit
const RING_TILT = 0.3; // the rings' own ellipse: height as a share of width
const RING_ROLL = (-21 * Math.PI) / 180; // and their angle on the page
const STILL = 0.5; // where on the orbit the still frame (reduced motion) shows the planet

type Rgb = [number, number, number];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: Rgb, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const parseHex = (hex: string): Rgb => {
  const h = hex.trim().replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [244, 164, 96];
};

type Layout = { w: number; h: number; R: number; Ry: number; r: number; dpr: number };

export function HeroPhotoPlanet({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = root.current;
    const cBack = back.current;
    const cFront = front.current;
    if (!el || !cBack || !cFront) return;
    const bctx = cBack.getContext("2d");
    const fctx = cFront.getContext("2d");
    if (!bctx || !fctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sand = parseHex(getComputedStyle(el).getPropertyValue("--sand") || "#f4a460");
    const white: Rgb = [255, 255, 255];
    const black: Rgb = [0, 0, 0];
    const light = mix(sand, white, 0.6);
    const pale = mix(sand, white, 0.3);
    const dark = mix(sand, black, 0.45);
    const deep = mix(sand, black, 0.68);

    let L: Layout | null = null;

    /** Sizes the orbit from the photo, and keeps the planet's whole reach inside the window so the page never scrolls sideways. */
    const layout = () => {
      const rect = el.getBoundingClientRect();
      const W = rect.width;
      if (!W) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = W * 0.07; // the planet's radius at its middle size
      const ringReach = r * 2.3 * (1 + DEPTH);
      const side = Math.min(rect.left + W / 2, document.documentElement.clientWidth - (rect.left + W / 2));
      const R = Math.max(W * 0.3, Math.min(W * 0.8, side - r * 2.3 * 1.05 - 2)); // the orbit's reach to each side
      const Ry = R * Math.sin(TILT);
      const hx = Math.min(side, Math.abs(R * Math.cos(ROLL)) + Math.abs(Ry * Math.sin(ROLL)) + ringReach + 2);
      const hy = Math.abs(R * Math.sin(ROLL)) + Math.abs(Ry * Math.cos(ROLL)) + ringReach + 2;
      for (const c of [cBack, cFront]) {
        c.width = Math.round(hx * 2 * dpr);
        c.height = Math.round(hy * 2 * dpr);
        c.style.width = `${hx * 2}px`;
        c.style.height = `${hy * 2}px`;
      }
      L = { w: hx * 2, h: hy * 2, R, Ry, r, dpr };
    };

    /** One half of the rings: the far half (upper) is drawn before the planet, the near half (lower) after it. */
    const ringHalf = (ctx: CanvasRenderingContext2D, rr: number, nearHalf: boolean) => {
      const bands: Array<[number, number, number, Rgb]> = [
        [1.45, 0.17, 0.62, mix(sand, white, 0.15)],
        [1.7, 0.27, 0.82, sand],
        [2.03, 0.1, 0.5, mix(sand, white, 0.35)],
        [2.2, 0.16, 0.7, mix(sand, black, 0.12)],
      ];
      ctx.save();
      ctx.rotate(RING_ROLL);
      ctx.scale(1, RING_TILT);
      for (const [radius, width, alpha, color] of bands) {
        ctx.beginPath();
        ctx.arc(0, 0, rr * (radius + width / 2), nearHalf ? 0 : Math.PI, nearHalf ? Math.PI : Math.PI * 2);
        ctx.lineWidth = rr * width;
        ctx.strokeStyle = css(color, alpha);
        ctx.stroke();
      }
      ctx.restore();
    };

    const planet = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, fade: number) => {
      if (!L) return;
      const rr = L.r * s;
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = fade;
      ringHalf(ctx, rr, false);

      // The body: lit from the upper left, with soft bands that run parallel to the rings.
      ctx.save();
      ctx.shadowColor = css(sand, 0.5);
      ctx.shadowBlur = rr * 0.7;
      const body = ctx.createRadialGradient(-rr * 0.38, -rr * 0.42, rr * 0.08, 0, 0, rr * 1.04);
      body.addColorStop(0, css(light));
      body.addColorStop(0.32, css(pale));
      body.addColorStop(0.62, css(sand));
      body.addColorStop(0.88, css(dark));
      body.addColorStop(1, css(deep));
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.fillStyle = body;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.clip();
      ctx.rotate(RING_ROLL);
      for (const [o, h, c, a] of [[-0.62, 0.16, deep, 0.16], [-0.28, 0.12, light, 0.2], [0.05, 0.22, dark, 0.2], [0.42, 0.12, light, 0.16], [0.68, 0.18, deep, 0.2]] as Array<[number, number, Rgb, number]>) {
        ctx.fillStyle = css(c, a);
        ctx.fillRect(-rr, o * rr, rr * 2, h * rr);
      }
      // Night side, so it reads as a sphere rather than a disc.
      ctx.rotate(-RING_ROLL);
      const night = ctx.createRadialGradient(-rr * 0.5, -rr * 0.55, rr * 0.5, -rr * 0.5, -rr * 0.55, rr * 1.7);
      night.addColorStop(0, css(black, 0));
      night.addColorStop(1, css(deep, 0.5));
      ctx.fillStyle = night;
      ctx.fillRect(-rr, -rr, rr * 2, rr * 2);
      ctx.restore();

      ringHalf(ctx, rr, true);
      ctx.restore();
    };

    /** Draws the planet at orbit angle `phi` on whichever side of the photo it is. */
    const draw = (phi: number) => {
      if (!L) return;
      const { w, h, R, Ry, dpr } = L;
      const zn = Math.sin(phi); // -1 far side of the photo … +1 nearest the viewer
      const x0 = R * Math.cos(phi);
      const y0 = Ry * zn;
      const x = x0 * Math.cos(ROLL) - y0 * Math.sin(ROLL);
      const y = x0 * Math.sin(ROLL) + y0 * Math.cos(ROLL);
      const s = 1 + DEPTH * zn;
      const fade = 0.8 + 0.2 * ((zn + 1) / 2); // a touch dimmer when far away
      for (const ctx of [bctx, fctx]) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w * dpr, h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, (w * dpr) / 2, (h * dpr) / 2);
      }
      planet(zn < 0 ? bctx : fctx, x, y, s, fade);
    };

    let phi = STILL;
    let raf = 0, last = 0, running = false;
    const frame = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      phi += SPEED * dt;
      draw(phi);
      raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!still && !running && !document.hidden) { running = true; last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    layout();
    draw(phi);

    let onScreen = false;
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) start(); else stop(); });
    io.observe(el);
    const onVisibility = () => { if (document.hidden) stop(); else if (onScreen) start(); };
    document.addEventListener("visibilitychange", onVisibility);
    const relayout = () => { layout(); draw(phi); };
    const ro = new ResizeObserver(relayout);
    ro.observe(el);
    window.addEventListener("resize", relayout);

    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", relayout);
    };
  }, []);

  return (
    <div ref={root} className="hero-photo-halo">
      <canvas ref={back} className="planet-layer planet-back" aria-hidden="true" />
      {children}
      <canvas ref={front} className="planet-layer planet-front" aria-hidden="true" />
    </div>
  );
}
