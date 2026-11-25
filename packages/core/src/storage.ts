/**
 * Save data that never crashes the game.
 *
 * Portals require games to work in incognito and with storage blocked, where
 * localStorage can be missing or throw. Every access is wrapped, and the game
 * falls back to in-memory storage for the session.
 */
/**
 * The part of the Web Storage API save data needs. localStorage fits, and so
 * do portal save modules with the same shape (CrazyGames' `SDK.data`).
 */
export type SaveBackend = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export class SafeStorage {
  private memory = new Map<string, string>();
  private backend: SaveBackend | null;

  constructor(
    private readonly namespace: string,
    backend?: SaveBackend | null,
  ) {
    this.backend = backend === undefined ? detectLocalStorage() : backend;
  }

  /** True when saves will survive a page reload. */
  get persistent(): boolean {
    return this.backend !== null;
  }

  /**
   * Read a saved value. Returns `fallback` when nothing is saved, the text is
   * not valid JSON, or the value has a different basic type than `fallback`
   * (for example `null` or a number where an object is expected), so corrupt
   * saves can never reach the game as the wrong shape.
   */
  get<T>(key: string, fallback: T): T {
    const raw = this.readRaw(this.key(key));
    if (raw === null) return fallback;
    try {
      const value: unknown = JSON.parse(raw);
      return sameKind(value, fallback) ? (value as T) : fallback;
    } catch {
      return fallback;
    }
  }

  set<T>(key: string, value: T): void {
    const k = this.key(key);
    try {
      const raw = JSON.stringify(value);
      if (raw === undefined) return;
      this.memory.set(k, raw);
      this.backend?.setItem(k, raw);
    } catch {
      // Unserialisable value, quota exceeded or storage blocked: keep what is in memory.
    }
  }

  /**
   * Switch to another backend (a portal save module). Values written so far
   * are copied across unless the new backend already holds one for that key,
   * so the same SafeStorage object (and anything holding it, such as the
   * audio settings) keeps working.
   */
  useBackend(backend: SaveBackend | null): void {
    this.backend = backend;
    if (!backend) return;
    for (const [k, raw] of this.memory) {
      try {
        if (backend.getItem(k) == null) backend.setItem(k, raw);
      } catch {
        // Keep the in-memory copy.
      }
    }
  }

  remove(key: string): void {
    const k = this.key(key);
    this.memory.delete(k);
    try {
      this.backend?.removeItem(k);
    } catch {
      // Ignore.
    }
  }

  private key(key: string): string {
    return `${this.namespace}:${key}`;
  }

  /** Memory first: it holds the latest value written this session, even if the backend refused it. */
  private readRaw(k: string): string | null {
    const mine = this.memory.get(k);
    if (mine !== undefined) return mine;
    try {
      const v = this.backend?.getItem(k);
      if (v !== null && v !== undefined) return v;
    } catch {
      // Storage blocked.
    }
    return null;
  }
}

function sameKind(value: unknown, fallback: unknown): boolean {
  if (value === null || value === undefined) return fallback === null || fallback === undefined;
  if (fallback === null || fallback === undefined) return true;
  if (Array.isArray(value) !== Array.isArray(fallback)) return false;
  return typeof value === typeof fallback;
}

function detectLocalStorage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const probe = "__bg_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}
