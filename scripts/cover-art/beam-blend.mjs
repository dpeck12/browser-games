// Beam Blend promo art: the current neon look (dark navy field, red and blue beams mixing to a purple lantern),
// drawn in code so it is reproducible. No footer, no portal names, no "Play" text (GamePix rejects those in art).
// Usage: node scripts/cover-art/beam-blend.mjs [--out <dir>]   (default: release/platform-art; also leaves HTML in the work dir)
// Sizes match the old set: 256x256, 512x512, 800x800, 800x1200, 1080x1920, 1360x850, 1920x1080, 512x340, 512x384, 760x570.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../..", import.meta.url));
const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const out = resolve(root, outIdx >= 0 ? args[outIdx + 1] : "release/platform-art");
const work = join(root, "release", "cover-work", "beam-blend");
mkdirSync(out, { recursive: true });
mkdirSync(work, { recursive: true });
const fontUrl = pathToFileURL(join(root, "games", "light-puzzle", "public", "fonts", "chakra-petch-700.woff2")).href;

const SIZES = [
  [256, 256, "icon"], [512, 512, "icon"], [800, 800, "cover"], [800, 1200, "cover"], [1080, 1920, "cover"],
  [1360, 850, "cover"], [1920, 1080, "cover"], [512, 340, "cover"], [512, 384, "cover"], [760, 570, "cover"],
];

const RED = "#ff5a5a", BLUE = "#5a8cff", PURPLE = "#c46cff";

/** The title-screen motif in a 760x420 box centred on (0,0): red emitter -> mirror -> lantern, blue emitter above the mirror. */
function motif() {
  const tile = (x, y, stroke, inner) => `<g transform="translate(${x} ${y})"><rect x="-48" y="-48" width="96" height="96" rx="14" fill="#05060f" stroke="${stroke}" stroke-width="7"/>${inner}</g>`;
  return `
  <g filter="url(#soft)" opacity=".9">
    <rect x="-262" y="-4" width="262" height="16" rx="8" fill="${RED}"/>
    <rect x="-4" y="-196" width="16" height="190" rx="8" fill="${BLUE}" transform="translate(-4 0)"/>
    <rect x="0" y="-4" width="262" height="16" rx="8" fill="${PURPLE}"/>
  </g>
  <rect x="-262" y="0" width="262" height="8" rx="4" fill="#ffd0d0"/>
  <rect x="-4" y="-196" width="8" height="190" rx="4" fill="#d6e2ff"/>
  <rect x="0" y="0" width="262" height="8" rx="4" fill="#f1d6ff"/>
  ${tile(-300, 4, RED, `<path d="M -14 -22 L 24 0 L -14 22 Z" fill="${RED}"/>`)}
  ${tile(0, -196, BLUE, `<path d="M -22 -12 L 22 -12 L 0 24 Z" fill="${BLUE}"/>`)}
  <circle cx="300" cy="4" r="120" fill="url(#lantern)"/>
  <circle cx="300" cy="4" r="56" fill="#05060f" stroke="${PURPLE}" stroke-width="8"/>
  <circle cx="300" cy="4" r="38" fill="${PURPLE}"/><circle cx="288" cy="-8" r="10" fill="#f6dcff"/>
  <g transform="translate(0 4)"><rect x="-48" y="-48" width="96" height="96" rx="14" fill="#05060f" stroke="#fff" stroke-width="7"/>
    <path d="M -30 28 L 30 -28" stroke="#fff" stroke-width="13" stroke-linecap="round"/><circle cx="0" cy="0" r="9" fill="${PURPLE}"/></g>`;
}

function svg(w, h, kind) {
  const land = w > h * 1.15, icon = kind === "icon";
  const ms = icon ? w / 860 : land ? Math.min(w / 800, (h * 0.52) / 440) : Math.min(w / 800, (h * 0.34) / 440);
  const mx = w / 2, my = icon ? h * 0.52 : h * (land ? 0.64 : 0.6);
  const titleSize = Math.min(w * 0.135, h * (land ? 0.2 : 0.14));
  const titleY = icon ? 0 : land ? h * 0.2 + titleSize * 0.35 : h * 0.22 + titleSize * 0.35;
  const dots = Array.from({ length: 22 }, (_, i) => {
    const a = (i * 97 + 13) % 1000 / 1000, b = (i * 211 + 71) % 1000 / 1000;
    return `<circle cx="${(a * w).toFixed(0)}" cy="${(b * h).toFixed(0)}" r="${(1.5 + (i % 3)) * (w / 900)}" fill="#8fa6ff" opacity="${0.12 + (i % 4) * 0.05}"/>`;
  }).join("");
  const title = icon ? "" : `
    <text x="${w / 2}" y="${titleY}" text-anchor="middle" font-family="Chakra" font-weight="700" font-size="${titleSize}" letter-spacing="${titleSize * 0.04}" fill="#ffc7a0" filter="url(#tglow)">Beam Blend</text>
    <text x="${w / 2}" y="${titleY}" text-anchor="middle" font-family="Chakra" font-weight="700" font-size="${titleSize}" letter-spacing="${titleSize * 0.04}" fill="url(#tfill)">Beam Blend</text>`;
  const tag = icon || h < 600 ? "" : `<text x="${w / 2}" y="${h * (land ? 0.93 : 0.9)}" text-anchor="middle" font-family="Chakra" font-weight="700" font-size="${Math.min(w * 0.028, h * 0.045)}" fill="#b9c2e8" opacity=".85">Turn the mirrors. Mix the light. Light every lantern.</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <radialGradient id="bg" cx=".5" cy=".55" r=".75"><stop offset="0" stop-color="#2a3b72"/><stop offset=".55" stop-color="#151d42"/><stop offset="1" stop-color="#080b1e"/></radialGradient>
    <radialGradient id="lantern" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${PURPLE}" stop-opacity=".55"/><stop offset="1" stop-color="${PURPLE}" stop-opacity="0"/></radialGradient>
    <linearGradient id="tfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3cc"/><stop offset="1" stop-color="#ffb184"/></linearGradient>
    <filter id="soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="tglow" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="${titleSize * 0.06}"/></filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>${dots}
  ${title}
  <g transform="translate(${mx} ${my}) scale(${ms})">${motif()}</g>
  ${tag}
</svg>`;
}

const browser = await chromium.launch();
for (const [w, h, kind] of SIZES) {
  const name = `beam-blend-${w}x${h}`;
  const html = `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Chakra;src:url("${fontUrl}");font-weight:700}html,body{margin:0;background:#000}svg{display:block}</style>${svg(w, h, kind)}`;
  const file = join(work, `${name}.html`);
  writeFileSync(file, html);
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(out, `${name}.png`) });
  await page.close();
  console.log("wrote", join(out, `${name}.png`));
}
await browser.close();
