import { parseRef, prefetchPacks } from '@/lib/packs'
import type { ExpectedIndex, Manifest, Question, SeriesIndex, Subject } from './types'
import { db } from '@/db'

const BASE = '/content/'
let manifestP: Promise<Manifest> | null = null
let subjectsP: Promise<Subject[]> | null = null
const qIndex = new Map<string, Question>()

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path)
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`)
  return res.json() as Promise<T>
}

export function loadManifest(): Promise<Manifest> {
  if (!manifestP) manifestP = getJSON<Manifest>('manifest.json').catch((e) => { manifestP = null; throw e })
  return manifestP
}

export function loadSubjects(): Promise<Subject[]> {
  if (!subjectsP) subjectsP = getJSON<Subject[]>('subjects.json').catch((e) => { subjectsP = null; throw e })
  return subjectsP
}

// ---- Question bank: subject-wise questions, one file per subject (content/bank). Internally called 'expected'.
let expIndexP: Promise<ExpectedIndex> | null = null
const expP = new Map<string, Promise<Question[]>>()
export function loadExpectedIndex(): Promise<ExpectedIndex> {
  if (!expIndexP) expIndexP = getJSON<ExpectedIndex>('bank/index.json').catch((e) => { expIndexP = null; throw e })
  return expIndexP
}
export async function loadExpected(subject: string): Promise<Question[]> {
  let p = expP.get(subject)
  if (!p) {
    p = loadExpectedIndex().then(async (idx) => {
      const meta = idx.subjects.find((x) => x.subject === subject)
      if (!meta) return []
      const data = await getJSON<{ questions: Question[] }>(`bank/${meta.file}`)
      for (const q of data.questions) qIndex.set(q.id, q)
      return data.questions
    }).catch((e) => { expP.delete(subject); throw e })
    expP.set(subject, p)
  }
  return p
}
export async function loadAllExpected(): Promise<Question[]> {
  const idx = await loadExpectedIndex()
  return (await Promise.all(idx.subjects.map((s) => loadExpected(s.subject)))).flat()
}
/** exp-<subject>-NNN → subject id */
export function expectedSubject(qid: string): string | null {
  const m = /^exp-(.+)-\d+$/.exec(qid)
  return m ? m[1] : null
}

// ---- Test series: full tests from the test consoles, one file per test (content/series)
let seriesIndexP: Promise<SeriesIndex> | null = null
const seriesP = new Map<number, Promise<Question[]>>()
export function loadSeriesIndex(): Promise<SeriesIndex> {
  if (!seriesIndexP) seriesIndexP = getJSON<SeriesIndex>('series/index.json').catch((e) => { seriesIndexP = null; throw e })
  return seriesIndexP
}
export async function loadSeriesTest(test: number): Promise<Question[]> {
  let p = seriesP.get(test)
  if (!p) {
    p = loadSeriesIndex().then(async (idx) => {
      const meta = idx.tests.find((x) => x.test === test)
      if (!meta) return []
      const data = await getJSON<{ questions: Question[] }>(`series/${meta.file}`)
      for (const q of data.questions) qIndex.set(q.id, q)
      return data.questions
    }).catch((e) => { seriesP.delete(test); throw e })
    seriesP.set(test, p)
  }
  return p
}
export async function loadAllSeries(): Promise<Question[]> {
  const idx = await loadSeriesIndex()
  return (await Promise.all(idx.tests.map((t) => loadSeriesTest(t.test)))).flat()
}
/** ts-NNN-NNN → test number */
export function seriesTest(qid: string): number | null {
  const m = /^ts-(\d+)-\d+$/.exec(qid)
  return m ? Number(m[1]) : null
}

export async function getQuestions(ids: string[]): Promise<Question[]> {
  const subjects = [...new Set(ids.map(expectedSubject).filter(Boolean) as string[])]
  const tests = [...new Set(ids.map(seriesTest).filter((x) => x !== null) as number[])]
  await Promise.all([...subjects.map(loadExpected), ...tests.map(loadSeriesTest)])
  return ids.map((id) => qIndex.get(id)).filter(Boolean) as Question[]
}

/** Short label for a question: 'Test 3 · Q12' or 'Question bank · Q12'. */
export function qLabel(q: Question): string {
  if (q.series) return `Test ${q.series.test} · Q${q.n}`
  return `Question bank · Q${q.n}`
}

export function cachedQuestion(id: string): Question | undefined {
  return qIndex.get(id)
}

/** The answer used for scoring, honouring the student's choice on disputed answers. */
let overrides: Map<string, 'key' | 'checked' | 'remove'> | null = null
export async function loadOverrides() {
  const rows = await db.answerChoices.toArray()
  overrides = new Map(rows.map((r) => [r.qid, r.choice]))
  return overrides
}
export function setOverrideCache(qid: string, choice: 'key' | 'checked' | 'remove' | null) {
  if (!overrides) overrides = new Map()
  if (choice) overrides.set(qid, choice)
  else overrides.delete(qid)
}
export function effectiveAnswer(q: Question): string | null {
  const o = overrides?.get(q.id)
  if (o === 'key') return q.key
  if (o === 'checked') return q.verification.checkedAnswer ?? q.key
  return q.answer
}
export function isRemoved(q: Question): boolean {
  return overrides?.get(q.id) === 'remove'
}
export function isScorable(q: Question): boolean {
  return !q.excluded && !isRemoved(q)
}
/** Answers a student should look at: disputed, not confirmed, or worked out without a key and not
 *  certain. High-confidence answers for papers without a key are trusted. */
export function needsReview(q: Question): boolean {
  const s = q.verification.status
  if (overrides?.has(q.id) || q.excluded) return false
  if (s === 'no-key') return q.verification.confidence !== 'high'
  return s === 'disputed' || s === 'unverified'
}

export function optionLabel(q: Question, key: string | null): string {
  if (!key) return '—'
  const i = Number(key) - 1
  return q.labels[i] ?? key
}

/** Download every question file (and question images) so the app works offline. */
export async function downloadAllForOffline(onProgress?: (done: number, total: number) => void) {
  const packs = new Set<string>()
  const qs = [...(await loadAllExpected().catch(() => [])), ...(await loadAllSeries().catch(() => []))]
  for (const q of qs) if (q.image) packs.add(parseRef(q.image).path)
  await prefetchPacks([...packs], onProgress)
  return qs.length
}
