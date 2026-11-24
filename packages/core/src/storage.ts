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
  private readonly backend: SaveBackend | null;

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

  get<T>(key: string, fallback: T): T {
    const raw = this.readRaw(this.key(key));
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  set<T>(key: string, value: T): void {
    const raw = JSON.stringify(value);
    const k = this.key(key);
    this.memory.set(k, raw);
    try {
      this.backend?.setItem(k, raw);
    } catch {
      // Quota exceeded or storage blocked: keep the in-memory copy.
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

  private readRaw(k: string): string | null {
    try {
      const v = this.backend?.getItem(k);
      if (v !== null && v !== undefined) return v;
    } catch {
      // Fall through to memory.
    }
    return this.memory.get(k) ?? null;
  }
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
