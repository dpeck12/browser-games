// Merge Dock cover art: a layered vector harbour scene with depth (gradients, lighting, shadows),
// drawn in code so it is reproducible and has no AI-image look. Output: release/cover-work/merge-dock/.
// Usage: node scripts/cover-art/merge-dock.mjs   (renders cover 1920x1080 and a 1360x850 crop)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../..", import.meta.url));
const out = join(root, "release", "cover-work", "merge-dock");
mkdirSync(out, { recursive: true });
const fontUrl = pathToFileURL(join(root, "games", "merge-dock", "public", "fonts", "baloo-2-700.woff2")).href;

const wave = (y, amp, len, w = 1920) => {
  let d = `M -40 ${y}`;
  for (let x = -40; x <= w + 40; x += len) d += ` q ${len / 4} ${-amp} ${len / 2} 0 t ${len / 2} 0`;
  return d + ` V 1100 H -40 Z`;
};

/** A cargo crate: front face, lit top, shaded side, a soft shadow on the planks. kind: fish | barrel | cold */
function crate(cx, base, s, kind, idp = "g") {
  const x = cx - s / 2, y = base - s, d = s * 0.22; // d = visible top depth
  const g = `${idp}${kind}${s}`;
  const cols = {
    fish: ["#f0b45c", "#c98a35", "#e9a64a", "#8a5a22"],
    barrel: ["#6fa6d8", "#3f6fa3", "#5f94c8", "#27466d"],
    cold: ["#e6f6ff", "#a9d3ee", "#d3ecfa", "#6fa6c8"],
  }[kind];
  let body = "";
  if (kind === "barrel") {
    body = `
      <ellipse cx="${cx}" cy="${base + 4}" rx="${s * 0.55}" ry="${s * 0.1}" fill="#3a2410" opacity=".35" filter="url(#blur6)"/>
      <path d="M ${x + s * 0.06} ${y + d} Q ${x - s * 0.04} ${y + s / 2} ${x + s * 0.06} ${base - d * 0.4} Q ${cx} ${base + d * 0.9} ${x + s * 0.94} ${base - d * 0.4} Q ${x + s * 1.04} ${y + s / 2} ${x + s * 0.94} ${y + d} Q ${cx} ${y + d * 2} ${x + s * 0.06} ${y + d} Z" fill="url(#${g})" stroke="${cols[3]}" stroke-width="${s * 0.03}"/>
      <ellipse cx="${cx}" cy="${y + d}" rx="${s * 0.44}" ry="${d * 0.9}" fill="${cols[2]}" stroke="${cols[3]}" stroke-width="${s * 0.025}"/>
      <path d="M ${x + s * 0.03} ${y + s * 0.38} Q ${cx} ${y + s * 0.38 + d * 1.6} ${x + s * 0.97} ${y + s * 0.38}" fill="none" stroke="${cols[3]}" stroke-width="${s * 0.05}"/>
      <path d="M ${x + s * 0.03} ${y + s * 0.72} Q ${cx} ${y + s * 0.72 + d * 1.6} ${x + s * 0.97} ${y + s * 0.72}" fill="none" stroke="${cols[3]}" stroke-width="${s * 0.05}"/>
      <path d="M ${x + s * 0.2} ${y + s * 0.3} Q ${x + s * 0.14} ${y + s * 0.6} ${x + s * 0.22} ${y + s * 0.85}" fill="none" stroke="#fff" stroke-width="${s * 0.04}" opacity=".45" stroke-linecap="round"/>`;
  } else {
    const planks = kind === "fish"
      ? [0.33, 0.66].map((t) => `<line x1="${x + 4}" y1="${y + d + (s - d) * t}" x2="${x + s - 4}" y2="${y + d + (s - d) * t}" stroke="${cols[3]}" stroke-width="${s * 0.025}" opacity=".6"/>`).join("")
      : "";
    const emblem = kind === "fish"
      ? `<g transform="translate(${cx} ${y + d + (s - d) / 2}) scale(${s / 150})"><ellipse rx="34" ry="19" fill="#fff6e0" stroke="${cols[3]}" stroke-width="3"/><path d="M 30 0 L 56 -17 L 56 17 Z" fill="#fff6e0" stroke="${cols[3]}" stroke-width="3" stroke-linejoin="round"/><circle cx="-18" cy="-4" r="4.5" fill="${cols[3]}"/></g>`
      : `<g transform="translate(${cx} ${y + d + (s - d) / 2}) scale(${s / 150})" stroke="#4a86ac" stroke-width="6" stroke-linecap="round"><line x1="-30" y1="0" x2="30" y2="0"/><line x1="-15" y1="-26" x2="15" y2="26"/><line x1="15" y1="-26" x2="-15" y2="26"/></g>`;
    body = `
      <ellipse cx="${cx + d * 0.4}" cy="${base + 4}" rx="${s * 0.62}" ry="${s * 0.1}" fill="#3a2410" opacity=".38" filter="url(#blur6)"/>
      <path d="M ${x} ${y + d} L ${x + d} ${y} L ${x + s - d} ${y} L ${x + s} ${y + d} Z" fill="${cols[2]}" stroke="${cols[3]}" stroke-width="${s * 0.03}" stroke-linejoin="round"/>
      <rect x="${x}" y="${y + d}" width="${s}" height="${s - d}" rx="${s * 0.07}" fill="url(#${g})" stroke="${cols[3]}" stroke-width="${s * 0.035}"/>
      <rect x="${x + s * 0.06}" y="${y + d + s * 0.05}" width="${s * 0.88}" height="${s * 0.06}" rx="${s * 0.03}" fill="#fff" opacity=".35"/>
      ${planks}${emblem}`;
  }
  return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cols[0]}"/><stop offset="1" stop-color="${cols[1]}"/></linearGradient></defs>${body}`;
}

