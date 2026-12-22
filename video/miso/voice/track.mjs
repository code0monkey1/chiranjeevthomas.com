// Lays the voice clips on the timeline and writes the mouth shapes. usage: node voice/track.mjs af_heart
import { execFileSync as x } from "node:child_process"; import fs from "node:fs";
const v = process.argv[2] ?? "af_heart", { duration: D, fps, starts } = JSON.parse(fs.readFileSync("src/timeline.json"));
const inp = starts.flatMap((_, i) => ["-i", `out/voice/${v}-${i}-cute.wav`]), del = starts.map((s, i) => `[${i}]adelay=${Math.round(s * 1000)}:all=1[a${i}]`).join(";");
x("ffmpeg", ["-v", "error", "-y", ...inp, "-filter_complex", `${del};${starts.map((_, i) => `[a${i}]`).join("")}amix=inputs=${starts.length}:normalize=0,highpass=f=140,equalizer=f=3200:t=q:w=1:g=2,aecho=0.9:0.5:38|61:0.10|0.06,apad,atrim=0:${D},loudnorm=I=-16:TP=-1.5`, "-ar", "48000", "-ac", "1", "out/voice.wav"]);
const pcm = x("ffmpeg", ["-v", "error", "-i", "out/voice.wav", "-ar", "24000", "-f", "s16le", "-"], { maxBuffer: 1e8 }), a = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length >> 1), n = 24000 / fps, e = [];
for (let i = 0; i < D * fps; i++) { let s = 0; const w = a.subarray(i * n, (i + 1) * n); for (const q of w) s += q * q; e.push(Math.sqrt(s / (w.length || 1)) / 32768); }
const hi = [...e].sort((p, q) => p - q)[Math.floor(e.length * 0.95)]; let m = 0;
fs.writeFileSync("out/mouth.json", JSON.stringify(e.map((q) => { const t = Math.min(1, Math.max(0, q / hi - 0.10) * 1.1); m += (t - m) * (t > m ? 0.8 : 0.5); return +(m < 0.06 ? 0 : m).toFixed(3); })));
starts.forEach((s, i) => { const d = +x("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `out/voice/${v}-${i}-cute.wav`]).toString(); if (s + d - 0.2 > (starts[i + 1] ?? D)) console.log("OVERLAP", i); });
