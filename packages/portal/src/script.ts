const loading = new Map<string, Promise<void>>();

/**
 * Inject a portal SDK script once. Rejects if it fails to load. A second call
 * with the same `id` waits for the first script instead of resolving early.
 */
export function loadScript(src: string, id?: string): Promise<void> {
  if (id) {
    const pending = loading.get(id);
    if (pending) return pending;
  }
  const promise = new Promise<void>((resolve, reject) => {
    if (id && document.getElementById(id)) {
      resolve();
      return;
    }
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    if (id) el.id = id;
    el.onload = () => resolve();
    el.onerror = () => {
      el.remove();
      reject(new Error(`Failed to load ${src}`));
    };
    document.head.appendChild(el);
  });
  if (id) {
    loading.set(id, promise);
    // A failed load can be retried.
    promise.catch(() => loading.delete(id));
  }
  return promise;
}

/** Resolve with `value` after `ms`, so a silent SDK can never hang the game. */
export function timeout<T>(ms: number, value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

/** Resolve with `fallback` if `p` has not settled after `ms`. The timer is cleared either way. */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}
