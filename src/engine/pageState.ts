const PAGE_STATE_STORAGE_KEY = 'tradeforge_page_state_v1';

type PageStateMap = Record<string, Record<string, unknown>>;

function readAllPageState(): PageStateMap {
  try {
    const raw = localStorage.getItem(PAGE_STATE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PageStateMap) : {};
  } catch {
    return {};
  }
}

export function loadPageState<T extends Record<string, unknown>>(
  pageId: string,
  fallback: T
): T {
  const all = readAllPageState();
  const saved = all[pageId];
  if (!saved || typeof saved !== 'object') {
    return fallback;
  }
  return { ...fallback, ...(saved as Partial<T>) };
}

export function savePageState<T extends Record<string, unknown>>(
  pageId: string,
  patch: Partial<T>
): void {
  try {
    const all = readAllPageState();
    const prev = all[pageId] && typeof all[pageId] === 'object' ? all[pageId] : {};
    all[pageId] = { ...prev, ...patch };
    localStorage.setItem(PAGE_STATE_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}

export function clearPageState(pageId?: string): void {
  try {
    if (!pageId) {
      localStorage.removeItem(PAGE_STATE_STORAGE_KEY);
      return;
    }
    const all = readAllPageState();
    delete all[pageId];
    localStorage.setItem(PAGE_STATE_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage errors
  }
}

export { PAGE_STATE_STORAGE_KEY };
