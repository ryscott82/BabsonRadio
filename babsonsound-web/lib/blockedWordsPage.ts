// The Blocked words page. E-board (Directors) pick how strict the filter is and try phrases; only Admins add or remove words.
// The server checks again (setBlockedLevel): a Director's request carries the level and no words.

export type Level = 'crude' | 'explicit'

/** Words typed into a box: one per line or separated by commas, trimmed, lowercase, no blanks, no repeats. */
export function parseWords(text: string): string[] {
  const seen = new Set<string>()
  for (const w of text.split(/[\n,]/)) { const t = w.trim().toLowerCase(); if (t) seen.add(t) }
  return [...seen]
}

/** What a Director sends: the strictness only. No words. */
export function directorBody(level: Level): { level: Level } {
  return { level }
}

/** What an Admin sends: the whole list as edited, and the strictness. */
export function adminBody(text: string, level: Level): { words: string[]; level: Level } {
  return { words: parseWords(text), level }
}

/** How many of the typed words are new (so the page can say "Added 2"). */
export const newWordCount = (saved: string[], typed: string) => parseWords(typed).filter(w => !saved.map(s => s.toLowerCase()).includes(w)).length

/** Only an Admin gets the word list (add and remove); a Director sees the strictness and Try a phrase. */
export const canEditList = (admin: boolean) => admin
