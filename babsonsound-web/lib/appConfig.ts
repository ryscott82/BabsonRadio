import { BY_KEY, readValue } from './adminSettings.ts'
import { APP_FEATURES, APP_LIBRARY_CATEGORIES, APP_MEMBERS_SECTIONS, APP_ROWS, APP_TABS } from './appConfigRows.ts'

// Builds the reply of GET /api/app/config from the stored document (config/appConfig). Pure. Every value goes through the settings table,
// so a bad save can never reach an app: unknown keys are dropped and numbers are clamped (a bad value falls back to its default).

export interface AppConfigReply {
  schema: 1
  rev: number
  update: { minVersion: number; recommendedVersion: number; message: string; storeUrl: string }
  maintenance: { on: boolean; message: string }
  tabs: { id: string; visible: boolean }[]
  features: Record<string, boolean | string>
  limits: { listenRefreshSec: number; nowPlayingPollSec: number; searchMinChars: number }
  text: Record<'liveBanner' | 'emptySchedule' | 'quietHoursNotice' | 'supportEmail', string>
  library: { categories: { id: string; visible: boolean }[] }
  members: { sections: { id: string; visible: boolean }[] }
  links: Record<'privacy' | 'terms' | 'deleteAccount' | 'support', string>
}

const v = (key: string, doc: unknown) => readValue(BY_KEY.get(key)!, doc)
const b = (key: string, doc: unknown) => v(key, doc) === true
const n = (key: string, doc: unknown) => Number(v(key, doc))
const s = (key: string, doc: unknown) => String(v(key, doc))

export function buildAppConfig(doc: unknown): AppConfigReply {
  const rev = Number((doc as { rev?: unknown } | null | undefined)?.rev)
  const feats: Record<string, boolean | string> = {}
  for (const [k] of APP_FEATURES) feats[k] = b(`app.feature.${k}`, doc)
  feats.eqMode = s('app.feature.eqMode', doc)
  return {
    schema: 1,
    rev: Number.isInteger(rev) && rev >= 0 ? rev : 0,
    update: { minVersion: n('app.update.minVersion', doc), recommendedVersion: n('app.update.recommendedVersion', doc), message: s('app.update.message', doc), storeUrl: s('app.update.storeUrl', doc) },
    maintenance: { on: b('app.maintenance.on', doc), message: s('app.maintenance.message', doc) },
    tabs: [{ id: 'live', visible: true }, ...APP_TABS.map(id => ({ id, visible: b(`app.tab.${id}`, doc) }))],
    features: feats,
    limits: { listenRefreshSec: n('app.limits.listenRefreshSec', doc), nowPlayingPollSec: n('app.limits.nowPlayingPollSec', doc), searchMinChars: n('app.limits.searchMinChars', doc) },
    text: { liveBanner: s('app.text.liveBanner', doc), emptySchedule: s('app.text.emptySchedule', doc), quietHoursNotice: s('app.text.quietHoursNotice', doc), supportEmail: s('app.text.supportEmail', doc) },
    library: { categories: APP_LIBRARY_CATEGORIES.map(id => ({ id, visible: b(`app.library.${id}`, doc) })) },
    members: { sections: APP_MEMBERS_SECTIONS.map(id => ({ id, visible: b(`app.members.${id}`, doc) })) },
    links: { privacy: s('app.links.privacy', doc), terms: s('app.links.terms', doc), deleteAccount: s('app.links.deleteAccount', doc), support: s('app.links.support', doc) },
  }
}

export const APP_ROW_KEYS = APP_ROWS.map(r => r.key)
