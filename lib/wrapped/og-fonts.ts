import { readFile } from "node:fs/promises";
import { join } from "node:path";

let cached: { name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: "normal" }[] | null = null;

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
}

export async function wrappedOgFonts() {
  if (cached) return cached;
  const dir = join(process.cwd(), "lib/wrapped/fonts");
  const [regular, bold, extra] = await Promise.all([
    readFile(join(dir, "JetBrainsMono-Regular.ttf")),
    readFile(join(dir, "JetBrainsMono-Bold.ttf")),
    readFile(join(dir, "JetBrainsMono-ExtraBold.ttf")),
  ]);
  cached = [
    { name: "JetBrains Mono", data: toArrayBuffer(regular), weight: 400, style: "normal" },
    { name: "JetBrains Mono", data: toArrayBuffer(bold), weight: 700, style: "normal" },
    { name: "JetBrains Mono", data: toArrayBuffer(extra), weight: 800, style: "normal" },
  ];
  return cached;
}
