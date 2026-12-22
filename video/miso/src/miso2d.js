// Miso in 2D. The head is the site's own mascot (components/chat/RagdollCat.tsx), same coordinates and colours; the body is drawn to match.
import { clamp, mix, f } from "./util.js";
const INK = "#2E2219", CREAM = "#FBF4EA", POINT = "#7A5F50", SCARF = "#F6B98A", SCARF2 = "#F4A460";
export const DEFS = `
<linearGradient id="mShade" x1="0" y1="0" x2="1" y2="1"><stop offset=".45" stop-color="#A0522D" stop-opacity="0"/><stop offset="1" stop-color="#A0522D" stop-opacity=".20"/></linearGradient>
<linearGradient id="bShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A0522D" stop-opacity=".20"/><stop offset=".22" stop-color="#A0522D" stop-opacity=".04"/><stop offset="1" stop-color="#A0522D" stop-opacity=".22"/></linearGradient>
<radialGradient id="iris" cx=".5" cy=".72" r=".75"><stop offset="0" stop-color="#A9DBFF"/><stop offset=".45" stop-color="#5BA8EE"/><stop offset="1" stop-color="#2F6FC4"/></radialGradient>
<linearGradient id="tailG" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#A58877"/><stop offset="1" stop-color="#7A5F50"/></linearGradient>`;
const star = (x, y, r, c = "#fff") => `<path fill="${c}" d="M${f(x)} ${f(y - r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y + r)}Q${f(x)} ${f(y)} ${f(x - r)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y - r)}Z"/>`;

