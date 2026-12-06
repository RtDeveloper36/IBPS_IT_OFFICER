import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../db'
import { addToList, applyReview, dueCounts, recordPractice } from '../progress'
import { makeQ } from './fixtures'

const DAY = 86400000
const T0 = new Date('2026-12-01T10:00:00').getTime()

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
  await Promise.all(db.tables.map((t) => t.clear()))
})
afterEach(() => vi.useRealTimers())

const item = (qid: string) => db.review.get(['error', qid])

describe('error list spaced revision (1, 3, 7, 15, 30 days)', () => {
  it('a wrong practice answer goes to the error list, due tomorrow', async () => {
    const q = makeQ(1)
    await recordPractice(q, '2', 20, null, false)
    const it = await item(q.id)
    expect(it?.box).toBe(0)
    expect(new Date(it!.dueAt).getDate()).toBe(2)
    expect((await dueCounts()).errorDue).toBe(0)
  })

  it('moves up one gap per correct answer when due, and is mastered after the last gap', async () => {
    const q = makeQ(2)
    await addToList('error', q, 'wrong')
    const gaps = [3, 7, 15, 30]
    for (const g of gaps) {
      vi.setSystemTime((await item(q.id))!.dueAt + 3600000)
      await applyReview(q.id, 'correct')
      const it = await item(q.id)
      expect(it?.status).toBe('active')
      expect(Math.round((it!.dueAt - new Date(new Date(Date.now()).setHours(0, 0, 0, 0)).getTime()) / DAY)).toBe(g)
    }
    vi.setSystemTime((await item(q.id))!.dueAt + 3600000)
    await applyReview(q.id, 'correct')
    expect((await item(q.id))?.status).toBe('mastered')
  })

  it('a correct answer before the due date does not move it; a wrong answer starts again', async () => {
    const q = makeQ(3)
    await addToList('error', q, 'wrong')
    vi.setSystemTime((await item(q.id))!.dueAt + 3600000)
    await applyReview(q.id, 'correct') // box 1, due in 3 days
    await applyReview(q.id, 'correct') // not due yet: stays
    expect((await item(q.id))?.box).toBe(1)
    await applyReview(q.id, 'wrong')
    const it = await item(q.id)
    expect(it?.box).toBe(0)
    expect(it?.history.length).toBe(4)
  })
})
