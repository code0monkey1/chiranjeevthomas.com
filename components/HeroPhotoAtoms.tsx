"use client";
// SAVED ALTERNATIVE, NOT IN USE: atoms (nucleus of protons and neutrons, orbiting electrons) circling the photo. To bring it
// back, import HeroPhotoAtoms in components/Hero.tsx and wrap the photo figure in it (pass aspect={site.photo.width / site.photo.height}).
// Known issue: React reports a hydration attribute mismatch for it; it was not fixed because it is unused. Styles: .atom-*, .proton-*, .neutron-*, .electron-*.
import { useEffect, useId, useRef, type ReactNode } from "react";

/*
 * A wave of atoms circling the hero photo. Each atom has a nucleus circle at its centre, made of protons (deeper
 * orange) and neutrons (pale orange) that slowly turn, with electrons circling it along tilted orbits. Bigger atoms
 * have more electrons and nucleons. The atoms come in a few sizes and cluster in a band whose distance from the
 * photo rises and falls like a wave; the whole wave flows around the picture. Nothing ever covers the photo, and
 * atoms keep a small gap from each other at every moment of the wave. When the pointer comes near, everything
 * speeds up and the wave rises. With reduced motion the first frame is shown still. All colours are --sand and
 * tints of it (see the .atom-* styles in app/globals.css).
 *
 * Drawn in an SVG whose units follow the photo's own aspect ratio, so the first frame renders on the server
 * exactly as the browser draws it and needs no measuring.
 */

const H = 1000; // photo height in SVG units; its width is H × aspect
const PAD = 0.1; // room for the atoms around the photo, as a share of its size (matches .halo-water in CSS)
const COUNT = 44; // how many atoms to try to fit; the gaps decide how many actually do
const GAP = 10; // clear space between the photo's edge and the nearest atom
const SPREAD = 66; // how deep the cluster of atoms is
const ATOM_GAP = 12; // clear space kept between any two atoms, at every moment
const K = 7; // crests of the main wave around the photo
const K2 = 11; // crests of a smaller wave that travels the other way across it
const MIX = 0.62; // share of the wave height that is the main wave
const SWAY = 0.006; // how far atoms slide along the ring with the wave, in radians
const SWELL = 14; // wave height at rest
const ROTATE = 0.3; // radians a second the atoms travel around the photo: a lap takes about 21 s
const WAVE = 1.6; // radians a second the wave's phase moves along them
const NEAR_SPEED = 3; // the pointer nearby multiplies the speeds by this
const NEAR_SWELL = 1.7; // and the wave height by this
const BOB = 2; // each atom also bobs by this much
const ELECTRON_SPEED = 2.2; // radians a second the electrons circle their nucleus
const NUCLEUS_SPIN = 0.5; // radians a second the nucleus turns

const ORBIT_A = 0.88; // electron orbit half-width, as a share of the atom's radius
const NUCLEON_R = 0.13; // proton and neutron radius
const ELECTRON_R = 0.095;

/** Deterministic noise, so the server and the browser draw the same first frame. */
const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

type Atom = { angle: number; u: number; r: number; bob: number; e: number; seed: number };
type Geo = { cx: number; cy: number; rx: number; ry: number };

/** Nucleons for 1, 2 or 3 electrons: 1 proton + 1 neutron, 2 + 2, and 3 + 4 packed round a centre one. */
function nucleons(e: number): { x: number; y: number; proton: boolean }[] {
  if (e === 1) return [{ x: -0.14, y: 0, proton: true }, { x: 0.14, y: 0, proton: false }];
  if (e === 2) return [{ x: -0.13, y: -0.13, proton: true }, { x: 0.13, y: -0.13, proton: false }, { x: -0.13, y: 0.13, proton: false }, { x: 0.13, y: 0.13, proton: true }];
  return [
    { x: 0, y: 0, proton: false },
    ...Array.from({ length: 6 }, (_, i) => ({ x: Math.cos((i / 6) * Math.PI * 2) * 0.26, y: Math.sin((i / 6) * Math.PI * 2) * 0.26, proton: i % 2 === 0 })),
  ];
}
const nucleusRadius = (e: number) => (e === 1 ? 0.3 : e === 2 ? 0.36 : 0.43);
const orbitB = (e: number) => (e === 1 ? 0.34 : e === 2 ? 0.38 : 0.42);
/** Each electron's orbit is tilted differently, so the paths cross like an atom diagram. */
const orbitAngle = (a: Atom, k: number) => a.seed * 1.1 + (k * Math.PI) / a.e;

