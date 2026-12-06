import { APP } from '@/config'
import { db, kvSet } from '@/db'

const TABLES = ['attempts', 'sessions', 'review', 'daily', 'bookmarks', 'answerChoices', 'kv'] as const

export async function exportBackup(): Promise<Blob> {
  await kvSet('lastBackup', Date.now()) // first, so a restored copy also knows when it was backed up
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES) data[t] = await (db as any)[t].toArray()
  const payload = { app: APP.storageId, format: 1, exportedAt: new Date().toISOString(), data }
  return new Blob([JSON.stringify(payload)], { type: 'application/json' })
}

export function backupFileName() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${APP.storageId}-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`
}

/** Save or share the backup file. Uses the share sheet on tablets/phones (e.g. Google Drive, WhatsApp). */
export async function saveBackup(): Promise<'shared' | 'downloaded'> {
  const blob = await exportBackup()
  const name = backupFileName()
  const file = new File([blob], name, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean }
  if (nav.canShare?.({ files: [file] }) && /Android|iPad|iPhone/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: `${APP.name} backup` }); return 'shared' } catch { /* fall back to download */ }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'downloaded'
}

export async function readBackup(file: File) {
  const json = JSON.parse(await file.text())
  if (json?.app !== APP.storageId || !json.data) throw new Error(`This is not a ${APP.name} backup file.`)
  const counts: Record<string, number> = {}
  for (const t of TABLES) counts[t] = Array.isArray(json.data[t]) ? json.data[t].length : 0
  return { json, counts, exportedAt: json.exportedAt as string }
}

/** mode "merge" keeps existing data and adds/updates from the file; "replace" wipes first. */
export async function restoreBackup(json: any, mode: 'merge' | 'replace') {
  // Plain copy: the file may have passed through Vue state, and IndexedDB cannot store reactive proxies.
  const data = JSON.parse(JSON.stringify(json.data ?? {}))
  await db.transaction('rw', TABLES.map((t) => (db as any)[t]), async () => {
    for (const t of TABLES) {
      const rows = (data[t] ?? []) as any[]
      const table = (db as any)[t]
      if (mode === 'replace') await table.clear()
      if (t === 'attempts' && mode === 'merge') {
        const clean = rows.map(({ id, ...r }) => r)
        const existing = new Set((await table.toArray()).map((r: any) => `${r.qid}|${r.at}|${r.source}`))
        await table.bulkAdd(clean.filter((r) => !existing.has(`${r.qid}|${r.at}|${r.source}`)))
      } else {
        await table.bulkPut(rows)
      }
    }
  })
}
