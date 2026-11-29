// Shared by verify.mjs (clean checkout of HEAD) and session.mjs (one worktree per session).
// A worktree has no node_modules, and the root node_modules links each workspace package (core, games) back to the
// SHARED tree. Here every non-workspace entry is junctioned to the shared store and every workspace entry is
// re-pointed at the same package inside the worktree, so the worktree sees only its own code.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, rmdirSync, symlinkSync, unlinkSync } from "node:fs";
import { join, sep } from "node:path";

export function linkNodeModules(root, dir) {
  const nm = join(dir, "node_modules");
  mkdirSync(nm, { recursive: true });
  const rootReal = realpathSync(root);
  const ws = [join(rootReal, "games") + sep, join(rootReal, "packages") + sep];
  const link = (from, to) => {
    for (const name of readdirSync(from)) {
      const src = join(from, name);
      if (name.startsWith("@") && lstatSync(src).isDirectory() && !lstatSync(src).isSymbolicLink()) {
        mkdirSync(join(to, name), { recursive: true });
        link(src, join(to, name));
        continue;
      }
      let real;
      try {
        real = realpathSync(src);
      } catch {
        continue;
      }
      if (!lstatSync(real).isDirectory()) continue;
      const inWs = ws.find((w) => real.startsWith(w));
      const target = inWs ? join(dir, real.slice(rootReal.length + 1)) : real;
      if (existsSync(target) && !existsSync(join(to, name))) symlinkSync(target, join(to, name), "junction");
    }
  };
  link(join(root, "node_modules"), nm);
}

/** `git worktree add` plus linked node_modules. `branch` makes a new branch from `ref`; without it the checkout is detached. */
export function createWorktree(root, dir, ref = "HEAD", branch = null) {
  const args = branch ? ["worktree", "add", "-b", branch, dir, ref] : ["worktree", "add", "--detach", "--force", dir, ref];
  execFileSync("git", args, { cwd: root, stdio: "pipe" });
  linkNodeModules(root, dir);
  return dir;
}

/** Remove only the junctions we made (never their targets, which are the shared node_modules), then the empty folders. */
function unlinkNodeModules(dir) {
  const nm = join(dir, "node_modules");
  if (!existsSync(nm)) return;
  const drop = (p) => {
    try {
      rmdirSync(p); // a junction is removed as a link; a real folder only if empty
    } catch {
      try {
        unlinkSync(p);
      } catch {
        /* leave it */
      }
    }
  };
  for (const name of readdirSync(nm)) {
    const p = join(nm, name);
    if (name.startsWith("@") && !lstatSync(p).isSymbolicLink() && lstatSync(p).isDirectory()) {
      for (const sub of readdirSync(p)) drop(join(p, sub));
    }
    drop(p);
  }
  drop(nm);
}

export function removeWorktree(root, dir) {
  unlinkNodeModules(dir);
  try {
    execFileSync("git", ["worktree", "remove", "--force", dir], { cwd: root, stdio: "pipe" });
  } catch {
    /* left for `git worktree prune` */
  }
  try {
    rmdirSync(dir); // only if empty
  } catch {
    /* not empty or already gone */
  }
}