function electronAt(a: Atom, k: number, spin: number) {
  const t = spin * (1 + (k % 2 ? 0.18 : -0.1)) + (k * Math.PI * 2) / a.e + a.seed;
  const lx = ORBIT_A * Math.cos(t);
  const ly = orbitB(a.e) * Math.sin(t);
  const ang = orbitAngle(a, k);
  return { x: lx * Math.cos(ang) - ly * Math.sin(ang), y: lx * Math.sin(ang) + ly * Math.cos(ang) };
}

const cache = new Map<number, Atom[]>();

/**
 * Where the atoms sit. Largest first, each tries spots until one keeps ATOM_GAP from every atom already placed.
 * Neighbours at slightly different angles ride slightly different parts of the wave and slide a little, so the
 * test allows for the most the wave can pull two atoms towards each other, plus the bobbing. Atoms that don't fit
 * are left out.
 */
function atomsFor(aspect: number): Atom[] {
  const hit = cache.get(aspect);
  if (hit) return hit;
  const ring = (H * (1 + aspect)) / 4; // the photo's mean radius
  const slope = (SWELL * NEAR_SWELL * (MIX * K + (1 - MIX) * K2)) / ring + 0.02;
  const squeeze = 1 - SWAY * NEAR_SWELL * K; // the most the sliding can bring two neighbours closer along the ring
  const sizes = Array.from({ length: COUNT }, (_, i) => {
    const roll = noise(i + 1);
    const e = roll < 0.3 ? 1 : roll < 0.75 ? 2 : 3;
    return { e, r: (e === 1 ? 36 : e === 2 ? 45 : 54) + noise(i + 7) * 8 };
  }).sort((a, b) => b.r - a.r);

  const placed: Array<Atom & { R: number }> = [];
  let n = 1000;
  for (const { e, r } of sizes) {
    for (let attempt = 0; attempt < 160; attempt++) {
      const angle = noise(n++) * Math.PI * 2;
      const u = SWELL + noise(n++) * SPREAD;
      const R = GAP + r + u; // distance from the photo's edge to the atom's centre, with the wave at rest
      const ok = placed.every((o) => {
        let dth = Math.abs(angle - o.angle);
        if (dth > Math.PI) dth = Math.PI * 2 - dth;
        const ds = dth * (ring + (R + o.R) / 2) * squeeze;
        const dr = Math.max(0, Math.abs(R - o.R) - slope * (ds / squeeze) - 2 * BOB);
        return Math.hypot(ds, dr) >= (r + o.r + ATOM_GAP) * 1.01;
      });
      if (ok) {
        placed.push({ angle, u, r, e, bob: noise(n++) * Math.PI * 2, seed: noise(n++) * Math.PI * 2, R });
        break;
      }
    }
  }
  const atoms = placed.map(({ angle, u, r, e, bob, seed }) => ({ angle, u, r, e, bob, seed }));
  cache.set(aspect, atoms);
  return atoms;
}

function place(atoms: Atom[], g: Geo, turn: number, phase: number, swell: number, t: number) {
  return atoms.map((d) => {
    const base = d.angle + turn;
    const wave = swell * (MIX * Math.sin(K * base - phase) + (1 - MIX) * Math.sin(K2 * base + 0.65 * phase + 1.3));
    const th = base + SWAY * (swell / SWELL) * Math.sin(K * base - phase + 1.1);
    // Keep every atom clear of the photo: its edge never comes closer than GAP.
    const off = GAP + d.r + Math.max(0, d.u + wave) + Math.sin(t * 1.9 + d.bob + base * 3) * BOB;
    const x = g.cx + (g.rx + off) * Math.cos(th);
    const y = g.cy + (g.ry + off) * Math.sin(th);
    return `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${d.r.toFixed(2)})`;
  });
}

