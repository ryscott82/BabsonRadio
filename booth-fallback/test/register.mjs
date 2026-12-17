// The shared site code marks some files server-only (a Next.js build rule). In tests, and in the Worker (wrangler alias), that import is empty.
import { register } from 'node:module'
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'server-only' ? { url: 'data:text/javascript,export{}', shortCircuit: true } : n(s, c) }`))
