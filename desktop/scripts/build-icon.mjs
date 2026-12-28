import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, "..");
const svgPath = path.join(projectDir, "assets", "school-app-icon.svg");
const outputPath = path.join(projectDir, "assets", "school-app-icon.ico");
const svg = await readFile(svgPath, "utf8");
const sizes = [256, 128, 64, 48, 32, 24, 16];
const pngs = sizes.map((size) => {
  const renderer = new Resvg(svg, { fitTo: { mode: "width", value: size } });
  return { size, data: renderer.render().asPng() };
});

// Windows ICO: ICONDIR, one ICONDIRENTRY per resolution, then PNG payloads.
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(pngs.length, 4);

let offset = header.length + pngs.length * 16;
const entries = [];
for (const { size, data } of pngs) {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size === 256 ? 0 : size, 0);
  entry.writeUInt8(size === 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(data.length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += data.length;
}

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, Buffer.concat([header, ...entries, ...pngs.map((item) => item.data)]));
console.log(`Generated ${path.relative(projectDir, outputPath)} (${pngs.map((item) => item.size).join(", ")} px)`);