export function HeroPhotoAtoms({ aspect, children }: { aspect: number; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const groups = useRef<(SVGGElement | null)[]>([]);
  const nuclei = useRef<(SVGGElement | null)[]>([]);
  const electrons = useRef<(SVGCircleElement | null)[][]>([]);
  const id = useId().replace(/:/g, "");

  const atoms = atomsFor(aspect);
  const w = H * aspect;
  const g: Geo = { cx: w / 2, cy: H / 2, rx: w / 2, ry: H / 2 };
  const pad = { x: w * PAD, y: H * PAD };
  const first = place(atoms, g, 0, 0, SWELL, 0);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let turn = 0, phase = 0, t = 0, pace = 1, swell = SWELL, spin = 0;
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
      spin += ELECTRON_SPEED * pace * dt;
      t += dt;
      place(atoms, g, turn, phase, swell, t).forEach((tr, i) => {
        groups.current[i]?.setAttribute("transform", tr);
        nuclei.current[i]?.setAttribute("transform", `rotate(${(((spin * NUCLEUS_SPIN) / ELECTRON_SPEED + atoms[i].seed) * 180) / Math.PI})`);
        for (let k = 0; k < atoms[i].e; k++) {
          const c = electrons.current[i]?.[k];
          if (!c) continue;
          const p = electronAt(atoms[i], k, spin);
          c.setAttribute("cx", p.x.toFixed(3));
          c.setAttribute("cy", p.y.toFixed(3));
        }
      });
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
    // atoms and g are derived from the fixed aspect ratio, so the effect only needs to run once.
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
          <radialGradient id={`${id}-proton`} cx="0.5" cy="0.5" r="0.5" fx="0.35" fy="0.32">
            <stop offset="0" className="proton-hi" />
            <stop offset="1" className="proton-lo" />
          </radialGradient>
          <radialGradient id={`${id}-neutron`} cx="0.5" cy="0.5" r="0.5" fx="0.35" fy="0.32">
            <stop offset="0" className="neutron-hi" />
            <stop offset="1" className="neutron-lo" />
          </radialGradient>
          <radialGradient id={`${id}-electron`} cx="0.5" cy="0.5" r="0.5" fx="0.35" fy="0.32">
            <stop offset="0" className="electron-hi" />
            <stop offset="1" className="electron-lo" />
          </radialGradient>
        </defs>
        {first.map((tr, i) => {
          const a = atoms[i];
          return (
            <g key={i} ref={(n) => { groups.current[i] = n; }} transform={tr}>
              <circle className="atom-halo" r={nucleusRadius(a.e)} />
              {Array.from({ length: a.e }, (_, k) => (
                <ellipse key={k} className="atom-orbit" rx={ORBIT_A} ry={orbitB(a.e)} transform={`rotate(${(orbitAngle(a, k) * 180) / Math.PI})`} />
              ))}
              <g ref={(n) => { nuclei.current[i] = n; }} transform={`rotate(${(a.seed * 180) / Math.PI})`}>
                {nucleons(a.e).map((nu, j) => (
                  <circle key={j} className={nu.proton ? "atom-proton" : "atom-neutron"} cx={nu.x} cy={nu.y} r={NUCLEON_R} fill={`url(#${id}-${nu.proton ? "proton" : "neutron"})`} />
                ))}
              </g>
              {Array.from({ length: a.e }, (_, k) => {
                const p = electronAt(a, k, 0);
                return (
                  <circle
                    key={k}
                    ref={(n) => { (electrons.current[i] ??= [])[k] = n; }}
                    className="atom-electron"
                    cx={p.x.toFixed(3)}
                    cy={p.y.toFixed(3)}
                    r={ELECTRON_R}
                    fill={`url(#${id}-electron)`}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
      {children}
    </div>
  );
}
