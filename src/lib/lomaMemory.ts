// Loma used to save questions and answers in the browser and in a table shared by all
// visitors. That is off (Dec 2026): one visitor's chat must never reach another.
// This removes the copy an earlier visit left in the browser.

const OLD_KEY = 'lvts_loma_learned_v1';

/** Deletes the old saved answers. Never throws: some browsers block storage. */
export function clearOldLomaMemory(storage: Pick<Storage, 'removeItem'> | null): void {
  try {
    storage?.removeItem(OLD_KEY);
  } catch {
    // storage is blocked, so there is nothing saved to remove
  }
}
