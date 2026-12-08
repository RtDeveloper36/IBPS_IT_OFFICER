// Builders for practice/test sets and per-question history
import { db } from '@/db'
import { loadAllExpected, loadAllSeries, isScorable } from './content'
import type { Question } from './types'
import { createSession } from './sessions'
import { router } from '@/router'

export interface QHistory { attempts: number; correct: number; wrong: number; last: 'correct' | 'wrong' | 'skipped' | null }

export async function questionHistory(): Promise<Map<string, QHistory>> {
  const map = new Map<string, QHistory>()
  await db.attempts.each((a) => {
    const h = map.get(a.qid) ?? { attempts: 0, correct: 0, wrong: 0, last: null }
    h.attempts++
    if (a.correct === true) { h.correct++; h.last = 'correct' }
    else if (a.correct === false) { h.wrong++; h.last = 'wrong' }
    else h.last = 'skipped'
    map.set(a.qid, h)
  })
  return map
}

/** Every question in the app: the question bank and all test-series tests. */
export async function allQuestions(): Promise<Question[]> {
  const [bank, series] = await Promise.all([loadAllExpected().catch(() => []), loadAllSeries().catch(() => [])])
  return [...bank, ...series].filter(isScorable)
}

/** Question-bank questions only (used for Quick mix). */
export async function bankQuestions(): Promise<Question[]> {
  return (await loadAllExpected().catch(() => [])).filter(isScorable)
}

export async function startPractice(ids: string[], title: string, source: { kind: string; label: string }) {
  if (!ids.length) return
  const s = await createSession({ kind: 'practice', mode: 'practice', title, questionIds: ids, source })
  router.push(`/practice/${s.id}`)
}

export async function startTimedTest(ids: string[], title: string, minutes: number, source: { kind: string; label: string }, paperId?: string) {
  if (!ids.length) return
  const s = await createSession({ kind: paperId ? 'paper' : 'custom', mode: 'exam', title, questionIds: ids, durationMin: minutes, paperId, source })
  router.push(`/exam/${s.id}`)
}

/** Where to go back to from a test: the Test Series list for a series test, otherwise `fallback`. */
export function paperHome(paperId: string | undefined, fallback: string): string {
  if (paperId?.startsWith('series-')) return `/series#t${paperId.split('-')[1]}`
  if (paperId?.startsWith('pro-')) return `/professional#t${paperId.split('-')[1]}`
  return fallback
}
