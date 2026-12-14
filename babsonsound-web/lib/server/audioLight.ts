import 'server-only'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { cleanAudioLight, type AudioLight } from '../audioLight'

// config/audioLight: the EQ, overdrive and club-light tuning every listener's browser uses (Admin > Audio and lighting).
const ref = (db: Firestore) => db.collection('config').doc('audioLight')

export async function readAudioLight(db: Firestore): Promise<AudioLight> {
  const snap = await ref(db).get()
  return cleanAudioLight(snap.exists ? snap.data() : null)
}

export async function saveAudioLight(db: Firestore, raw: unknown, by: string): Promise<AudioLight> {
  const v = cleanAudioLight(raw)
  await ref(db).set({ ...v, updatedAt: FieldValue.serverTimestamp(), updatedBy: by })
  return v
}
