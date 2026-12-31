// Renderiza piezas HTML de redes a PNG con Chromium (Playwright).
//
// Cada pieza es un .html en marketing/social/pieces/ que declara su tamaño:
//   <meta name="size" content="1080x1350">
// Uso:
//   node scripts/render-social.mjs                 # todas
//   node scripts/render-social.mjs 01-agenda.html  # una
// Salida: marketing/social/out/<nombre>.png (a 1x del tamaño declarado; 2x con SCALE=2)
import { readdir, readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(
  path.resolve("node_modules/.pnpm/playwright@1.59.1/node_modules/playwright/package.json"),
)("playwright");

const SRC = path.resolve(process.env.PIECES_DIR ?? "marketing/social/pieces");
const OUT = path.resolve(process.env.OUT_DIR ?? "marketing/social/out");
const SCALE = Number(process.env.SCALE ?? 1);

const only = process.argv.slice(2);
const files = (await readdir(SRC)).filter((f) => f.endsWith(".html") && (!only.length || only.includes(f))).sort();
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  for (const file of files) {
    const html = await readFile(path.join(SRC, file), "utf8");
    const m = html.match(/<meta\s+name="size"\s+content="(\d+)x(\d+)"/i);
    const [width, height] = m ? [Number(m[1]), Number(m[2])] : [1080, 1080];
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: SCALE });
    await page.goto(pathToFileURL(path.join(SRC, file)).href, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const out = path.join(OUT, file.replace(/\.html$/, ".png"));
    await page.screenshot({ path: out, clip: { x: 0, y: 0, width, height } });
    await page.close();
    console.log("✓", path.relative(process.cwd(), out), `${width}x${height}`);
  }
} finally {
  await browser.close();
}
