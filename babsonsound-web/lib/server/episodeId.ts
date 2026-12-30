import 'server-only'
import { FieldPath, type Firestore } from 'firebase-admin/firestore'
import { SHORT_LEN } from '../episodeLink'
import { isEpisodeId } from '../episodePlayer'

/** The full episode id for a full or short id (lib/episodeLink.ts), or '' when there is none (or a short id matches more than one). */
export async function resolveEpisodeId(db: Firestore, raw: string): Promise<string> {
  if (!isEpisodeId(raw)) return ''
  const col = db.collection('episodes')
  if ((await col.doc(raw).get()).exists) return raw
  if (raw.length !== SHORT_LEN) return ''
  const hit = await col.where(FieldPath.documentId(), '>=', raw).where(FieldPath.documentId(), '<', `${raw}\uf8ff`).limit(2).get()
  return hit.size === 1 ? hit.docs[0].id : ''
}
