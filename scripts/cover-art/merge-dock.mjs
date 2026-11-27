// Merge Dock cover art: a layered vector harbour scene with depth (gradients, lighting, shadows),
// drawn in code so it is reproducible and has no AI-image look. Output: release/cover-work/merge-dock/.
// Usage: node scripts/cover-art/merge-dock.mjs   (renders cover 1920x1080, 1360x850, 800x800, 800x1200 and icons 512 and 256)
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
  return d + ` V ${y + 1200} H -40 Z`;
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

const box = (x, y, c) => `<rect x="${x}" y="${y}" width="64" height="52" rx="5" fill="${c}" stroke="#2c1a10" stroke-width="3"/><rect x="${x + 6}" y="${y + 6}" width="52" height="8" rx="3" fill="#fff" opacity=".35"/>`;

/** The cargo ship at native size (about 670 x 270), waterline near y 700. */
function ship() {
  const containers = ["#e0524a", "#3f8fd2", "#f2b640", "#4caf6e"].map((c, i) => box(230 + i * 68, 588, c)).join("") +
    ["#f2b640", "#e0524a", "#3f8fd2"].map((c, i) => box(264 + i * 68, 534, c)).join("");
  return `<g filter="url(#drop)">
    <path d="M 120 690 Q 190 760 300 764 L 640 764 Q 740 742 790 664 L 760 640 L 170 640 Z" fill="url(#hull)" stroke="#4d1015" stroke-width="5" stroke-linejoin="round"/>
    <path d="M 150 660 L 770 660 L 760 640 L 170 640 Z" fill="#fff" opacity=".92"/>
    <rect x="520" y="540" width="170" height="104" rx="10" fill="#f5f1e6" stroke="#4d3d33" stroke-width="5"/>
    <rect x="540" y="560" width="30" height="26" rx="4" fill="#4aa8d8"/><rect x="584" y="560" width="30" height="26" rx="4" fill="#4aa8d8"/><rect x="628" y="560" width="30" height="26" rx="4" fill="#4aa8d8"/>
    <rect x="574" y="492" width="62" height="52" rx="8" fill="#f2b640" stroke="#4d3d33" stroke-width="5"/>
    <rect x="574" y="492" width="62" height="14" rx="6" fill="#d9433f"/>
    ${containers}
  </g>
  <path d="M 90 770 q 60 -18 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 V 800 H 90 Z" fill="#fff" opacity=".75"/>
  <path d="M 40 790 q 70 -14 140 0 t 140 0 t 140 0" fill="none" stroke="#fff" stroke-width="7" opacity=".5" stroke-linecap="round"/>`;
}

/** The order sign with its tide bar, native size 380 x 190 plus posts, top-left at (0, 0). */
function sign() {
  return `<g filter="url(#drop)">
    <rect x="18" y="36" width="14" height="140" rx="5" fill="#6a4520"/><rect x="348" y="36" width="14" height="140" rx="5" fill="#6a4520"/>
    <rect x="0" y="0" width="380" height="190" rx="24" fill="url(#sign)" stroke="#5d3c18" stroke-width="8"/>
    ${crate(90, 108, 100, "fish", "s")}
    <text x="208" y="94" font-family="Baloo" font-weight="700" font-size="78" fill="#4a2a10">x2</text>
    <rect x="34" y="124" width="312" height="34" rx="17" fill="#2b5877"/>
    <rect x="34" y="124" width="214" height="34" rx="17" fill="#34b6e8"/>
    <rect x="36" y="127" width="206" height="10" rx="5" fill="#fff" opacity=".4"/>
    <rect x="34" y="124" width="312" height="34" rx="17" fill="none" stroke="#1d3d57" stroke-width="5"/>
  </g>`;
}

