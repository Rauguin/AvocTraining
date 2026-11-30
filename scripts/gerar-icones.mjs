// Gera os PNGs dos ícones a partir de public/icone.svg (roda uma vez; precisa do Playwright).
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { readFileSync, writeFileSync } from "node:fs";
const svg = readFileSync("public/icone.svg", "utf8");
const b = await chromium.launch();
const p = await b.newPage();
for (const [nome, lado] of [["apple-touch-icon.png", 180], ["icone-192.png", 192], ["icone-512.png", 512]]) {
  await p.setViewportSize({ width: lado, height: lado });
  await p.setContent(`<style>html,body{margin:0}svg{display:block;width:${lado}px;height:${lado}px}</style>${svg}`);
  writeFileSync(`public/${nome}`, await p.screenshot({ type: "png" }));
}
await b.close();