function eye(cx, s, q) {
  const o = clamp(q.open), lash = s < 0 ? "M16.4 28.6L13.4 26.2M17.7 27L15.5 24.2M19.4 25.9L18.1 22.8" : "M43.6 28.6L46.6 26.2M42.3 27L44.5 24.2M40.6 25.9L41.9 22.8";
  if (o < 0.12) { // closed: a happy upward arc, or a sleepy downward one
    const h = mix(5.6, -4.6, q.sleepy), y = mix(32.6, 31.4, q.sleepy), l = q.sleepy > 0.5 ? (s < 0 ? "M16.6 32.8L14.2 34.6M18.6 33.9L17.2 36.2M21 34.2L20.8 36.7" : "M43.4 32.8L45.8 34.6M41.4 33.9L42.8 36.2M39 34.2L39.2 36.7") : (s < 0 ? "M16.2 32L13.3 30.3M17.3 30.4L15 28.2" : "M43.8 32L46.7 30.3M42.7 30.4L45 28.2");
    return `<path d="M${cx - 5.2} ${y}Q${cx} ${f(y - h)} ${cx + 5.2} ${y}" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><path d="${l}" stroke="${INK}" stroke-width="1.15" stroke-linecap="round"/>`;
  }
  const gx = q.gx, gy = q.gy, w = mix(2.5, 3.4, q.wide), h = mix(4, 4.35, q.wide), big = 1 + 0.10 * q.wide;
  return `<g transform="translate(${cx} 31.5) scale(${f(big)} ${f(big * mix(0.12, 1, o))}) translate(${-cx} -31.5)">
    <ellipse cx="${cx}" cy="31.5" rx="5" ry="5.7" fill="url(#iris)" stroke="#2A5FA8" stroke-width=".45"/>
    <ellipse cx="${f(cx + gx)}" cy="${f(31.9 + gy)}" rx="${f(w)}" ry="${f(h)}" fill="#1B2533"/>
    <path d="M${cx - 3.4} 34.6Q${cx} 37.6 ${cx + 3.4} 34.6Q${cx} 36 ${cx - 3.4} 34.6Z" fill="#D5F0FF" opacity=".75"/>
    ${q.star > 0.05 ? star(cx + 1.5 + gx * 0.4, 29.6 + gy * 0.4, 1.7 + 1.4 * q.star) : `<circle cx="${f(cx + 1.7 + gx * 0.4)}" cy="${f(29.4 + gy * 0.4)}" r="1.6" fill="#fff"/>`}
    <circle cx="${f(cx - 1.6 + gx * 0.4)}" cy="${f(34 + gy * 0.4)}" r=".8" fill="#fff"/>
    <path d="M${f(cx + s * 5.5)} 30Q${f(cx + s * 1.2)} 21.2 ${f(cx - s * 4.3)} 28.3" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/></g>
    <path d="${lash}" transform="translate(0 ${f((1 - o) * 3.4 - 0.5 * q.wide)})" stroke="${INK}" stroke-width="1.15" stroke-linecap="round"/>`;
}
function mouth(q) {
  const t = clamp(q.talk);
  if (t > 0.10) { // speaking: same dark red as the mascot, opening with the voice
    const w = mix(3.0, 5.0, t) * (1 + 0.15 * q.grin), h = mix(1.6, 7.6, t);
    return `<path d="M${f(30 - w)} 41.4Q30 ${f(40.9)} ${f(30 + w)} 41.4Q${f(30 + w * 0.8)} ${f(41.4 + h)} 30 ${f(41.4 + h)}Q${f(30 - w * 0.8)} ${f(41.4 + h)} ${f(30 - w)} 41.4Z" fill="#8A3B3B"/><ellipse cx="30" cy="${f(41.2 + h * 0.80)}" rx="${f(w * 0.52)}" ry="${f(h * 0.20)}" fill="#E79A9A"/>`;
  }
  if (q.grin > 0.6) return `<path d="M23.6 41Q30 47.6 36.4 41" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round"/><path d="M23.2 40.4L22.6 39.6M36.8 40.4L37.4 39.6" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>`;
  return `<path d="M30 40.1Q27.3 43.6 25 41.8M30 40.1Q32.7 43.6 35 41.8" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>`;
}
function head(q, t) {
  const flick = q.flick, e = q.ear, blush = mix(0.35, 0.75, q.blush);
  return `<g transform="translate(0 ${f(-2 * e)}) rotate(${f(-3 * e - flick)} 18 22)"><polygon points="8,27 12,4 27,16" fill="${POINT}" stroke="${POINT}" stroke-width="1.2" stroke-linejoin="round"/><polygon points="12,21 14,10 22,16" fill="#E8B4A6" stroke="#E8B4A6" stroke-width=".8" stroke-linejoin="round"/></g>
  <g transform="translate(0 ${f(-2 * e)}) rotate(${f(3 * e + flick * 0.4)} 42 22)"><polygon points="52,27 48,4 33,16" fill="${POINT}" stroke="${POINT}" stroke-width="1.2" stroke-linejoin="round"/><polygon points="48,21 46,10 38,16" fill="#E8B4A6" stroke="#E8B4A6" stroke-width=".8" stroke-linejoin="round"/></g>
  <polygon points="10,33 2,38 9,40 3,45 11,45 7,50 15,47" fill="${CREAM}" stroke="${CREAM}" stroke-width=".8" stroke-linejoin="round"/><polygon points="50,33 58,38 51,40 57,45 49,45 53,50 45,47" fill="#F6EADF" stroke="#F6EADF" stroke-width=".8" stroke-linejoin="round"/>
  <ellipse cx="30" cy="34" rx="22" ry="18.5" fill="${CREAM}"/><ellipse cx="30" cy="34" rx="22" ry="18.5" fill="url(#mShade)"/>
  <ellipse cx="30" cy="31" rx="15.5" ry="10" fill="#B89A86" opacity=".42"/><path d="M30 21L25.5 34L34.5 34Z" fill="#9C7C67" opacity=".45"/><path d="M30 16Q28.6 20 30 24Q31.4 20 30 16Z" fill="#fff" opacity=".85"/>
  <ellipse cx="30" cy="41" rx="9.5" ry="6.8" fill="#fff"/>
  ${eye(21, -1, q)}${eye(39, 1, q)}
  <circle cx="15.5" cy="39.5" r="3" fill="#F2A7A0" opacity="${f(blush)}"/><circle cx="44.5" cy="39.5" r="3" fill="#F2A7A0" opacity="${f(blush)}"/>
  <path d="M27.8 37.6L32.2 37.6L30 40.1Z" fill="#E79A9A" stroke="#E79A9A" stroke-width=".6" stroke-linejoin="round"/>${mouth(q)}
  <path d="M19 40.5L7 38.5M19 42.5L7 44M41 40.5L53 38.5M41 42.5L53 44" stroke="#A88D7C" stroke-width=".8" stroke-linecap="round" opacity=".75"/>`;
}
const scarf = (sw) => `<path d="M10.6 48.4Q30 58.5 49.4 48.4L48.9 55.4Q30 64.4 11.1 55.4Z" fill="${SCARF}" stroke="${SCARF}" stroke-width="1" stroke-linejoin="round"/><path d="M14 52.5Q30 60.5 46 52.5" fill="none" stroke="${SCARF2}" stroke-width="1.1" opacity=".7"/>
  <g transform="rotate(${f(sw)} 41 56)"><path d="M37.6 56L42 71L48 69.2L43.4 55Z" fill="${SCARF}" stroke="${SCARF}" stroke-width=".8" stroke-linejoin="round"/><path d="M41 66.6L46.6 64.9M40.2 63.8L45.8 62.1" stroke="${SCARF2}" stroke-width="1"/><path d="M42.6 71.2l.7 2.4M44.6 70.6l.7 2.4M46.8 70l.7 2.4" stroke="${SCARF2}" stroke-width="1.1" stroke-linecap="round"/></g><ellipse cx="41" cy="55.8" rx="3.9" ry="3.3" fill="${SCARF2}"/>`;
