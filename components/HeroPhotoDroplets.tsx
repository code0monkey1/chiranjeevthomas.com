"use client";
// SAVED ALTERNATIVE, NOT IN USE: the droplet halo (a wave of glossy beads around the photo). To bring it back, import
// HeroPhotoDroplets in components/Hero.tsx in place of HeroPhotoAtoms (same aspect prop). Atoms and an orbiting planet
// are the other options (HeroPhotoAtoms.tsx, HeroPhotoPlanet.tsx).
// Its styles (.halo-water, .bead-*) are in app/globals.css.
import { useEffect, useId, useRef, type ReactNode } from "react";

/*
 * A wave of water droplets circling the hero photo. Each droplet is a glossy bead in the accent colour: a
 * translucent body with a lighter glow inside, a darker crescent on one side and a bright highlight near the
 * top. They come in many sizes and cluster in a band whose distance from the photo rises and falls like a wave,
 * and the whole wave flows around the picture. There is no ring and nothing ever covers the photo. Beads keep a
 * small gap from each other at every moment of the wave. When the pointer comes near, the flow speeds up and the
 * wave rises. With reduced motion the first frame is shown still.
 *
 * Drawn in an SVG whose units follow the photo's own aspect ratio, so the first frame renders on the server
 * exactly as the browser draws it and needs no measuring.
 */

const H = 1000; // photo height in SVG units; its width is H × aspect
const PAD = 0.1; // room for the droplets around the photo, as a share of its size (matches .halo-water in CSS)
const COUNT = 260; // how many beads to try to fit; the gaps decide how many actually do
const GAP = 10; // clear space between the photo's edge and the nearest droplet
const SPREAD = 92; // how deep the cluster of droplets is
const BEAD_GAP = 8; // clear space kept between any two beads, at every moment
const K = 7; // crests of the main wave around the photo
const K2 = 11; // crests of a smaller wave that travels the other way across it, so the surface looks like moving water
const MIX = 0.62; // share of the wave height that is the main wave (the rest is the smaller one)
const SWAY = 0.009; // how far beads slide along the ring with the wave, in radians: they bunch up at crests and spread in troughs
const SWELL = 14; // wave height at rest
const ROTATE = 0.3; // radians a second the droplets travel around the photo: a lap takes about 21 s
const WAVE = 1.6; // radians a second the wave's phase moves along them
const NEAR_SPEED = 3; // the pointer nearby multiplies both speeds by this
const NEAR_SWELL = 1.7; // and the wave height by this
const BOB = 3; // each bead also bobs by this much

/** Deterministic noise, so the server and the browser draw the same first frame. */
const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

type Bead = { angle: number; u: number; r: number; bob: number };
type Geo = { cx: number; cy: number; rx: number; ry: number };

const cache = new Map<number, Bead[]>();

/**
 * Where the beads sit, in many sizes (mostly medium, some large, a scattering of tiny ones). Largest first, each
 * bead tries spots until one keeps BEAD_GAP from every bead already placed. Neighbours at slightly different
 * angles ride slightly different parts of the wave, so the test allows for the most the wave can pull two beads
 * towards each other (`slope` per unit of distance along the ring), plus the bobbing. Beads that don't fit are left out.
 */
function beadsFor(aspect: number): Bead[] {
  const hit = cache.get(aspect);
  if (hit) return hit;
  const ring = (H * (1 + aspect)) / 4; // the photo's mean radius
  const slope = (SWELL * NEAR_SWELL * (MIX * K + (1 - MIX) * K2)) / ring + 0.02;
  const squeeze = 1 - SWAY * NEAR_SWELL * K; // the most the sliding can bring two neighbours closer along the ring
  const radii = Array.from({ length: COUNT }, (_, i) => {
    const roll = noise(i + 1);
    return roll < 0.22 ? 20 + noise(i + 7) * 9 : roll < 0.72 ? 11 + noise(i + 13) * 8 : 5 + noise(i + 19) * 4;
  }).sort((a, b) => b - a);

  const placed: Array<Bead & { R: number }> = [];
  let n = 1000;
  for (const r of radii) {
    for (let attempt = 0; attempt < 140; attempt++) {
      const angle = noise(n++) * Math.PI * 2;
      const u = SWELL + noise(n++) * SPREAD;
      const R = GAP + r + u; // distance from the photo's edge to the bead's centre, with the wave at rest
      const ok = placed.every((o) => {
        let dth = Math.abs(angle - o.angle);
        if (dth > Math.PI) dth = Math.PI * 2 - dth;
        const ds = dth * (ring + (R + o.R) / 2) * squeeze;
        const dr = Math.max(0, Math.abs(R - o.R) - slope * (ds / squeeze) - 2 * BOB);
        return Math.hypot(ds, dr) >= (r + o.r + BEAD_GAP) * 1.01;
      });
      if (ok) {
        placed.push({ angle, u, r, bob: noise(n++) * Math.PI * 2, R });
        break;
      }
    }
  }
  const beads = placed.map(({ angle, u, r, bob }) => ({ angle, u, r, bob }));
  cache.set(aspect, beads);
  return beads;
}

