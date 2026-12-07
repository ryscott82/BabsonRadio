// Notes and notices for the e-board: shaping and who may remove one. Pure.
import { asLevel, can } from './portals.ts'

export interface StaffNote { id: string; text: string; important: boolean; byUid: string; byName: string; byLevel: string; at: number }

export function shapeNote(id: string, d: Record<string, unknown>): StaffNote {
  const at = d.at as { toMillis?: () => number } | number | undefined
  return {
    id, text: String(d.text ?? '').slice(0, 1000), important: d.important === true, byUid: String(d.byUid ?? ''), byName: String(d.byName ?? 'Staff'),
    byLevel: asLevel(d.byLevel), at: typeof at === 'number' ? at : at?.toMillis?.() ?? 0,
  }
}
/** The writer can remove their own note; BabsonARTS and Admins can remove any. */
export const canDeleteNote = (level: unknown, byUid: string, myUid: string) => byUid === myUid || can(level, 'grantStaff')
/** The notes the overview shows at the top: important ones from the last 14 days, newest first. */
export const importantNotes = (notes: StaffNote[], now: number) => notes.filter(n => n.important && now - n.at < 14 * 86_400_000).sort((a, b) => b.at - a.at)
