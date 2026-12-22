import { clamp, mix, ease, pop, win, keys, f } from "./util.js";
import { miso, DEFS as MD } from "./miso2d.js";
import * as W from "./world2d.js";
const TL = await (await fetch("./timeline.json")).json(), MOUTH = await fetch("../out/mouth.json").then((r) => (r.ok ? r.json() : [])).catch(() => []);
const T = TL.duration, S = TL.starts, U = 6.55, X0 = 905;
const $ = (id) => document.getElementById(id); $("defs").innerHTML = MD + W.DEFS;
const CAPS = [[0.95, 2.45, "Beyond the clouds lives <b>Miso</b>"], [2.6, 4.75, "“Is he a fit for a senior AI role?”"], [4.85, 6.45, "Ooh, you asked the <b>right cat!</b>"], [6.6, 8.4, "<b>7+ years</b>, full stack"], [8.5, 10.95, "LLM search, live for <b>14,000+ users</b>"], [11.05, 12.95, "Agents that wait for <b>human approval</b>"], [13.1, 14.85, "He built me, too!"], [15.0, 17.2, "Brilliant engineer. <b>Best master ever.</b>"], [17.3, 18.8, "Come, <b>ask Miso!</b>"]];
const TAP = [6.75, 8.65, 11.2];
/** Camera: [centre x, centre y, zoom]. First and last keys match so the loop has no seam. */
const CAM = [[0, [800, 640, 1.22]], [0.6, [800, 640, 1.22]], [1.5, [900, 520, 1.42]], [2.3, [900, 520, 1.42]], [3.0, [985, 520, 1.12]], [4.7, [985, 520, 1.14]], [5.2, [920, 505, 1.30]], [6.2, [920, 505, 1.32]], [6.8, [1180, 540, 1.10]], [12.9, [1200, 545, 1.13]], [13.4, [1180, 520, 1.12]], [14.7, [1180, 520, 1.14]], [15.3, [690, 535, 1.28]], [17.0, [690, 535, 1.33]], [17.6, [820, 560, 1.22]], [18.1, [800, 610, 1.22]], [T, [800, 640, 1.22]]];
const blinkAt = [2.05, 3.7, 5.05, 8.2, 10.6, 12.8, 14.5];
function pose(t) {
  const loaf = 1 - ease(0.95, 1.4, t) + ease(17.95, 18.5, t), asleep = 1 - ease(0.45, 0.8, t) + ease(18.15, 18.4, t);
  let open = 1 - asleep; for (const b of blinkAt) open *= 1 - win(b, b + 0.2, t, 0.09);
  const love = win(15.35, 17.25, t, 0.16); open = Math.min(open, 1 - love);
  const i = clamp(Math.round(t * TL.fps), 0, MOUTH.length - 1), talk = MOUTH.length ? MOUTH[i] : 0;
  const hops = [4.95, 6.7, 8.6, 11.15, 13.15, 17.35], jump = (a) => { const u = (t - a) / 0.42; return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; }, sq = (a) => win(a - 0.14, a + 0.02, t, 0.07) + 0.8 * win(a + 0.40, a + 0.64, t, 0.1);
  const hop = hops.reduce((s, a) => s + jump(a) * 9, 0) + jump(5.4) * 6, squash = hops.reduce((s, a) => s + sq(a), 0) + sq(1.3) * 0.7;
  const look = keys([[0, [0, 0]], [1.2, [0, 0]], [2.35, [0, 0]], [2.7, [1.6, -1.6]], [4.7, [1.5, -1.0]], [4.95, [0, 0]], [6.45, [0, 0]], [6.7, [1.8, 0.2]], [12.6, [1.9, -0.3]], [13.0, [0, 0]], [13.6, [1.7, -0.6]], [14.3, [0, 0]], [14.85, [-1.8, 0]], [17.3, [0, 0]]], t);
  const arm = TAP.reduce((s, a) => s + win(a - 0.32, a + 0.75, t, 0.26), 0) + win(13.15, 14.8, t, 0.3) + 0.9 * win(17.3, 18.0, t, 0.18), k = TAP.findIndex((a) => t < a + 0.75), wave = win(17.3, 18.0, t, 0.18);
  const w = (t / T) * Math.PI * 2;
  return { x: X0 + keys([[0, 0], [6.4, 0], [6.7, 130], [8.3, 130], [8.6, 175], [10.8, 175], [11.1, 215], [12.8, 215], [13.2, 20], [14.75, 20], [15.25, -62], [17.15, -62], [17.45, 0]], t), q: {
    loaf: clamp(loaf), open, sleepy: clamp(asleep), breath: Math.sin(w * 9), talk, gx: look[0], gy: look[1],
    wide: clamp(win(2.4, 4.8, t) + win(4.9, 6.5, t) * 0.9 + 0.35 * win(6.5, 13, t) + win(14.7, 15.5, t) + 0.6 * win(17.2, 18.2, t)), star: win(4.9, 6.5, t, 0.2) + 0.9 * win(13.1, 14.8, t, 0.2) + win(17.25, 18.15, t, 0.2),
    grin: clamp(ease(1.2, 1.5, t) - win(2.4, 4.7, t) - ease(18.0, 18.3, t)), blush: clamp(love + 0.6 * win(4.9, 6.5, t) + 0.5 * win(13, 14.9, t)), ear: win(2.35, 4.6, t) + 0.6 * win(4.9, 6.4, t), flick: 9 * win(0.25, 0.5, t, 0.1) + 6 * win(9.9, 10.15, t, 0.1),
    hop, squash, tilt: keys([[0, 0], [2.5, 0], [2.9, 9], [4.6, 9], [4.9, 0], [6.7, 4], [12.8, 5], [13.2, -5], [14.7, -4], [15.3, -14], [17.1, -14], [17.5, 5], [18.1, 0]], t) + love * 4 * Math.sin((t - 15.3) * 9) + 2.2 * Math.sin(t * 9) * clamp(talk * 1.6) * (1 - love), lean: -7 * love,
    arm: clamp(arm), ax: wave ? 62 + 5 * Math.sin(t * 24) : t > 13 && t < 15 ? 70 : 74, ay: wave ? 44 : t > 13 && t < 15 ? 58 : [70, 62, 70][Math.max(0, k)], tailT: w * (t < 1.2 || t > 18 ? 10 : 10), tailW: 0.35 + 0.65 * (1 - clamp(loaf)), scarfSw: 4 * Math.sin(w * 8) - hop * 1.6 } };
}
/** The visitor's question, arriving as a small moon of light. */
function orb(t) { const k = win(2.3, 4.95, t, 0.35); if (k < 0.01) return ""; const e = ease(2.3, 3.0, t), x = mix(1650, 1265, e) + 8 * Math.sin(t * 3), y = mix(150, 330, e) + 14 * Math.sin(t * 4), s = k * (1 + 0.04 * Math.sin(t * 7)); let tr = ""; for (let i = 1; i < 9; i++) { const q = ease(2.3, 3.0, t - i * 0.045); tr += W.spark(mix(1650, 1265, q) + i * 9, mix(150, 330, q) - i * 12, (15 - i) * (1 - e * 0.6), "#E8955A", 0.8 - i * 0.08); } return tr + `<g transform="translate(${f(x)} ${f(y)}) scale(${f(s)})"><circle r="190" fill="url(#fly)" opacity=".55"/><circle r="82" fill="#FFFCF5"/><circle r="82" fill="none" stroke="#F4A460" stroke-width="7"/><path d="M-22 -18Q-22 -46 4 -46Q30 -44 28 -18Q26 -2 4 6V20" fill="none" stroke="#C9702C" stroke-width="13" stroke-linecap="round"/><circle cx="4" cy="42" r="8.5" fill="#C9702C"/></g>`; }
/** Magic mirror with the last sentence of Miso's real answer on the live site, word for word. */
function mirror(t) { const k = win(13.05, 14.95, t, 0.28); if (k < 0.01) return ""; const s = pop(13.05, 0.5, t) * (t > 14.6 ? k : 1), y = 455 + 8 * Math.sin(t * 3.3);
  return `<g transform="translate(1530 ${f(y)}) scale(${f(s)})"><ellipse rx="520" ry="380" fill="url(#cg0)" opacity=".7"/><rect x="-352" y="-218" width="704" height="436" rx="54" fill="#8C4A1C"/><rect x="-348" y="-214" width="696" height="428" rx="50" fill="url(#gold)"/><rect x="-326" y="-192" width="652" height="384" rx="34" fill="#FFFDF9"/>
  <g transform="translate(-292 -166) scale(1.02)"><circle cx="30" cy="34" r="34" fill="#FFF1E8"/><svg x="4" y="4" width="52" height="59" viewBox="0 0 60 68">${headIcon}</svg></g><text x="-212" y="-120" font-size="36" font-weight="700" fill="#0c0a09">Miso</text><circle cx="222" cy="-132" r="9" fill="#15803d"/><text x="240" y="-121" font-size="28" fill="#15803d" font-weight="600">Live</text>
  <g font-size="43" fill="#292524" font-weight="500"><text x="-288" y="-38">This blend makes him a</text><text x="-288" y="20"><tspan font-weight="800" fill="#A0522D">solid fit</tspan> for a senior</text><text x="-288" y="78">full-stack AI role.</text></g>
  <g font-size="25" font-weight="600" fill="#A0522D"><rect x="-290" y="116" width="126" height="46" rx="23" fill="#FFF1E8"/><text x="-268" y="148">↗ Profile</text><rect x="-150" y="116" width="178" height="46" rx="23" fill="#FFF1E8"/><text x="-128" y="148">↗ All projects</text></g></g>` + [0, 1, 2, 3, 4, 5].map((i) => W.spark([1150, 1912, 1210, 1868, 1530, 1700][i], y + [-170, -190, 215, 205, -262, 258][i], 17 * (0.55 + 0.45 * Math.sin(t * 6 + i * 1.7)) * k)).join(""); }
