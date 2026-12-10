import { BY_KEY, readValue } from './adminSettings.ts'

// Developer switches stored in config/siteFeatures (Admin > Expert settings > Developer). Everything here is OFF until an Admin turns it on.

/** Is the podcast RSS feed on? Anything missing or not exactly true means off. */
export const rssFeedOn = (doc: unknown): boolean => readValue(BY_KEY.get('site.rssFeed')!, doc) === true
