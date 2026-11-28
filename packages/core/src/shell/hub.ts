/**
 * The hub or map shell's progress model: which nodes are open, done or locked, and how far through the map the
 * player is. Pure logic, no drawing. The game draws the map from this.
 *
 * Rule: nodes are played in order. A node is `done` once it has at least one star, `open` if it is the first node
 * or the node before it is done, and `locked` otherwise. A game that wants free choice passes `openAll`.
 */
export interface HubNode {
  id: string;
  /** A group the node belongs to, for example a building or a chapter. */
  group: string;
}

export type HubNodeState = "locked" | "open" | "done";

export interface HubNodeView extends HubNode {
  state: HubNodeState;
  stars: number;
}

export interface HubGroupView {
  group: string;
  done: number;
  total: number;
  complete: boolean;
}

export interface HubView {
  nodes: HubNodeView[];
  groups: HubGroupView[];
  /** The first open node that is not done, or null when the map is finished. */
  next: string | null;
  doneCount: number;
  /** 0 to 1: the share of nodes done. Games use this to drive colour or lighting on the map. */
  fraction: number;
}

export interface HubOptions {
  /** Highest star count a node can have. Default 3. */
  maxStars?: number;
  /** Every node is open from the start. */
  openAll?: boolean;
}

export function hubView(nodes: readonly HubNode[], stars: Readonly<Record<string, number>>, opts: HubOptions = {}): HubView {
  const max = opts.maxStars ?? 3;
  const views: HubNodeView[] = [];
  let previousDone = true;
  let next: string | null = null;
  let doneCount = 0;

  for (const n of nodes) {
    const raw = stars[n.id];
    const s = typeof raw === "number" && Number.isFinite(raw) ? Math.min(max, Math.max(0, Math.floor(raw))) : 0;
    const done = s >= 1;
    let state: HubNodeState;
    if (done) state = "done";
    else if (opts.openAll || previousDone) state = "open";
    else state = "locked";
    if (done) doneCount += 1;
    if (state === "open" && next === null) next = n.id;
    views.push({ ...n, state, stars: s });
    previousDone = done;
  }

  const order: string[] = [];
  const byGroup = new Map<string, { done: number; total: number }>();
  for (const v of views) {
    let g = byGroup.get(v.group);
    if (!g) {
      g = { done: 0, total: 0 };
      byGroup.set(v.group, g);
      order.push(v.group);
    }
    g.total += 1;
    if (v.state === "done") g.done += 1;
  }
  const groups = order.map((group) => {
    const g = byGroup.get(group)!;
    return { group, done: g.done, total: g.total, complete: g.total > 0 && g.done === g.total };
  });

  return { nodes: views, groups, next, doneCount, fraction: nodes.length === 0 ? 0 : doneCount / nodes.length };
}
