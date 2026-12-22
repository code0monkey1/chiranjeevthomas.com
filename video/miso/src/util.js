export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** 0→1 with a soft overshoot, for things that pop. */
export const pop = (a, d, x) => { const t = clamp((x - a) / d); return t === 0 ? 0 : t === 1 ? 1 : 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2); };
/** On between a and b, easing at both ends. */
export const win = (a, b, x, f = 0.3) => ease(a, a + f, x) * (1 - ease(b - f, b, x));
export function keys(k, x) { if (x <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (x < k[i][0]) { const [a, u] = k[i - 1], [b, v] = k[i], e = ease(a, b, x); return Array.isArray(u) ? u.map((q, j) => mix(q, v[j], e)) : mix(u, v, e); } return k.at(-1)[1]; }
export const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const f = (n) => (Math.round(n * 100) / 100).toString();
