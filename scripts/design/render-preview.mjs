// Renders mock title, play and game-over screens for a few derived themes, to judge the design system by eye.
// These are HTML mock-ups drawn from the theme (colour roles, fonts, shapes), NOT the real games.
// Usage: node scripts/design/fetch-fonts.mjs && node scripts/design/render-preview.mjs && node scripts/design/screenshot-preview.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { BODY_FONT, FONTS, deriveTheme } from "./derive-theme.mjs";

const out = join(process.cwd(), "test-results", "design");
mkdirSync(out, { recursive: true });
const fontUrl = (pkg, weight) => pathToFileURL(join(out, "fonts", `${pkg}-${weight}.woff2`)).href;

const THEMES = [
  ["Moonlit Fang", { setting: "ruins", mood: "eerie", mode: "dark", energy: "medium" }, "A fang on the rooftops. Hop up to the next roof."],
  ["Sprout Empire", { setting: "forest", mood: "cosy", mode: "light", energy: "low" }, "Tap ready plots to harvest. Buy plots, barns and markets."],
  ["Wet Paint", { setting: "candy", mood: "playful", mode: "light", energy: "medium" }, "Walk every tile. Each tile you step on stays wet."],
  ["Topple Crew", { setting: "workshop", mood: "mechanical", mode: "light", energy: "medium" }, "Drop charges on the tower. Do not hit the cottage."],
  ["Ringhop", { setting: "space", mood: "heroic", mode: "dark", energy: "medium" }, "Hop between orbits. Dodge the debris."],
  ["Abyss Serpent", { setting: "sea", mood: "tense", mode: "dark", energy: "high" }, "Swipe to turn. Eat food. Avoid walls and your own tail."],
  ["Beam Blend", { setting: "abstract", mood: "calm", mode: "dark", energy: "low" }, "Turn the mirrors. Mix the light. Light every lantern."],
];

const allFonts = [BODY_FONT, ...Object.values(FONTS)];
const fontFaces = [...new Set(allFonts.map((f) => f.family))]
  .map((family) => {
    const f = allFonts.find((x) => x.family === family);
    return `@font-face{font-family:"${family}";font-weight:${f.weight};src:url("${fontUrl(f.package, f.weight)}") format("woff2")}`;
  })
  .join("\n");

// Everything is drawn at 800 x 450, i.e. the 1280 x 720 design units scaled by 0.625.
const K = 0.625;
const px = (n) => `${Math.round(n * K * 10) / 10}px`;

const css = `
${fontFaces}
.s{position:relative;width:800px;height:450px;overflow:hidden;background:var(--bg);color:var(--text);font-family:var(--body),system-ui,sans-serif;font-weight:600;flex:none}
.d{font-family:var(--display),system-ui,sans-serif;font-weight:var(--dw);letter-spacing:var(--track);text-transform:var(--case)}
.c{position:absolute;left:0;right:0;text-align:center}
.title{top:60px;font-size:${px(88)};line-height:1;color:var(--accent);-webkit-text-stroke:var(--strokeW) var(--ink);paint-order:stroke fill}
.body{top:178px;font-size:${px(30)};padding:0 90px;line-height:1.3}
.btn{position:absolute;left:290px;width:220px;height:${px(88)};border-radius:var(--radius);display:flex;align-items:center;justify-content:center;font-size:${px(40)};box-shadow:0 var(--lip) 0 var(--lipc),var(--shadowX) var(--shadowX) 0 rgba(0,0,0,.45);box-sizing:border-box;border:var(--strokeW) solid var(--ink)}
.b1{top:262px;background:var(--primary);color:var(--onPrimary)}
.b2{top:358px;background:var(--secondary);color:var(--text);height:${px(70)}}
.foot{position:absolute;left:0;right:0;bottom:6px;text-align:center;font-size:${px(20)};font-weight:600;color:var(--textMuted)}
.hud{position:absolute;left:14px;top:12px;font-size:${px(44)};line-height:1}
.hud small{display:block;font-size:${px(24)};font-family:var(--body);font-weight:600;color:var(--textMuted);margin-top:4px;letter-spacing:0;text-transform:none}
.pause{position:absolute;right:12px;top:10px;width:${px(88)};height:${px(88)};border-radius:var(--radius);background:var(--surface);display:flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;border:var(--strokeW) solid var(--ink)}
.pause i{width:7px;height:20px;background:var(--text);border-radius:2px}
.floor{position:absolute;left:0;right:0;bottom:0;height:80px;background:var(--surface)}
.o{position:absolute;border:var(--strokeW) solid var(--ink);box-sizing:border-box}
.hint{position:absolute;left:0;right:0;bottom:30px;text-align:center;font-size:${px(30)}}
.lbl{position:absolute;top:326px;font-size:12px;font-weight:600;color:var(--textMuted);width:100px;text-align:center}
.panel{position:absolute;left:215px;top:60px;width:370px;height:270px;border-radius:var(--panel);background:var(--surface);text-align:center;border:var(--strokeW) solid var(--ink);box-sizing:border-box}
.panel h3{margin:22px 0 6px;font-size:${px(52)};color:var(--accent);line-height:1.1}
.panel p{margin:0;font-size:${px(30)};color:var(--textMuted)}
.dim{position:absolute;inset:0;background:var(--overlay);opacity:.75}
.bar{position:absolute;left:0;top:0;height:6px;background:var(--primary);width:46%}
.pill{position:absolute;padding:4px 12px;border-radius:var(--radius);font-size:${px(30)};background:var(--accent);color:var(--bg)}
`;

