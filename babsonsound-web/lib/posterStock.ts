// Stock photos for the poster maker: pictures in public/poster-kit/stock listed in photos.json, see loadStockPhotos.

export interface StockPhoto { id: string; label: string; src: string; category: string; credit?: string }

/** The photos in public/poster-kit/stock/photos.json: a list of { id, label, file, category, credit? }. Empty when the file is missing. */
export async function loadStockPhotos(base = '/poster-kit/stock/'): Promise<StockPhoto[]> {
  try {
    const r = await fetch(base + 'photos.json', { cache: 'no-cache' })
    if (!r.ok) return []
    const list = (await r.json()) as { id: string; label: string; file: string; category?: string; credit?: string }[]
    return list.filter(p => p && p.id && p.file).map(p => ({ id: String(p.id), label: String(p.label ?? p.id), src: base + p.file, category: String(p.category ?? 'Photos'), credit: p.credit }))
  } catch { return [] }
}