function place(beads: Bead[], g: Geo, turn: number, phase: number, swell: number, t: number) {
  return beads.map((d) => {
    const base = d.angle + turn;
    const lift = swell * (MIX * Math.sin(K * base - phase) + (1 - MIX) * Math.sin(K2 * base + 0.65 * phase + 1.3));
    const wave = lift;
    const th = base + SWAY * (swell / SWELL) * Math.sin(K * base - phase + 1.1);
    // Keep every droplet clear of the photo: its inner edge never comes closer than GAP.
    const off = GAP + d.r + Math.max(0, d.u + wave) + Math.sin(t * 1.9 + d.bob + base * 3) * BOB;
    const x = g.cx + (g.rx + off) * Math.cos(th);
    const y = g.cy + (g.ry + off) * Math.sin(th);
    return `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${d.r.toFixed(2)})`;
  });
}

export function HeroPhotoDroplets({ aspect, children }: { aspect: number; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const drops = useRef<(SVGGElement | null)[]>([]);
  const id = useId().replace(/:/g, "");

  const beads = beadsFor(aspect);
  const w = H * aspect;
  const g: Geo = { cx: w / 2, cy: H / 2, rx: w / 2, ry: H / 2 };
  const pad = { x: w * PAD, y: H * PAD };
  const first = place(beads, g, 0, 0, SWELL, 0);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let turn = 0, phase = 0, t = 0, pace = 1, swell = SWELL;
    let near = false, boostUntil = 0, raf = 0, last = 0, running = false;

    const frame = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      const excited = near || now < boostUntil;
      const ease = Math.min(1, dt * 2.5);
      pace += ((excited ? NEAR_SPEED : 1) - pace) * ease;
      swell += ((excited ? SWELL * NEAR_SWELL : SWELL) - swell) * ease;
      turn += ROTATE * pace * dt;
      phase += WAVE * pace * dt;
      t += dt;
      place(beads, g, turn, phase, swell, t).forEach((tr, i) => drops.current[i]?.setAttribute("transform", tr));
      raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!running && !document.hidden) { running = true; last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    let onScreen = false;
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) start(); else stop(); });
    io.observe(el);
    const onVisibility = () => { if (document.hidden) stop(); else if (onScreen) start(); };
    document.addEventListener("visibilitychange", onVisibility);

    // "Near" means within about a third of the photo's size beyond its edge.
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.5 * 1.35);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height * 0.5 * 1.35);
      near = dx * dx + dy * dy < 1;
    };
    const onLeaveWindow = () => { near = false; };
    const onTap = (e: PointerEvent) => { if (e.pointerType === "touch") boostUntil = performance.now() + 1800; };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeaveWindow);
    el.addEventListener("pointerdown", onTap);

    return () => {
      stop();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeaveWindow);
      el.removeEventListener("pointerdown", onTap);
    };
    // beads and g are derived from the fixed aspect ratio, so the effect only needs to run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={root} className="hero-photo-halo">
      <svg
        className="halo-water"
        viewBox={`${-pad.x} ${-pad.y} ${w + 2 * pad.x} ${H + 2 * pad.y}`}
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          {/* The bead: brighter where light refracts through (lower right), darkening toward the edge. */}
          <radialGradient id={`${id}-bead`} cx="0.5" cy="0.5" r="0.5" fx="0.62" fy="0.68">
            <stop offset="0" className="bead-glow" />
            <stop offset="0.45" className="bead-mid" />
            <stop offset="0.8" className="bead-body" />
            <stop offset="1" className="bead-edge" />
          </radialGradient>
        </defs>
        {first.map((tr, i) => (
          <g key={i} ref={(n) => { drops.current[i] = n; }} transform={tr}>
            <circle className="bead-shadow" cx="0.14" cy="0.18" r="1" />
            <circle fill={`url(#${id}-bead)`} r="1" />
            {beads[i].r > 4 && <ellipse className="bead-shine" cx="-0.36" cy="-0.42" rx="0.32" ry="0.17" transform="rotate(-35 -0.36 -0.42)" />}
            {beads[i].r > 8 && <circle className="bead-glint" cx="0.4" cy="0.44" r="0.1" />}
          </g>
        ))}
      </svg>
      {children}
    </div>
  );
}