const vars = (t) => {
  const f = t.font.display, sh = t.shape;
  const colours = Object.entries(t).filter(([, v]) => typeof v === "string" && v.startsWith("#")).map(([k, v]) => `--${k}:${v}`);
  const ink = t.brief.mode === "dark" ? t.overlay : t.text; // outline colour: dark ink
  const lipc = sh.lip ? "color-mix(in srgb, var(--primary) 70%, black)" : "transparent";
  return [
    ...colours, `--ink:${ink}`, `--display:'${f.family}'`, `--body:'${t.font.body.family}'`, `--dw:${f.weight}`, `--track:${f.tracking}em`, `--case:${f.titleCase === "upper" ? "uppercase" : "none"}`,
    `--radius:${px(sh.radius)}`, `--panel:${px(sh.panel)}`, `--strokeW:${px(sh.outline)}`, `--lip:${px(sh.lip)}`, `--lipc:${lipc}`, `--shadowX:${px(sh.shadow)}`,
  ].join(";");
};

function title(name, t, blurb) {
  return `<div class="s"><div class="c title d">${name}</div><div class="c body">${blurb}</div><div class="btn b1 d">Play</div><div class="btn b2 d">Upgrades</div><div class="foot">Terms &amp; Privacy: ${name} saves your best score in this browser.</div></div>`;
}
function play(name, t) {
  const r = (w, h) => `${Math.round(Math.min(w, h) * t.shape.object)}px`;
  const [e1, e2, e3, e4] = t.entities;
  return `<div class="s"><div class="bar"></div><div class="hud d">Score 1,240<small>Best 3,810</small></div><div class="pause"><i></i><i></i></div>
  <div class="floor"></div>
  <div class="o" style="left:120px;top:250px;width:70px;height:70px;background:${e1};border-radius:${r(70, 70)}"></div>
  <div class="o" style="left:230px;top:210px;width:60px;height:110px;background:${e2};border-radius:${r(60, 110)}"></div>
  <div class="o" style="left:340px;top:280px;width:90px;height:40px;background:${e3};border-radius:${r(90, 40)}"></div>
  <div class="o" style="left:470px;top:230px;width:64px;height:64px;background:${e4};border-radius:${t.shape.object < 0.1 ? "0px" : "50%"}"></div>
  <div class="o" style="left:600px;top:260px;width:60px;height:60px;background:${t.danger};border-radius:${r(60, 60)}"></div>
  <div class="o" style="left:690px;top:180px;width:34px;height:34px;background:${t.positive};border-radius:50%"></div>
  ${t.entityNames.map((n, i) => `<div class="lbl" style="left:${[105, 210, 335, 466][i]}px">${n}</div>`).join("")}
  <div class="pill d" style="left:130px;top:150px">+120</div>
  <div class="hint">Tap to jump &middot; hold to brace</div></div>`;
}
function over(name, t) {
  return `<div class="s"><div class="hud d">Score 1,240</div><div class="floor"></div><div class="dim"></div>
  <div class="panel"><h3 class="d">Game over</h3><p>Score 1,240 &middot; Best 3,810</p></div>
  <div class="btn b1 d" style="top:240px">Retry</div></div>`;
}

const html = `<!doctype html><meta charset="utf-8"><title>Theme preview</title>
<style>body{margin:0;padding:16px;background:#222;font:14px system-ui;color:#ccc}.row{display:flex;gap:12px;margin-bottom:6px}h2{margin:18px 0 6px;font-weight:600}${css}</style>
${THEMES.map(([n, b, blurb], i) => {
  const t = deriveTheme(b);
  return `<h2>${n}: ${b.setting}, ${b.mood}, ${b.mode}, ${b.energy} &middot; ${t.font.display.family} + ${t.font.body.family} (${t.font.kb} KB)</h2><div class="row" id="t${i}" style="${vars(t)}">${title(n, t, blurb)}${play(n, t)}${over(n, t)}</div>`;
}).join("")}`;
writeFileSync(join(out, "preview.html"), html);
console.log("wrote", join(out, "preview.html"));
