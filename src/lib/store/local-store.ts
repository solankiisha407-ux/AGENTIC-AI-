// A tiny browser store backed by localStorage, shaped for React's useSyncExternalStore.
// History and settings live here, so the project needs no database.

export interface LocalStore<T> {
  subscribe(listener: () => void): () => void;
  getSnapshot(): T;
  getServerSnapshot(): T;
  set(next: T): void;
}

export function createLocalStore<T>(key: string, fallback: T): LocalStore<T> {
  let value = fallback;
  let loaded = false;
  const listeners = new Set<() => void>();

  const load = () => {
    if (loaded || typeof window === "undefined") return;
    loaded = true;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) value = JSON.parse(raw) as T;
    } catch {
      // Unreadable or blocked storage: keep the fallback.
    }
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      load();
      return value;
    },
    getServerSnapshot() {
      return fallback;
    },
    set(next) {
      loaded = true;
      value = next;
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Storage full or blocked: the value still applies for this session.
      }
      listeners.forEach((listener) => listener());
    },
  };
}
