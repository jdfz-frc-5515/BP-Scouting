const QUEUE_KEY = "bp:retryQueue";
const QUEUE_EVENT = "bp:retryQueue:change";

export type RetryItem = {
  id: string;
  kind: "match" | "pit" | "superNote";
  label: string;
  payload: Record<string, unknown>;
  queuedAt: number;
  attempts: number;
  lastError?: string;
};

function emitQueueChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(QUEUE_EVENT));
  }
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function saveDraft<T>(key: string, data: T): void {
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ data, savedAt: Date.now() }),
    );
  } catch {
    // Ignore quota or restricted-storage errors so scouting forms keep working.
  }
}

export function loadDraft<T>(key: string): { data: T; savedAt: number } | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "data" in parsed &&
      "savedAt" in parsed &&
      typeof (parsed as { savedAt: unknown }).savedAt === "number"
    ) {
      return parsed as { data: T; savedAt: number };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore restricted-storage errors.
  }
}

export function getRetryQueue(): RetryItem[] {
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RetryItem =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as RetryItem).id === "string" &&
        ((item as RetryItem).kind === "match" ||
          (item as RetryItem).kind === "pit" ||
          (item as RetryItem).kind === "superNote") &&
        typeof (item as RetryItem).label === "string" &&
        typeof (item as RetryItem).payload === "object" &&
        (item as RetryItem).payload !== null &&
        typeof (item as RetryItem).queuedAt === "number" &&
        typeof (item as RetryItem).attempts === "number",
    );
  } catch {
    return [];
  }
}

function writeRetryQueue(items: RetryItem[]): void {
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    emitQueueChange();
  } catch {
    // Ignore quota or restricted-storage errors.
  }
}

export function enqueueRetry(
  item: Omit<RetryItem, "id" | "queuedAt" | "attempts">,
): RetryItem {
  const entry: RetryItem = {
    ...item,
    id: makeId(),
    queuedAt: Date.now(),
    attempts: 0,
  };
  writeRetryQueue([...getRetryQueue(), entry]);
  return entry;
}

export function removeRetryItem(id: string): void {
  const current = getRetryQueue();
  const next = current.filter((item) => item.id !== id);
  if (next.length !== current.length) writeRetryQueue(next);
}

export function updateRetryItem(id: string, patch: Partial<RetryItem>): void {
  const next = getRetryQueue().map((item) =>
    item.id === id ? { ...item, ...patch, id: item.id } : item,
  );
  writeRetryQueue(next);
}

export function subscribeRetryQueue(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === QUEUE_KEY || event.key === null) listener();
  };
  window.addEventListener(QUEUE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(QUEUE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
