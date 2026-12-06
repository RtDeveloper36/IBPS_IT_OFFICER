import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { countedAnswer, outcomeOf, scoreSession } from '../scoring'
import { makeQ } from './fixtures'

describe('countedAnswer (NTA rules)', () => {
  it('counts saved answers and answered-and-marked', () => {
    expect(countedAnswer('a', '2')).toBe('2')
    expect(countedAnswer('am', '3')).toBe('3')
  })
  it('ignores marked-only, not answered and not visited', () => {
    expect(countedAnswer('m', '2')).toBeNull()
    expect(countedAnswer('na', '2')).toBeNull()
    expect(countedAnswer('nv', null)).toBeNull()
  })
})

describe('scoreSession', () => {
  const qs = [
    makeQ(1), // correct
    makeQ(2), // wrong
    makeQ(3), // skipped
    makeQ(4, { dropped: true }), // dropped by NTA: full marks even if unanswered
    makeQ(5, { excluded: true }), // flawed question: not scored at all
    makeQ(6, { answer: '3', key: '2' }), // scored on the checked answer
  ]
  const answers = { [qs[0].id]: '1', [qs[1].id]: '4', [qs[2].id]: null, [qs[3].id]: null, [qs[4].id]: '1', [qs[5].id]: '3' }
  const states = { [qs[0].id]: 'a', [qs[1].id]: 'am', [qs[2].id]: 'na', [qs[3].id]: 'nv', [qs[4].id]: 'a', [qs[5].id]: 'a' } as const

  it('applies +4 / -1, dropped and excluded rules', () => {
    const r = scoreSession(qs, answers, { ...states }, { correct: 4, wrong: -1, unanswered: 0 }, 600)
    expect(r.correct).toBe(2)
    expect(r.wrong).toBe(1)
    expect(r.skipped).toBe(2)
    expect(r.maxScore).toBe(5 * 4)
    expect(r.score).toBe(4 - 1 + 0 + 4 + 4)
    expect(r.accuracy).toBe(66.7)
    expect(r.bySubject.organon.total).toBe(5)
  })

  it('outcomeOf marks excluded questions', () => {
    expect(outcomeOf(qs[4], '1')).toBe('excluded')
    expect(outcomeOf(qs[3], null)).toBe('dropped')
  })
})
