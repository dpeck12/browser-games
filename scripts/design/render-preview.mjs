// Renders mock title and play screens for a few derived themes, to judge the colour roles by eye.
// These are HTML mock-ups drawn from the theme roles, NOT the real games.
// Usage: node scripts/design/render-preview.mjs   -> test-results/design/preview.html and one PNG per screen
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deriveTheme } from "./derive-theme.mjs";

const out = join(process.cwd(), "test-results", "design");
mkdirSync(out, { recursive: true });

const THEMES = [
  ["Moonlit Fang", { setting: "ruins", mood: "eerie", mode: "dark", energy: "medium" }, "A fang on the rooftops. Hop up to the next roof."],
  ["Sprout Empire", { setting: "forest", mood: "cosy", mode: "light", energy: "low" }, "Tap ready plots to harvest. Buy plots, barns and markets."],
  ["Wet Paint", { setting: "candy", mood: "playful", mode: "light", energy: "medium" }, "Walk every tile. Each tile you step on stays wet."],
  ["Topple Crew", { setting: "workshop", mood: "playful", mode: "light", energy: "medium" }, "Drop charges on the tower. Do not hit the cottage."],
  ["Ringhop", { setting: "space", mood: "heroic", mode: "dark", energy: "medium" }, "Hop between orbits. Dodge the debris."],
];

const css = `
.s{position:relative;width:800px;height:450px;overflow:hidden;background:var(--bg);color:var(--text);font:700 22px system-ui,"Segoe UI",sans-serif;flex:none}
.c{position:absolute;left:0;right:0;text-align:center}
.title{top:70px;font-size:54px;color:var(--accent);text-shadow:0 3px 0 var(--surface)}
.body{top:160px;font-size:20px;font-weight:600;padding:0 90px;line-height:1.35}
.btn{position:absolute;left:300px;top:260px;width:200px;height:62px;border-radius:18px;background:var(--primary);color:var(--onPrimary);display:flex;align-items:center;justify-content:center;font-size:28px}
.btn2{position:absolute;left:300px;top:336px;width:200px;height:50px;border-radius:16px;background:var(--secondary);color:var(--text);display:flex;align-items:center;justify-content:center;font-size:22px}
.foot{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:12px;font-weight:500;color:var(--textMuted)}
.hud{position:absolute;left:14px;top:14px;font-size:24px}
.hud small{display:block;font-size:14px;font-weight:600;color:var(--textMuted)}
.pause{position:absolute;right:12px;top:10px;width:46px;height:46px;border-radius:12px;background:var(--surface);display:flex;align-items:center;justify-content:center;gap:6px}
.pause i{width:7px;height:20px;background:var(--text);border-radius:2px}
.floor{position:absolute;left:0;right:0;bottom:0;height:80px;background:var(--surface)}
.o{position:absolute;border-radius:10px}
.hint{position:absolute;left:0;right:0;bottom:36px;text-align:center;font-size:18px}
.panel{position:absolute;left:230px;top:70px;width:340px;height:260px;border-radius:22px;background:var(--surface);text-align:center}
.panel h3{margin:22px 0 6px;font-size:30px;color:var(--accent)}
.panel p{margin:0;font-size:18px;color:var(--textMuted);font-weight:600}
.dim{position:absolute;inset:0;background:var(--overlay);opacity:.75}
.bar{position:absolute;left:0;top:0;height:6px;background:var(--primary);width:46%}
.lbl{position:absolute;top:326px;font-size:12px;font-weight:600;color:var(--textMuted);width:100px;text-align:center}
.pill{position:absolute;padding:4px 12px;border-radius:12px;font-size:15px;background:var(--accent);color:var(--bg)}
`;
const vars = (t) => Object.entries(t).filter(([k, v]) => typeof v === "string" && v.startsWith("#")).map(([k, v]) => "--" + k + ":" + v).join(";");

function title(name, t, blurb) {
  return `<div class="s"><div class="c title">${name}</div><div class="c body">${blurb}</div><div class="btn">Play</div><div class="btn2">Upgrades</div><div class="foot">Terms &amp; Privacy: ${name} saves your best score in this browser.</div></div>`;
}
function play(name, t) {
  const [e1, e2, e3, e4] = t.entities;
  return `<div class="s"><div class="bar"></div><div class="hud">Score 1,240<small>Best 3,810</small></div><div class="pause"><i></i><i></i></div>
  <div class="floor"></div>
  <div class="o" style="left:120px;top:250px;width:70px;height:70px;background:${e1}"></div>
  <div class="o" style="left:230px;top:210px;width:60px;height:110px;background:${e2}"></div>
  <div class="o" style="left:340px;top:280px;width:90px;height:40px;background:${e3}"></div>
  <div class="o" style="left:470px;top:230px;width:64px;height:64px;border-radius:50%;background:${e4}"></div>
  <div class="o" style="left:600px;top:260px;width:60px;height:60px;background:${t.danger}"></div>
  <div class="o" style="left:690px;top:180px;width:34px;height:34px;border-radius:50%;background:${t.positive}"></div>
  ${[[120,70],[225,70],[355,70],[487,70]].map(([x,w],i)=>`<div class="lbl" style="left:${x-15}px">${t.entityNames[i]}</div>`).join("")}
  <div class="pill" style="left:130px;top:150px">+120</div>
  <div class="hint">Tap to jump &middot; hold to brace</div></div>`;
}
function over(name, t) {
  return `<div class="s"><div class="hud">Score 1,240</div><div class="floor"></div><div class="dim"></div>
  <div class="panel"><h3>Game over</h3><p>Score 1,240 &middot; Best 3,810</p></div>
  <div class="btn" style="left:300px;top:250px;width:200px">Retry</div></div>`;
}

const html = `<!doctype html><meta charset="utf-8"><title>Theme preview</title>
<style>body{margin:0;padding:16px;background:#222;font:14px system-ui;color:#ccc}.row{display:flex;gap:12px;margin-bottom:6px}h2{margin:18px 0 6px;font-weight:600}${css}</style>
${THEMES.map(([n, b, blurb], i) => { const t = deriveTheme(b); return `<h2>${n} (${b.setting}, ${b.mood}, ${b.mode}, ${b.energy})</h2><div class="row" id="t${i}" style="${vars(t)}">${title(n, t, blurb)}${play(n, t)}${over(n, t)}</div>`; }).join("")}`;
writeFileSync(join(out, "preview.html"), html);
console.log("wrote", join(out, "preview.html"));
