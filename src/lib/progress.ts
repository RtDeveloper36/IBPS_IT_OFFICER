import { db, kvGet } from '@/db'
import type { Attempt, DailyStat, Question, ReviewItem, ReviewList, TestSession } from './types'
import { addDays, dayKey, startOfDay } from './dates'
import { countedAnswer, outcomeOf } from './scoring'
import { getQuestions } from './content'

export const DEFAULT_INTERVALS = [1, 3, 7, 15, 30]

export async function intervals(): Promise<number[]> {
  return kvGet<number[]>('leitnerIntervals', DEFAULT_INTERVALS)
}

async function bumpDaily(patch: Partial<Omit<DailyStat, 'day'>>, day = dayKey()) {
  await db.transaction('rw', db.daily, async () => {
    const cur = (await db.daily.get(day)) ?? { day, questions: 0, correct: 0, wrong: 0, seconds: 0, tests: 0, reviews: 0 }
    for (const [k, v] of Object.entries(patch)) (cur as any)[k] = ((cur as any)[k] ?? 0) + (v as number)
    await db.daily.put(cur)
  })
}

export async function addStudySeconds(sec: number) {
  if (sec > 0) await bumpDaily({ seconds: sec })
}

/** Put a question into the error or skip list (or reset it to box 0 if it is already there). */
export async function addToList(list: ReviewList, q: Question, result: 'wrong' | 'skipped') {
  const now = Date.now()
  const due = addDays(startOfDay(now), 1)
  const key: [string, string] = [list, q.id]
  const cur = await db.review.get(key)
  const item: ReviewItem = cur
    ? { ...cur, box: 0, dueAt: due, status: 'active', lastResult: result, history: [...cur.history, { at: now, result }] }
    : { list, qid: q.id, subject: q.subject, addedAt: now, box: 0, dueAt: due, status: 'active', lastResult: result, reviews: 0, history: [{ at: now, result }] }
  await db.review.put(item)
}

/** Leitner step after a review answer. Due reviews move up a box; a wrong answer always goes back to box 1. */
export async function applyReview(qid: string, result: 'correct' | 'wrong' | 'skipped') {
  const ivs = await intervals()
  const now = Date.now()
  const items = await db.review.where('qid').equals(qid).toArray()
  for (const it of items) {
    if (it.status === 'mastered' && result === 'correct') continue
    const wasDue = it.dueAt <= now
    if (result === 'correct') {
      if (!wasDue) { it.history.push({ at: now, result }); it.lastResult = result; await db.review.put(it); continue }
      const nextBox = it.box + 1
      if (nextBox >= ivs.length) { it.status = 'mastered'; it.box = ivs.length }
      else { it.box = nextBox; it.dueAt = addDays(startOfDay(now), ivs[nextBox]) }
    } else {
      it.box = 0
      it.status = 'active'
      it.dueAt = addDays(startOfDay(now), ivs[0])
    }
    it.reviews++
    it.lastResult = result
    it.history.push({ at: now, result })
    await db.review.put(it)
  }
  if (items.length) await bumpDaily({ reviews: 1 })
}

/** Record a single practice answer (instant-feedback mode). */
export async function recordPractice(q: Question, chosen: string | null, seconds: number, sessionId: string | null, isReview: boolean) {
  const o = outcomeOf(q, chosen)
  const correct = o === 'correct' || (o === 'dropped' && !!chosen)
  const now = Date.now()
  const a: Attempt = { qid: q.id, subject: q.subject, sessionId, source: isReview ? 'review' : 'practice', chosen, correct: o === 'skipped' || o === 'excluded' ? null : correct, seconds, at: now, day: dayKey(now) }
  await db.attempts.add(a)
  if (o === 'excluded') return o
  await bumpDaily({ questions: chosen ? 1 : 0, correct: correct ? 1 : 0, wrong: o === 'wrong' ? 1 : 0 })
  const inLists = await db.review.where('qid').equals(q.id).count()
  if (inLists) await applyReview(q.id, o === 'wrong' ? 'wrong' : o === 'skipped' ? 'skipped' : 'correct')
  if (o === 'wrong') await addToList('error', q, 'wrong')
  return o
}

/** After an exam is submitted: store attempts, update error/skip lists and daily stats. */
export async function recordExam(session: TestSession) {
  const qs = await getQuestions(session.questionIds)
  const now = Date.now()
  const day = dayKey(now)
  let answered = 0, correct = 0, wrong = 0
  const attempts: Attempt[] = []
  for (const q of qs) {
    const chosen = countedAnswer(session.states[q.id], session.answers[q.id])
    const o = outcomeOf(q, chosen)
    if (o === 'excluded') continue
    const isCorrect = o === 'correct' || (o === 'dropped' && !!chosen)
    attempts.push({ qid: q.id, subject: q.subject, sessionId: session.id, source: 'exam', chosen, correct: o === 'skipped' ? null : isCorrect, seconds: Math.round(session.timeSpent[q.id] ?? 0), at: now, day })
    if (chosen) answered++
    if (o === 'correct') correct++
    if (o === 'wrong') wrong++
    const inLists = await db.review.where('qid').equals(q.id).count()
    if (inLists) await applyReview(q.id, o === 'wrong' ? 'wrong' : o === 'skipped' ? 'skipped' : 'correct')
    if (o === 'wrong') await addToList('error', q, 'wrong')
    if (o === 'skipped') await addToList('skip', q, 'skipped')
  }
  await db.attempts.bulkAdd(attempts)
  await bumpDaily({ questions: answered, correct, wrong, tests: 1 }, day)
}

export async function dueCounts() {
  const now = Date.now()
  const all = await db.review.where('status').equals('active').toArray()
  const due = all.filter((r) => r.dueAt <= now)
  return {
    error: all.filter((r) => r.list === 'error').length,
    skip: all.filter((r) => r.list === 'skip').length,
    errorDue: due.filter((r) => r.list === 'error').length,
    skipDue: due.filter((r) => r.list === 'skip').length,
    due: new Set(due.map((r) => r.qid)).size,
  }
}

export async function streak(): Promise<number> {
  const days = new Set((await db.daily.toArray()).filter((d) => d.questions > 0 || d.seconds >= 300).map((d) => d.day))
  let n = 0
  let t = startOfDay(Date.now())
  if (!days.has(dayKey(t))) t = addDays(t, -1) // today not started yet: count up to yesterday
  while (days.has(dayKey(t))) { n++; t = addDays(t, -1) }
  return n
}
