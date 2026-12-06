import type { Question } from '../types'

export function makeQ(n: number, over: Partial<Question> = {}): Question {
  return {
    id: `pyq-2026-${String(n).padStart(3, '0')}`, year: 2026, n, srcNo: n, subject: 'organon',
    labels: ['1', '2', '3', '4'], key: '1', answer: '1',
    verification: { status: 'confirmed', checkedAnswer: '1', confidence: 'high', reason: '' },
    display: 'text', stem: `Question ${n}`, options: ['a', 'b', 'c', 'd'], search: `question ${n}`,
    ...over,
  }
}