const chevron = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="#3a2410" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" fill="none" filter="url(#glow)"><path d="M -19 -38 L 19 0 L -19 38"/></g>`;

const titleSvg = (lines) => lines.map(([t, x, y, size]) => {
  const sw = size * 0.19;
  return `<g font-family="Baloo" font-weight="700" text-anchor="middle" stroke-linejoin="round">
    <text x="${x}" y="${y + size * 0.057}" font-size="${size}" fill="#2a1608" stroke="#2a1608" stroke-width="${sw + size * 0.02}" opacity=".5">${t}</text>
    <text x="${x}" y="${y}" font-size="${size}" fill="#fff6e0" stroke="#3a2410" stroke-width="${sw}" paint-order="stroke">${t}</text>
    <text x="${x}" y="${y}" font-size="${size}" fill="url(#tt)" paint-order="stroke">${t}</text>
  </g>`;
}).join("");

const DEFS = `<defs>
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
  </defs>`;

/**
 * One scene, laid out per format. L: { W, H, seaTop, pierTop, plankH, waves, ship:[tx,ty,s]|null, sign:[x,y,s]|null,
 * sun:[x,y,r], clouds:[[x,y,k]], title:[[text,x,y,size]], crates:[[kind,cx,base,s]], arrows:[[x,y,k]],
 * glow:[x,y,r], sparks:[[x,y,r]] }
 */
function scene(L) {
  const { W, H } = L;
  const k = L.waves ?? 1;
  const plankH = L.plankH ?? 70;
  const planks = [];
  for (let i = 0, y = L.pierTop + 24; y < H; i++, y += plankH) {
    const tone = ["#a47a42", "#966e3a", "#a87e46", "#936a38", "#a07640", "#8c6434"][i % 6];
    const seams = Array.from({ length: Math.ceil(W / 400) + 1 }, (_, j) => `<line x1="${(j * 410 + i * 170) % W}" y1="${y}" x2="${(j * 410 + i * 170) % W}" y2="${y + plankH}" stroke="#5d3c18" stroke-width="${plankH / 14}" opacity=".55"/>`).join("");
    planks.push(`<rect x="0" y="${y}" width="${W}" height="${plankH + 2}" fill="${tone}"/>${seams}<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#5d3c18" stroke-width="${plankH / 14}" opacity=".7"/><line x1="0" y1="${y + plankH / 10}" x2="${W}" y2="${y + plankH / 10}" stroke="#fff" stroke-width="${plankH / 24}" opacity=".12"/>`);
  }
  const [sx, sy, sr] = L.sun;
  const glint = Array.from({ length: 12 }, (_, i) => `<rect x="${sx - 180 * k + ((i * 53) % 330) * k}" y="${L.seaTop + 52 * k + i * 9 * k}" width="${(30 + ((i * 13) % 40)) * k}" height="${5 * k}" rx="2.5" fill="#fff" opacity="${0.55 - i * 0.03}"/>`).join("");
  const mountains = `<g opacity=".55"><path d="M 0 ${L.seaTop} L ${W * 0.1} ${L.seaTop - 90 * k} L ${W * 0.17} ${L.seaTop - 20 * k} L ${W * 0.27} ${L.seaTop - 108 * k} L ${W * 0.36} ${L.seaTop - 8 * k} L ${W * 0.47} ${L.seaTop - 68 * k} L ${W * 0.58} ${L.seaTop} Z" fill="#7fb3d6"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  ${DEFS}
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <circle cx="${sx}" cy="${sy}" r="${sr}" fill="url(#sun)"/>
  ${L.clouds.map((c) => cloud(...c)).join("")}
  ${mountains}
  <rect x="0" y="${L.seaTop}" width="${W}" height="${H}" fill="url(#sea)"/>
  <path d="${wave(L.seaTop + 42 * k, 14 * k, 120 * k, W)}" fill="#6fd0ee" opacity=".55"/>
  <path d="${wave(L.seaTop + 92 * k, 18 * k, 160 * k, W)}" fill="#3ea8d6" opacity=".7"/>
  <path d="${wave(L.seaTop + 152 * k, 22 * k, 200 * k, W)}" fill="#1f86bd" opacity=".75"/>
  ${glint}
  ${L.ship ? `<g transform="translate(${L.ship[0]} ${L.ship[1]}) scale(${L.ship[2]})">${ship()}</g>` : ""}
  <rect x="0" y="${L.pierTop}" width="${W}" height="${H - L.pierTop}" fill="#6e4a22"/>
  <rect x="0" y="${L.pierTop}" width="${W}" height="${Math.max(6, plankH / 8)}" fill="#c79a5a"/>
  ${planks.join("")}
  <rect x="0" y="${L.pierTop + 24}" width="${W}" height="${H - L.pierTop - 24}" fill="url(#pier)"/>
  ${L.sign ? `<g transform="translate(${L.sign[0]} ${L.sign[1]}) scale(${L.sign[2]})">${sign()}</g>` : ""}
  ${L.glow ? `<circle cx="${L.glow[0]}" cy="${L.glow[1]}" r="${L.glow[2]}" fill="#fff6c8" opacity=".55" filter="url(#blur6)"/>` : ""}
  ${L.crates.map(([kind, cx, base, s]) => crate(cx, base, s, kind)).join("")}
  ${L.arrows.map((a) => chevron(...a)).join("")}
  ${L.sparks.map((a) => sparkle(...a)).join("")}
  <rect width="${W}" height="${H}" fill="url(#vig)"/>
  ${titleSvg(L.title)}
</svg>`;
}

const LAYOUTS = {
  wide: {
    W: 1920, H: 1080, seaTop: 548, pierTop: 716, ship: [0, -64, 1], sign: [60, 772, 1], sun: [1560, 250, 420],
    clouds: [[380, 300, 1], [1180, 210, 0.7], [1700, 430, 0.8]],
    title: [["MERGE DOCK", 960, 238, 210]],
    crates: [["fish", 700, 905, 150], ["fish", 900, 905, 150], ["barrel", 1240, 925, 230], ["cold", 1585, 945, 310]],
    arrows: [[1048, 878, 1], [1384, 878, 1]], glow: [1230, 800, 150],
    sparks: [[1330, 660, 28], [1500, 560, 20], [1190, 600, 16], [1640, 700, 18]],
  },
  square: {
    W: 800, H: 800, seaTop: 300, pierTop: 470, plankH: 56, ship: [20, 50, 0.5], sign: null, sun: [650, 130, 260],
    clouds: [[130, 250, 0.55], [660, 330, 0.4]], waves: 0.6,
    title: [["MERGE", 400, 150, 170], ["DOCK", 400, 300, 170]],
    crates: [["fish", 105, 640, 100], ["fish", 235, 640, 100], ["barrel", 440, 660, 160], ["cold", 680, 680, 200]],
    arrows: [[307, 600, 0.55], [560, 612, 0.6]], glow: [440, 580, 110],
    sparks: [[540, 470, 18], [610, 400, 14], [300, 520, 12]],
  },
  portrait: {
    W: 800, H: 1200, seaTop: 640, pierTop: 880, plankH: 60, ship: [20, 375, 0.55], sign: [210, 1078, 0.6], sun: [640, 330, 300],
    clouds: [[170, 520, 0.6], [640, 480, 0.45]], waves: 0.7,
    title: [["MERGE", 400, 250, 200], ["DOCK", 400, 430, 200]],
    crates: [["fish", 100, 1010, 100], ["fish", 235, 1010, 100], ["barrel", 440, 1030, 160], ["cold", 680, 1050, 200]],
    arrows: [[310, 970, 0.55], [560, 980, 0.6]], glow: [440, 940, 110],
    sparks: [[540, 880, 18], [600, 800, 14], [300, 920, 12]],
  },
  icon: {
    W: 512, H: 512, seaTop: 220, pierTop: 340, plankH: 40, ship: [10, 62, 0.34], sign: null, sun: [420, 90, 160],
    clouds: [[110, 160, 0.3]], waves: 0.4,
    title: [["MERGE", 256, 118, 112], ["DOCK", 256, 220, 112]],
    crates: [["fish", 85, 452, 76], ["fish", 170, 452, 76], ["barrel", 292, 462, 112], ["cold", 432, 470, 124]],
    arrows: [[228, 424, 0.38], [358, 428, 0.38]], glow: [292, 405, 75],
    sparks: [[372, 350, 12], [470, 335, 10]],
  },
};

const html = (svg, w, h, vb) => `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Baloo;src:url("${fontUrl}");font-weight:700}html,body{margin:0;background:#000}svg{display:block;width:${w}px;height:${h}px}</style>${svg.replace(/viewBox="[^"]*" width="\d+" height="\d+"/, `viewBox="${vb}" width="${w}" height="${h}"`)}`;
const JOBS = [
  ["wide", "merge-dock-cover-1920x1080.png", 1920, 1080, "0 0 1920 1080"],
  ["wide", "merge-dock-cover-1360x850.png", 1360, 850, "30 0 1728 1080"],
  ["square", "merge-dock-cover-800x800.png", 800, 800, "0 0 800 800"],
  ["portrait", "merge-dock-cover-800x1200.png", 800, 1200, "0 0 800 1200"],
  ["icon", "merge-dock-icon-512x512.png", 512, 512, "0 0 512 512"],
  ["icon", "merge-dock-icon-256x256.png", 256, 256, "0 0 512 512"],
];
const browser = await chromium.launch();
try {
  for (const [layout, name, w, h, vb] of JOBS) {
    const svg = scene(LAYOUTS[layout]);
    if (name.endsWith("1920x1080.png")) writeFileSync(join(out, "merge-dock-cover.svg"), svg);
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
