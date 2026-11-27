// ledger.js — the mail ledger: what the night office remembers
// between visits. One job: read and write the one save object in
// localStorage. A corrupt or old save quietly becomes a fresh
// ledger — it never crashes the game.

const SAVE_KEY = "nightlamp-courier-save-v1";

export function defaultSave() {
  return {
    version: 1,
    unlocked: 1,        // runs unlocked, 1-based count into RUNS
    stars: {},          // runId -> 0..3
    bestScore: {},      // runId -> number
    deliveriesMade: 0,  // lifetime sacks delivered
    settings: { volume: 0.7, spotlight: true },
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) return defaultSave();
    const fresh = defaultSave();
    return {
      ...fresh,
      ...parsed,
      settings: { ...fresh.settings, ...(parsed.settings || {}) },
      stars: parsed.stars || {},
      bestScore: parsed.bestScore || {},
    };
  } catch {
    return defaultSave();
  }
}

export function storeSave(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Storage full or blocked: the night goes on unrecorded.
  }
}

export function recordRun(save, run, score, stars, deliveries) {
  save.bestScore[run.id] = Math.max(save.bestScore[run.id] || 0, score);
  save.stars[run.id] = Math.max(save.stars[run.id] || 0, stars);
  save.deliveriesMade += deliveries;
  storeSave(save);
  return save;
}