/** A plume: a centre line with a swelling, feathered edge. */
function tail(t, curl, w) {
  const a = Math.sin(t) * 4 * w, P = [[44, 106], [mix(70, 66, curl), 114], [mix(81, 72, curl) + a * 0.6, mix(99, 102, curl)], [mix(67, 60, curl) + a, mix(82, 98, curl)]];
  const B = (s) => { const u = 1 - s; return [0, 1].map((k) => u * u * u * P[0][k] + 3 * u * u * s * P[1][k] + 3 * u * s * s * P[2][k] + s * s * s * P[3][k]); };
  const L = [], R = [], N = 16;
  for (let i = 0; i <= N; i++) { const s = i / N, p = B(s), q = B(Math.min(1, s + 0.01)), o = B(Math.max(0, s - 0.01)), dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, wd = s < 0.62 ? 4 + 6.4 * Math.sin((s / 0.62) * Math.PI / 2) : 10.4 * Math.sqrt(Math.max(0.02, 1 - ((s - 0.62) / 0.38) ** 2)), j = i % 2 ? 1.07 : 0.97, bk = 0; L.push([p[0] - (dy / l) * wd * j + (dx / l) * -bk, p[1] + (dx / l) * wd * j + (dy / l) * -bk]); R.unshift([p[0] + (dy / l) * wd * j + (dx / l) * -bk, p[1] - (dx / l) * wd * j + (dy / l) * -bk]); }
  const tip = B(1), pts = [...L, ...R], mid = Array.from({ length: 9 }, (_, i) => B(0.15 + i * 0.09));
  let d = `M${f((pts[0][0] + pts.at(-1)[0]) / 2)} ${f((pts[0][1] + pts.at(-1)[1]) / 2)}`; for (let i = 0; i < pts.length; i++) { const n = pts[(i + 1) % pts.length]; d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f((pts[i][0] + n[0]) / 2)} ${f((pts[i][1] + n[1]) / 2)}`; }
  return `<path d="${d}Z" fill="url(#tailG)"/><path d="M${mid.map((p) => p.map(f).join(" ")).join("L")}" fill="none" stroke="#C2A796" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>`;
}
const leg = (x) => `<path d="M${x - 4.4} 74L${x - 4.6} 107Q${x - 5.6} 112.6 ${x} 112.6Q${x + 5.6} 112.6 ${x + 4.6} 107L${x + 4.4} 74Z" fill="${CREAM}"/><path d="M${x - 4.6} 103Q${x} 100.4 ${x + 4.6} 103L${x + 4.9} 108Q${x + 5} 112.8 ${x} 112.8Q${x - 5} 112.8 ${x - 4.9} 108Z" fill="#fff"/><path d="M${x - 1.6} 109.4v2.6M${x + 1.6} 109.4v2.6" stroke="#C9B6AA" stroke-width=".7" stroke-linecap="round"/>`;
/** q: see POSE. Drawn in mascot units with her feet at y=112, centred on x=30. */
export const POSE = { open: 1, sleepy: 0, gx: 0, gy: 0, wide: 0, star: 0, talk: 0, grin: 0, blush: 0, ear: 0, flick: 0, loaf: 0, hop: 0, squash: 0, tilt: 0, lean: 0, arm: 0, ax: 66, ay: 52, tailT: 0, tailW: 1, breath: 0, scarfSw: 0 };
export function miso(pose, t) {
  const q = { ...POSE, ...pose }, L = q.loaf, sy = (1 - 0.40 * L) * (1 + q.breath * 0.012 - q.squash * 0.10), sx = (1 + 0.20 * L) * (1 - q.breath * 0.004 + q.squash * 0.07);
  const hy = mix(0, 42.5, L) + q.squash * 6 - q.breath * 0.7 * (1 + L);
  const armP = q.arm > 0.02 ? (() => { const hx = mix(35.6, q.ax, q.arm), hY = mix(106, q.ay, q.arm), mx = mix(36, 47, q.arm), my = mix(90, 82, q.arm); return `<path d="M37 74Q${f(mx)} ${f(my)} ${f(hx)} ${f(hY)}" fill="none" stroke="${CREAM}" stroke-width="8.6" stroke-linecap="round"/><g transform="translate(${f(hx)} ${f(hY)}) rotate(${f(q.arm * 38)})"><circle r="5.2" fill="#fff"/><ellipse cy="1.2" rx="1.9" ry="1.6" fill="#F2A7A0"/><circle cx="-2.6" cy="-1.6" r=".95" fill="#F2A7A0"/><circle cx="0" cy="-2.6" r=".95" fill="#F2A7A0"/><circle cx="2.6" cy="-1.6" r=".95" fill="#F2A7A0"/></g>`; })() : "";
  return `<ellipse cx="30" cy="112.6" rx="${f(27 * sx - q.hop * 0.5)}" ry="3.6" fill="#7A3E20" opacity=".34"/><g transform="translate(0 ${f(-q.hop)})">
  <g transform="rotate(${f(q.lean)} 30 112)">${tail(q.tailT, L, q.tailW)}
  <g transform="translate(30 112) scale(${f(sx)} ${f(sy)}) translate(-30 -112)">
    <path d="M18 50C9 62 5.5 80 6 96C6 108 14 112.4 30 112.4C46 112.4 54 108 54 96C54.5 80 51 62 42 50Z" fill="${CREAM}"/><path d="M18 50C9 62 5.5 80 6 96C6 108 14 112.4 30 112.4C46 112.4 54 108 54 96C54.5 80 51 62 42 50Z" fill="url(#bShade)"/>
    <path d="M7.4 82C3 92 4 108 14 110C20 108 20 92 14 84Z" fill="#DCC9BA"/><path d="M52.6 82C57 92 56 108 46 110C40 108 40 92 46 84Z" fill="#CDB9AF"/>
    <ellipse cx="11.5" cy="109.4" rx="7.4" ry="3.9" fill="#fff"/><ellipse cx="48.5" cy="109.4" rx="7.4" ry="3.9" fill="#FBF4EA"/>
    ${leg(24.4)}${q.arm > 0.02 ? "" : leg(35.6)}
    <path d="M17 54Q14 62 15.4 68L19 66Q18.4 73 20.6 77L23.6 73.6Q25 81 30 85Q35 81 36.4 73.6L39.4 77Q41.6 73 41 66L44.6 68Q46 62 43 54Z" fill="#fff"/>
  </g>${mix(0, 1, L) > 0.5 ? "" : armP}</g>
  <g transform="rotate(${f(q.lean)} 30 112) translate(0 ${f(hy)}) rotate(${f(q.tilt)} 30 50)">${scarf(q.scarfSw)}${head(q, t)}</g></g>`;
}