function sparkle(x, y, r, o = 1) {
  return `<path transform="translate(${x} ${y})" opacity="${o}" d="M 0 ${-r} Q ${r * 0.12} ${-r * 0.12} ${r} 0 Q ${r * 0.12} ${r * 0.12} 0 ${r} Q ${-r * 0.12} ${r * 0.12} ${-r} 0 Q ${-r * 0.12} ${-r * 0.12} 0 ${-r} Z" fill="#fffbe0" filter="url(#glow)"/>`;
}

const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" opacity=".92"><ellipse cx="0" cy="22" rx="150" ry="24" fill="#bfe3f4" opacity=".7"/><ellipse cx="-70" cy="0" rx="62" ry="40" fill="#fff"/><ellipse cx="0" cy="-16" rx="82" ry="52" fill="#fff"/><ellipse cx="78" cy="2" rx="64" ry="38" fill="#fff"/><ellipse cx="0" cy="12" rx="146" ry="26" fill="#fff"/></g>`;

function scene() {
  const sparks = [[1330, 660, 28], [1500, 560, 20], [1190, 600, 16], [1640, 700, 18]].map((a) => sparkle(...a)).join("");
  const glint = Array.from({ length: 16 }, (_, i) => `<rect x="${1380 + ((i * 53) % 330)}" y="${600 + i * 9}" width="${30 + ((i * 13) % 40)}" height="5" rx="2.5" fill="#fff" opacity="${0.55 - i * 0.02}"/>`).join("");
  const planks = Array.from({ length: 6 }, (_, i) => {
    const y = 740 + i * 70;
    const tone = ["#a47a42", "#966e3a", "#a87e46", "#936a38", "#a07640", "#8c6434"][i];
    const seams = Array.from({ length: 5 }, (_, j) => `<line x1="${(j * 410 + i * 170) % 1920}" y1="${y}" x2="${(j * 410 + i * 170) % 1920}" y2="${y + 70}" stroke="#5d3c18" stroke-width="5" opacity=".55"/>`).join("");
    return `<rect x="0" y="${y}" width="1920" height="72" fill="${tone}"/>${seams}<line x1="0" y1="${y}" x2="1920" y2="${y}" stroke="#5d3c18" stroke-width="5" opacity=".7"/><line x1="0" y1="${y + 7}" x2="1920" y2="${y + 7}" stroke="#fff" stroke-width="3" opacity=".12"/>`;
  }).join("");
  const box = (x, y, c) => `<rect x="${x}" y="${y}" width="64" height="52" rx="5" fill="${c}" stroke="#2c1a10" stroke-width="3"/><rect x="${x + 6}" y="${y + 6}" width="52" height="8" rx="3" fill="#fff" opacity=".35"/>`;
  const containers = ["#e0524a", "#3f8fd2", "#f2b640", "#4caf6e"].map((c, i) => box(230 + i * 68, 588, c)).join("") +
    ["#f2b640", "#e0524a", "#3f8fd2"].map((c, i) => box(264 + i * 68, 534, c)).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb6ea"/><stop offset=".62" stop-color="#a9e0f8"/><stop offset="1" stop-color="#e9f9ff"/></linearGradient>
    <radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffbe6"/><stop offset=".18" stop-color="#fff3b8" stop-opacity=".95"/><stop offset="1" stop-color="#fff3b8" stop-opacity="0"/></radialGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#52c3e8"/><stop offset="1" stop-color="#0a6fa3"/></linearGradient>
    <linearGradient id="hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9433f"/><stop offset="1" stop-color="#8f1f26"/></linearGradient>
    <linearGradient id="pier" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#2a1608" stop-opacity=".55"/></linearGradient>
    <linearGradient id="sign" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2cf"/><stop offset="1" stop-color="#e9cf93"/></linearGradient>
    <linearGradient id="tt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf2"/><stop offset=".55" stop-color="#ffe9a8"/><stop offset="1" stop-color="#f6c75a"/></linearGradient>
    <filter id="blur6"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="drop" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="8" flood-color="#2a1608" flood-opacity=".45"/></filter>
    <linearGradient id="vig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b3a5c" stop-opacity=".22"/><stop offset=".25" stop-color="#0b3a5c" stop-opacity="0"/><stop offset=".8" stop-color="#2a1608" stop-opacity="0"/><stop offset="1" stop-color="#2a1608" stop-opacity=".35"/></linearGradient>
  </defs>
  <rect width="1920" height="1080" fill="url(#sky)"/>
  <circle cx="1560" cy="250" r="420" fill="url(#sun)"/>
  ${cloud(380, 300, 1.0)}${cloud(1180, 210, 0.7)}${cloud(1700, 430, 0.8)}
  <g opacity=".55"><path d="M 0 560 L 180 470 L 330 540 L 520 440 L 700 540 L 900 480 L 1100 560 Z" fill="#7fb3d6"/></g>
  <rect x="0" y="548" width="1920" height="600" fill="url(#sea)"/>
  <path d="${wave(590, 14, 120)}" fill="#6fd0ee" opacity=".55"/>
  <path d="${wave(640, 18, 160)}" fill="#3ea8d6" opacity=".7"/>
  <path d="${wave(700, 22, 200)}" fill="#1f86bd" opacity=".75"/>
  ${glint}
  <g transform="translate(0 -64)"><g filter="url(#drop)">
    <path d="M 120 690 Q 190 760 300 764 L 640 764 Q 740 742 790 664 L 760 640 L 170 640 Z" fill="url(#hull)" stroke="#4d1015" stroke-width="5" stroke-linejoin="round"/>
    <path d="M 150 660 L 770 660 L 760 640 L 170 640 Z" fill="#fff" opacity=".92"/>
    <rect x="520" y="540" width="170" height="104" rx="10" fill="#f5f1e6" stroke="#4d3d33" stroke-width="5"/>
    <rect x="540" y="560" width="30" height="26" rx="4" fill="#4aa8d8"/><rect x="584" y="560" width="30" height="26" rx="4" fill="#4aa8d8"/><rect x="628" y="560" width="30" height="26" rx="4" fill="#4aa8d8"/>
    <rect x="574" y="492" width="62" height="52" rx="8" fill="#f2b640" stroke="#4d3d33" stroke-width="5"/>
    <rect x="574" y="492" width="62" height="14" rx="6" fill="#d9433f"/>
    ${containers}
  </g>
  <path d="M 90 770 q 60 -18 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 V 800 H 90 Z" fill="#fff" opacity=".75"/>
  <path d="M 40 790 q 70 -14 140 0 t 140 0 t 140 0" fill="none" stroke="#fff" stroke-width="7" opacity=".5" stroke-linecap="round"/></g>
  <rect x="0" y="716" width="1920" height="40" fill="#6e4a22"/>
  <rect x="0" y="716" width="1920" height="9" fill="#c79a5a"/>
  ${planks}
  <rect x="0" y="740" width="1920" height="340" fill="url(#pier)"/>
  <g filter="url(#drop)">
    <rect x="78" y="808" width="14" height="140" rx="5" fill="#6a4520"/><rect x="408" y="808" width="14" height="140" rx="5" fill="#6a4520"/>
    <rect x="60" y="772" width="380" height="190" rx="24" fill="url(#sign)" stroke="#5d3c18" stroke-width="8"/>
    ${crate(150, 880, 100, "fish", "s")}
    <text x="268" y="866" font-family="Baloo" font-weight="700" font-size="78" fill="#4a2a10">x2</text>
    <rect x="94" y="896" width="312" height="34" rx="17" fill="#2b5877"/>
    <rect x="94" y="896" width="214" height="34" rx="17" fill="#34b6e8"/>
    <rect x="96" y="899" width="206" height="10" rx="5" fill="#fff" opacity=".4"/>
    <rect x="94" y="896" width="312" height="34" rx="17" fill="none" stroke="#1d3d57" stroke-width="5"/>
  </g>
  ${crate(700, 905, 150, "fish")}${crate(900, 905, 150, "fish")}
  <g stroke="#3a2410" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" fill="none" filter="url(#glow)"><path d="M 1010 840 L 1048 878 L 1010 916"/></g>
  <circle cx="1230" cy="800" r="150" fill="#fff6c8" opacity=".55" filter="url(#blur6)"/>
  ${crate(1240, 925, 230, "barrel")}
  <g stroke="#3a2410" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" fill="none" filter="url(#glow)"><path d="M 1365 840 L 1403 878 L 1365 916"/></g>
  ${crate(1585, 945, 310, "cold")}
  ${sparks}
  <rect width="1920" height="1080" fill="url(#vig)"/>
  <g font-family="Baloo" font-weight="700" text-anchor="middle" stroke-linejoin="round">
    <text x="960" y="250" font-size="210" fill="#2a1608" stroke="#2a1608" stroke-width="44" opacity=".5">MERGE DOCK</text>
    <text x="960" y="238" font-size="210" fill="#fff6e0" stroke="#3a2410" stroke-width="40" paint-order="stroke">MERGE DOCK</text>
    <text x="960" y="238" font-size="210" fill="url(#tt)" paint-order="stroke">MERGE DOCK</text>
  </g>
</svg>`;
}

const html = (svg, w, h, vb) => `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Baloo;src:url("${fontUrl}");font-weight:700}html,body{margin:0;background:#000}svg{display:block;width:${w}px;height:${h}px}</style>${svg.replace('viewBox="0 0 1920 1080" width="1920" height="1080"', `viewBox="${vb}" width="${w}" height="${h}"`)}`;
const browser = await chromium.launch();
try {
  const svg = scene();
  writeFileSync(join(out, "merge-dock-cover.svg"), svg);
  const jobs = [
    ["merge-dock-cover-1920x1080.png", 1920, 1080, "0 0 1920 1080"],
    ["merge-dock-cover-1360x850.png", 1360, 850, "30 0 1728 1080"],
  ];
  for (const [name, w, h, vb] of jobs) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const file = join(out, name.replace(".png", ".html"));
    writeFileSync(file, html(svg, w, h, vb));
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, name) });
    await page.close();
    console.log("wrote", join(out, name));
  }
} finally {
  await browser.close();
}
