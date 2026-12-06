import { APP } from '@/config'
import Dexie, { type Table } from 'dexie'
import type { Attempt, TestSession, ReviewItem, DailyStat, Bookmark, AnswerChoice } from '@/lib/types'

export interface KV { key: string; value: unknown }

export class AppDB extends Dexie {
  attempts!: Table<Attempt, number>
  sessions!: Table<TestSession, string>
  review!: Table<ReviewItem, [string, string]>
  daily!: Table<DailyStat, string>
  bookmarks!: Table<Bookmark, string>
  answerChoices!: Table<AnswerChoice, string>
  kv!: Table<KV, string>

  constructor() {
    super(APP.storageId)
    // Version 1. Add new versions with .upgrade() – never change an existing version.
    this.version(1).stores({
      attempts: '++id, qid, subject, sessionId, day, at, source',
      sessions: 'id, kind, status, paperId, updatedAt, startedAt',
      review: '[list+qid], list, qid, subject, dueAt, status',
      daily: 'day',
      bookmarks: 'qid, at',
      answerChoices: 'qid',
      kv: 'key',
    })
  }
}

export const db = new AppDB()

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key)
  return row ? (row.value as T) : fallback
}

export async function kvSet(key: string, value: unknown) {
  await db.kv.put({ key, value })
}

/** Ask the browser not to evict our data. Returns true when storage is protected. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export async function storageStatus() {
  let persisted = false
  let usage = 0
  let quota = 0
  try {
    persisted = (await navigator.storage?.persisted?.()) ?? false
    const est = await navigator.storage?.estimate?.()
    usage = est?.usage ?? 0
    quota = est?.quota ?? 0
  } catch { /* ignore */ }
  return { persisted, usage, quota }
}