let headIcon = "";
export function render(t) {
  t = ((t % T) + T) % T; const { x, q } = pose(t), [cx, cy, z] = keys(CAM, t), cam = (p) => { const zz = 1 + (z - 1) * p; return `translate(960 540) scale(${f(zz * 1000) / 1000}) translate(${f(-mix(960, cx, p))} ${f(-mix(540, cy, p))})`; };
  if (!headIcon) { const m = miso({ open: 1, grin: 1 }, 0); headIcon = m.slice(m.lastIndexOf('<g transform="translate(0 0) rotate(0 18 22)">')).replace(/<\/g><\/g>\s*$/, ""); }
  const love = win(15.3, 17.4, t, 0.3), on = TAP.map((a) => ease(a, a + 0.25, t) * (1 - ease(17.6, 18.6, t)));
  $("L-sky").innerHTML = W.sky(t, T); $("L-moon").innerHTML = W.moon(); $("L-far").innerHTML = W.far(t, T); $("L-clouds").innerHTML = W.clouds(t, T);
  $("L-ground").innerHTML = W.ground(t, T, love) + W.portrait(t, T, love) + W.crystals(t, T, on, TAP);
  let fx = "", hearts = ""; if (love > 0) for (let i = 0; i < 11; i++) { const a = ((t - 15.4) * 0.62 + i / 11) % 1, st = 15.4 + (i % 6) * 0.12; if (t > st) hearts += W.heart(590 + ((i * 97) % 440) + 24 * Math.sin(a * 6 + i), 500 - a * 330 + (i % 3) * 30, 1.6 + (i % 4) * 0.75, love * Math.sin(Math.PI * a), 14 * Math.sin(a * 5 + i), ["#E9705C", "#FFFCF9", "#F2A7A0"][i % 3]); }
  const zz = clamp(1 - ease(0.35, 0.7, t) + ease(18.4, 18.8, t)); if (zz > 0) for (let i = 0; i < 3; i++) { const a = (((t + (t > 10 ? -T : 0)) * 0.5 + i / 3) % 1 + 1) % 1; fx += `<text x="${f(1040 + a * 90)}" y="${f(520 - a * 170)}" font-size="${f(34 + a * 44)}" font-weight="800" fill="#A0522D" stroke="#FFFCF5" stroke-width="7" paint-order="stroke" opacity="${f(zz * Math.sin(Math.PI * a))}" transform="rotate(${f(-10 + a * 18)} ${f(1040 + a * 90)} ${f(520 - a * 170)})">z</text>`; }
  $("L-cat").innerHTML = (t > 13 && t < 15 ? mirror(t) : "") + hearts + `<g transform="translate(${f(x)} ${W.GROUND + 26}) scale(${U}) translate(-30 -112)">${miso(q, t)}</g>` + orb(t) + fx; $("L-fly").innerHTML = W.fireflies(t, T);
  $("L-sky").setAttribute("transform", cam(0.12)); $("L-moon").setAttribute("transform", cam(0.3)); $("L-far").setAttribute("transform", cam(0.45)); $("L-clouds").setAttribute("transform", cam(0.65)); for (const i of ["L-ground", "L-cat"]) $(i).setAttribute("transform", cam(1)); $("L-fly").setAttribute("transform", cam(1.25));
  const c = CAPS.find(([a, b]) => t >= a && t < b), el = $("cap"); if (c) { const k = win(c[0], c[1], t, 0.18); el.innerHTML = c[2]; el.style.opacity = k; el.style.transform = `translateX(-50%) translateY(${f((1 - ease(c[0], c[0] + 0.25, t)) * 26)}px)`; } else el.style.opacity = 0;
}
window.render = render; await document.fonts.load("700 60px Geist"); await document.fonts.ready; render(0); await Promise.all([...document.querySelectorAll("image")].map((i) => { const m = new Image(); m.src = i.getAttribute("href"); return m.decode(); })); window.ready = true;
if (new URLSearchParams(location.search).has("play")) { const s = performance.now(); (function go() { render((performance.now() - s) / 1000); requestAnimationFrame(go); })(); }
