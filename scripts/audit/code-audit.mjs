// Measures the repo against docs/code-best-practices.md and prints a Markdown report.
//   node scripts/audit/code-audit.mjs            full report
//   node scripts/audit/code-audit.mjs --json     the same numbers as JSON
// Read-only. Parses every TypeScript file under games/ and packages/ with @babel/parser (a transitive dependency of
// the Vite toolchain, not declared in package.json) so counts come from the syntax tree, not from regexes.
// Rule ids (T1, A2 ...) match docs/code-best-practices.md.
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const { parse } = createRequire(join(root, "package.json"))("@babel/parser");

const LIMITS = { file: 600, fn: 80, complexity: 25, params: 5 };
const FN = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression", "ClassMethod", "ObjectMethod", "ClassPrivateMethod"]);
const DECISION = new Set(["IfStatement", "ForStatement", "ForInStatement", "ForOfStatement", "WhileStatement", "DoWhileStatement", "CatchClause", "ConditionalExpression"]);

function* walk(dir, exts) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", "dist-display", "public", "test-results"].includes(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p, exts);
    else if (exts.test(e.name)) yield p;
  }
}
const norm = (p) => relative(root, p).split(sep).join("/");
const isTest = (rel) => /\.(test|spec|property\.test)\.[mt]?s$/.test(rel);
const areaOf = (rel) => (/^(games|packages)\//.test(rel) ? rel.split("/").slice(0, 2).join("/") : rel.split("/")[0]);

const files = [];
for (const top of ["games", "packages"]) {
  for (const f of walk(join(root, top), /\.ts$/)) {
    const rel = norm(f);
    if (!/\/src\//.test(rel) && !/vite\.config/.test(rel)) continue;
    const text = readFileSync(f, "utf8");
    files.push({ rel, abs: f, text, lines: text.split("\n").length, test: isTest(rel), area: areaOf(rel) });
  }
}
const scripts = [];
for (const top of ["scripts", "e2e", "e2e-portal"]) {
  for (const f of walk(join(root, top), /\.(mjs|ts)$/)) {
    const text = readFileSync(f, "utf8");
    scripts.push({ rel: norm(f), text, lines: text.split("\n").length, test: isTest(norm(f)) });
  }
}

const stats = {}; // per area
const area = (a) => (stats[a] ??= { src: 0, srcLines: 0, test: 0, testLines: 0, nonNull: 0, casts: 0, maxFile: ["", 0], maxFn: ["", 0], maxCx: ["", 0], fnOver: 0, cxOver: 0, paramsOver: 0, logs: 0, untested: [], untestedLines: 0 });
const fnAll = [];
const findings = { nonNull: {}, casts: {}, layering: [], deepRel: [], random: [], consoleLog: [], rawStorage: [], listeners: [], interval: [], innerHTML: [], noPortalSave: [], emptyCatch: [], exportNoReturn: [] };

for (const f of files) {
  const a = area(f.area);
  if (f.test) { a.test++; a.testLines += f.lines; continue; }
  a.src++; a.srcLines += f.lines;
  if (f.lines > a.maxFile[1]) a.maxFile = [f.rel, f.lines];
  const ast = parse(f.text, { sourceType: "module", plugins: ["typescript"], errorRecovery: true });
  const isSim = /\/sim\//.test(f.rel) || /^packages\/(physics|ai)\//.test(f.rel);
  const game = f.rel.startsWith("games/") ? f.rel.split("/")[1] : null;
  let adds = 0, removes = 0;
  const complexity = (fn) => {
    let c = 1;
    const rec = (x) => {
      if (!x || typeof x.type !== "string") return;
      if (x !== fn && FN.has(x.type)) return;
      if (DECISION.has(x.type) || x.type === "LogicalExpression" || (x.type === "SwitchCase" && x.test)) c++;
      for (const k of Object.keys(x)) {
        if (k === "loc" || k.endsWith("Comments")) continue;
        const v = x[k];
        if (Array.isArray(v)) v.forEach(rec); else if (v && typeof v.type === "string") rec(v);
      }
    };
    rec(fn);
    return c;
  };
  const visit = (n, parent) => {
    if (!n || typeof n.type !== "string") return;
    switch (n.type) {
      case "TSNonNullExpression": a.nonNull++; findings.nonNull[f.rel] = (findings.nonNull[f.rel] ?? 0) + 1; break;
      case "TSAsExpression": {
        const t = n.typeAnnotation;
        if (t.type !== "TSUnknownKeyword" && !(t.type === "TSTypeReference" && t.typeName?.name === "const")) { a.casts++; findings.casts[f.rel] = (findings.casts[f.rel] ?? 0) + 1; }
        break;
      }
      case "ImportDeclaration": case "ExportAllDeclaration": case "ExportNamedDeclaration": {
        if (!n.source) break;
        const spec = n.source.value;
        const typeOnly = n.importKind === "type" || n.exportKind === "type";
        if (isSim && /^(pixi\.js|three)$/.test(spec) && !typeOnly) findings.layering.push(`${f.rel} imports ${spec}`);
        if (isSim && spec.startsWith(".") && /(^|\/)(play|render|main|ui|hud)(\.ts)?$/.test(spec)) findings.layering.push(`${f.rel} imports ${spec}`);
        if (game && !/vite\.config/.test(f.rel) && (/(^|\/)packages\//.test(spec) || /(^|\/)games\//.test(spec) || /^@bg\/[^/]+\/src/.test(spec))) findings.deepRel.push(`${f.rel} imports ${spec}`);
        break;
      }
      case "CallExpression": {
        const c = n.callee;
        if (c.type === "MemberExpression" && c.property?.name === "addEventListener") adds++;
        if (c.type === "MemberExpression" && c.property?.name === "removeEventListener") removes++;
        if (c.type === "Identifier" && c.name === "setInterval") findings.interval.push(`${f.rel}:${n.loc.start.line}`);
        if (c.type === "MemberExpression" && c.object?.name === "console" && /^(log|debug|info)$/.test(c.property?.name)) { a.logs++; findings.consoleLog.push(`${f.rel}:${n.loc.start.line}`); }
        if (c.type === "MemberExpression" && c.object?.name === "Math" && c.property?.name === "random") findings.random.push({ at: `${f.rel}:${n.loc.start.line}`, sim: isSim });
        break;
      }
      case "MemberExpression":
        if (n.object?.name === "localStorage" && game && !/\/main\.ts$/.test(f.rel)) findings.rawStorage.push(`${f.rel}:${n.loc.start.line}`);
        break;
      case "AssignmentExpression":
        if (n.left?.property?.name === "innerHTML") findings.innerHTML.push(`${f.rel}:${n.loc.start.line}`);
        break;
      case "CatchClause":
        if (n.body.body.length === 0 && !(n.body.innerComments?.length)) findings.emptyCatch.push(`${f.rel}:${n.loc.start.line}`);
        break;
    }
    if (n.type === "ExportNamedDeclaration" && n.declaration?.type === "FunctionDeclaration" && !n.declaration.returnType) findings.exportNoReturn.push(`${f.rel}:${n.loc.start.line} ${n.declaration.id?.name}`);
    if (FN.has(n.type) && n.body?.type === "BlockStatement") {
      const len = n.loc.end.line - n.loc.start.line + 1;
      const name = n.id?.name ?? n.key?.name ?? (parent?.type === "VariableDeclarator" ? parent.id?.name : parent?.type === "ObjectProperty" || parent?.type === "ClassProperty" ? parent.key?.name : "<anon>");
      const cx = complexity(n);
      const at = `${f.rel}:${n.loc.start.line} ${name}`;
      fnAll.push({ at, len, cx, params: n.params.length, area: f.area });
      if (len > a.maxFn[1]) a.maxFn = [at, len];
      if (cx > a.maxCx[1]) a.maxCx = [at, cx];
      if (len > LIMITS.fn) a.fnOver++;
      if (cx > LIMITS.complexity) a.cxOver++;
      if (n.params.length > LIMITS.params) a.paramsOver++;
    }
    for (const k of Object.keys(n)) {
      if (k === "loc" || k.endsWith("Comments")) continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach((c) => visit(c, n)); else if (v && typeof v.type === "string") visit(v, n);
    }
  };
  visit(ast.program, null);
  if (adds > removes && game) findings.listeners.push(`${f.rel} (${adds} add, ${removes} remove)`);
  if (game && /\/main\.ts$/.test(f.rel) && f.area.startsWith("games/") && !/useSaveBackend|saveBackend/.test(f.text)) findings.noPortalSave.push(game);
}

// Which source files does some test of the same area import? Anything else has no test touching it.
const bySpec = new Map(files.map((f) => [f.abs.replace(/\.ts$/, ""), f]));
const touched = new Set();
for (const t of files.filter((x) => x.test)) {
  const ast = parse(t.text, { sourceType: "module", plugins: ["typescript"], errorRecovery: true });
  for (const n of ast.program.body) {
    if (!n.source || !n.source.value.startsWith(".")) continue;
    const target = resolve(dirname(t.abs), n.source.value).replace(/\.ts$/, "");
    const hit = bySpec.get(target) ?? bySpec.get(join(target, "index"));
    if (hit) touched.add(hit.rel);
  }
}
for (const f of files) {
  if (f.test || /\.d\.ts$|vite\.config|\/main\.ts$|\/index\.ts$/.test(f.rel) || /\/(theme|meta-data)\.ts$/.test(f.rel)) continue;
  if (!touched.has(f.rel)) { const a = area(f.area); a.untested.push(`${f.rel.split("/").slice(2).join("/")}:${f.lines}`); a.untestedLines += f.lines; }
}
// A package or game barrel (index.ts) re-exports, so a file imported only by a barrel is still counted from its test;
// tests that import "@bg/core" count for the package as a whole and are not credited to individual core files.

const srcFiles = files.filter((f) => !f.test);
const totals = {
  srcFiles: srcFiles.length, srcLines: srcFiles.reduce((s, f) => s + f.lines, 0),
  testFiles: files.length - srcFiles.length, testLines: files.filter((f) => f.test).reduce((s, f) => s + f.lines, 0),
  scriptFiles: scripts.filter((s) => !s.test).length, scriptLines: scripts.filter((s) => !s.test).reduce((n, s) => n + s.lines, 0),
  functions: fnAll.length,
  filesOver: srcFiles.filter((f) => f.lines > LIMITS.file).map((f) => `${f.rel}:${f.lines}`),
  fnOver: fnAll.filter((f) => f.len > LIMITS.fn).length,
  cxOver: fnAll.filter((f) => f.cx > LIMITS.complexity).length,
  cxOver40: fnAll.filter((f) => f.cx > 40).length,
  paramsOver: fnAll.filter((f) => f.params > LIMITS.params).length,
  nonNull: Object.values(findings.nonNull).reduce((s, n) => s + n, 0),
  casts: Object.values(findings.casts).reduce((s, n) => s + n, 0),
  randomInSim: findings.random.filter((r) => r.sim).length,
  randomElsewhere: findings.random.filter((r) => !r.sim).length,
};
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
// Drawing primitives (x, y, w, h, colour, alpha ...) are allowed more positional numbers than the limit.
const DRAWING = /\/(art-|depth|hud|ink-math|motion|theme|backdrop)|\/(render|ui\/art|village|hangar)\.ts|(^|\s)(draw|fill|neon|ink|hatch|art|scanlines|paper|round|material|tone|set|block|addButton|addCoreButton|build|shipPoints|pointSegmentDistSq|circleHitsRect)/i;
const paramsOver = fnAll.filter((f) => f.params > LIMITS.params);
totals.paramsOverNonDrawing = paramsOver.filter((f) => !DRAWING.test(f.at)).length;
const result = { limits: LIMITS, totals, areas: stats, findings: { ...findings, paramsOverNonDrawing: paramsOver.filter((f) => !DRAWING.test(f.at)).map((f) => `${f.at} (${f.params})`), nonNullTop: top(findings.nonNull, 10), castsTop: top(findings.casts, 10), cxTop: fnAll.sort((a, b) => b.cx - a.cx).slice(0, 15), fnTop: [...fnAll].sort((a, b) => b.len - a.len).slice(0, 12) } };

if (process.argv.includes("--json")) { console.log(JSON.stringify(result, null, 1)); process.exit(0); }

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "n/a");
const out = [];
out.push(`# Code audit measurements`, ``, `Generated by scripts/audit/code-audit.mjs. Limits: file ${LIMITS.file} lines, function ${LIMITS.fn} lines, complexity ${LIMITS.complexity}, ${LIMITS.params} parameters.`, ``);
out.push(`Source ${totals.srcFiles} files / ${totals.srcLines} lines; tests ${totals.testFiles} files / ${totals.testLines} lines; scripts and e2e ${totals.scriptFiles} files / ${totals.scriptLines} lines; ${totals.functions} functions parsed.`, ``);
out.push(`| Area | Src lines | Test lines | Test:src | Largest file | Longest fn | Max complexity | Fn > ${LIMITS.fn} | Cx > ${LIMITS.complexity} | Non-null \`!\` | Casts | Files no test imports (lines) |`, `|---|---|---|---|---|---|---|---|---|---|---|---|`);
for (const [k, s] of Object.entries(stats).sort()) out.push(`| ${k} | ${s.srcLines} | ${s.testLines} | ${pct(s.testLines, s.srcLines)} | ${s.maxFile[0].split("/").pop()} ${s.maxFile[1]} | ${s.maxFn[1]} | ${s.maxCx[1]} | ${s.fnOver} | ${s.cxOver} | ${s.nonNull} | ${s.casts} | ${s.untested.length} (${s.untestedLines}) |`);
out.push(``, `## Totals`, ``, "```json", JSON.stringify({ ...totals, filesOver: totals.filesOver.length }, null, 1), "```", ``);
out.push(`## Files over ${LIMITS.file} lines`, ``, ...totals.filesOver.map((x) => `- ${x}`), ``);
out.push(`## Highest complexity`, ``, ...result.findings.cxTop.map((f) => `- ${f.cx}: ${f.at} (${f.len} lines)`), ``);
out.push(`## Longest functions`, ``, ...result.findings.fnTop.map((f) => `- ${f.len}: ${f.at}`), ``);
out.push(`## Non-null assertions, top files`, ``, ...result.findings.nonNullTop.map(([f, n]) => `- ${n}: ${f}`), ``);
out.push(`## Type casts (\`as\`, not \`as const\`/\`as unknown\`), top files`, ``, ...result.findings.castsTop.map(([f, n]) => `- ${n}: ${f}`), ``);
const list = (t, a) => out.push(`## ${t} (${a.length})`, ``, ...a.slice(0, 40).map((x) => `- ${typeof x === "string" ? x : x.at}`), ``);
list("Layering breaks (sim importing render or UI)", findings.layering);
list("Relative imports reaching into packages/ or another game", findings.deepRel);
list("Math.random in sim code", findings.random.filter((r) => r.sim));
list("Math.random outside sim code", findings.random.filter((r) => !r.sim));
list("console.log/debug/info in shipped source", findings.consoleLog);
list("localStorage used directly in a game (outside main.ts)", findings.rawStorage);
list("Files that add more event listeners than they remove", findings.listeners);
list("setInterval", findings.interval);
list("innerHTML assignments", findings.innerHTML);
list("Empty catch blocks with no comment", findings.emptyCatch);
list("Exported functions with no return type", findings.exportNoReturn);
list("Games whose main.ts never calls useSaveBackend", findings.noPortalSave);
out.push(`## Source files no test imports`, ``);
for (const [k, s] of Object.entries(stats).sort()) if (s.untested.length) out.push(`- ${k}: ${s.untested.join(", ")}`);
console.log(out.join("\n"));
