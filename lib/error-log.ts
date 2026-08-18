const STORAGE_KEY = "la-lista-error-log";
const MAX_ENTRIES = 40;

export type ClientErrorEntry = {
  at: string;
  message: string;
  source?: string;
};

export function recordClientError(error: unknown, source = "app") {
  if (typeof window === "undefined") return;
  const entry: ClientErrorEntry = {
    at: new Date().toISOString(),
    message: error instanceof Error ? error.message : String(error),
    source,
  };
  try {
    const current = readErrorLog();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...current, entry].slice(-MAX_ENTRIES)));
  } catch {
    // El registro es auxiliar: nunca debe impedir usar la aplicación.
  }
}

export function readErrorLog(): ClientErrorEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed as ClientErrorEntry[] : [];
  } catch {
    return [];
  }
}

export function clearErrorLog() {
  if (typeof window !== "undefined") window.localStorage.removeItem(STORAGE_KEY);
}
