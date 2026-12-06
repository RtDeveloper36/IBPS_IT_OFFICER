/**
 * Image packs: many WebP images stored in one file (optional: only needed for questions that are pictures).
 * Layout: [u32 little-endian header length][header JSON][image bytes...].
 * Keeping images in packs keeps the deploy small (Cloudflare drag-and-drop allows 1,000 files)
 * and lets the service worker cache a whole paper or topic in one go.
 */
const BASE = '/content/'
const MAX_PACKS = 6

interface Entry { k?: string; o: number; l: number; w: number; h: number }
interface Pack { type: string; entries: Entry[]; byKey: Map<string, number>; data: Uint8Array<ArrayBuffer>; urls: Map<number, string> }

const packs = new Map<string, Promise<Pack>>()

async function fetchPack(path: string): Promise<Pack> {
  const res = await fetch(BASE + path)
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`)
  const buf: Uint8Array<ArrayBuffer> = new Uint8Array(await res.arrayBuffer())
  const hlen = new DataView(buf.buffer, buf.byteOffset, 4).getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + hlen)))
  const entries: Entry[] = header.entries
  return {
    type: header.type ?? 'image/webp', entries, data: buf.subarray(4 + hlen),
    byKey: new Map(entries.map((e, i) => [e.k ?? String(i), i])), urls: new Map(),
  }
}

export function loadPack(path: string): Promise<Pack> {
  let p = packs.get(path)
  if (p) {
    packs.delete(path) // refresh its place in the LRU order
    packs.set(path, p)
    return p
  }
  p = fetchPack(path)
  packs.set(path, p)
  p.catch(() => packs.delete(path))
  while (packs.size > MAX_PACKS) {
    const [oldest, old] = packs.entries().next().value as [string, Promise<Pack>]
    packs.delete(oldest)
    old.then((pk) => { for (const u of pk.urls.values()) URL.revokeObjectURL(u) }).catch(() => {})
  }
  return p
}

/** "img/2026.ab12.pack#013" → pack path + key; "notes/t.pack@4" → pack path + index. */
export function parseRef(ref: string): { path: string; key: string } {
  const i = ref.search(/[#@]/)
  return i < 0 ? { path: ref, key: '0' } : { path: ref.slice(0, i), key: ref.slice(i + 1) }
}

export async function imageUrl(ref: string): Promise<string> {
  const { path, key } = parseRef(ref)
  const pk = await loadPack(path)
  const i = pk.byKey.get(key)
  if (i === undefined) throw new Error(`Image ${key} not found in ${path}`)
  let url = pk.urls.get(i)
  if (!url) {
    const e = pk.entries[i]
    url = URL.createObjectURL(new Blob([pk.data.subarray(e.o, e.o + e.l)], { type: pk.type }))
    pk.urls.set(i, url)
  }
  return url
}

/** Download pack files so they are in the offline cache (the service worker stores them). */
export async function prefetchPacks(paths: string[], onProgress?: (done: number, total: number) => void) {
  const todo = [...paths]
  const total = todo.length
  let done = 0
  const worker = async () => {
    while (todo.length) {
      const p = todo.pop()!
      try { await fetch(BASE + p) } catch { /* offline: try again later */ }
      done++
      onProgress?.(done, total)
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
}
