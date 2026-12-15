import type { RawDef } from './adminSettings.ts'

// The rows behind GET /api/app/config (see lib/appConfig.ts), kept apart so lib/adminSettings.ts can list them without a loop.
// Stored in config/appConfig. Admin > Expert settings shows them like every other setting.
// Kill switches (update.minVersion, maintenance.on) are the only keys that can block an app. Everything else only hides or retunes.

const bool = (key: string, label: string, path: string[], level: 2 | 3 = 3, def = true): RawDef =>
  ({ key, label, store: 'app', path, kind: 'bool', default: def, level })
const text = (key: string, label: string, path: string[], def: string, level: 2 | 3 = 2): RawDef =>
  ({ key, label, store: 'app', path, kind: 'text', default: def, level })
const int = (key: string, label: string, path: string[], min: number, max: number, def: number): RawDef =>
  ({ key, label, store: 'app', path, kind: 'int', min, max, default: def, level: 3 })

/** Tabs the phone apps may hide. Live is always shown. */
export const APP_TABS = ['schedule', 'library', 'members', 'profile'] as const
export const APP_LIBRARY_CATEGORIES = ['news', 'talk', 'music', 'interview', 'podcast'] as const
export const APP_MEMBERS_SECTIONS = ['book', 'slots', 'training', 'host', 'events'] as const
/** Feature switches in the apps. `eqMode` is a choice, the rest are on/off. */
export const APP_FEATURES = [
  ['reactions', 'Reaction keys'], ['rateSong', 'Rate the song'], ['rateShow', 'Rate the show'], ['library', 'Library tab'],
  ['studioBooking', 'Studio booking'], ['slotRequests', 'Show requests'], ['contactSuggestions', 'Contact friend suggestions'],
  ['invisibleMode', 'Invisible mode'], ['instagram', 'Instagram handle'], ['phone', 'Phone number'], ['volumeBoost', 'Volume boost'], ['reminders', 'Show reminders'], ['roomLive', 'New Live room look (bookshelf column)'],
] as const

export const APP_ROWS: readonly RawDef[] = [
  int('app.update.minVersion', 'Apps: oldest build allowed (older builds see "Update needed")', ['update', 'minVersion'], 0, 100000, 0),
  int('app.update.recommendedVersion', 'Apps: newest build to suggest (older builds see a daily banner)', ['update', 'recommendedVersion'], 0, 100000, 0),
  text('app.update.message', 'Apps: update message (blank = standard)', ['update', 'message'], ''),
  text('app.update.storeUrl', 'Apps: store link for the update button', ['update', 'storeUrl'], ''),
  bool('app.maintenance.on', 'Apps: maintenance screen on (blocks the apps)', ['maintenance', 'on'], 3, false),
  text('app.maintenance.message', 'Apps: maintenance message (blank = standard)', ['maintenance', 'message'], ''),
  ...APP_TABS.map(t => bool(`app.tab.${t}`, `Apps: show the ${t} tab`, ['tabs', t])),
  ...APP_FEATURES.map(([k, label]) => bool(`app.feature.${k}`, `Apps: ${label.toLowerCase()}`, ['features', k])),
  { key: 'app.feature.eqMode', label: 'Apps: equalizer (spectrum = real, animated = a fixed pattern)', store: 'app', path: ['features', 'eqMode'], kind: 'enum', options: ['spectrum', 'animated'], default: 'spectrum', level: 3 },
  int('app.limits.listenRefreshSec', 'Apps: seconds between listening check-ins (never above what the server says)', ['limits', 'listenRefreshSec'], 120, 3600, 720),
  int('app.limits.nowPlayingPollSec', 'Apps: seconds between now-playing checks', ['limits', 'nowPlayingPollSec'], 10, 300, 30),
  int('app.limits.searchMinChars', 'Apps: letters before search starts', ['limits', 'searchMinChars'], 1, 5, 2),
  text('app.text.liveBanner', 'Apps: banner on the Live page (blank = none)', ['text', 'liveBanner'], ''),
  text('app.text.emptySchedule', 'Apps: message for a day with no shows', ['text', 'emptySchedule'], 'Nothing scheduled. Music is playing.'),
  text('app.text.quietHoursNotice', 'Apps: quiet hours notice', ['text', 'quietHoursNotice'], 'The studio has quiet hours at this time. You can still book it.'),
  text('app.text.supportEmail', 'Apps: support email', ['text', 'supportEmail'], 'radio@babson.edu'),
  ...APP_LIBRARY_CATEGORIES.map(c => bool(`app.library.${c}`, `Apps: library category ${c}`, ['library', c])),
  ...APP_MEMBERS_SECTIONS.map(s => bool(`app.members.${s}`, `Apps: Members section ${s}`, ['members', s])),
  text('app.links.privacy', 'Apps: privacy policy link', ['links', 'privacy'], 'https://babsonradio.com/privacy'),
  text('app.links.terms', 'Apps: terms link', ['links', 'terms'], 'https://babsonradio.com/terms'),
  text('app.links.deleteAccount', 'Apps: delete account link', ['links', 'deleteAccount'], 'https://babsonradio.com/delete-account'),
  text('app.links.support', 'Apps: support link', ['links', 'support'], 'https://babsonradio.com/support'),
]
