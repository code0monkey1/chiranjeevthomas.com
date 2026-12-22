// Miso's voice: Kokoro-82M (open weights, Apache 2.0), run locally. usage: node voice/make.mjs voice speed
import { KokoroTTS } from "kokoro-js";
import fs from "node:fs";
const lines = JSON.parse(fs.readFileSync(new URL("./lines.json", import.meta.url)));
const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "fp32", device: "cpu" });
const speed = Number(process.argv[3] ?? 1);
for (const v of process.argv[2].split(",")) for (const [i, l] of lines.entries()) {
  const a = await tts.generate(l, { voice: v, speed });
  await a.save(`out/voice/${v}-${i}.wav`);
  console.log(v, i, (a.audio.length / a.sampling_rate).toFixed(2) + "s");
}
