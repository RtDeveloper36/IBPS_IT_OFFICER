import type { Marking, Question, QState, SessionResult } from './types'
import { effectiveAnswer, isScorable } from './content'
import { APP } from '@/config'

/** Default marking for timed tests (set in src/config.ts). */
export const EXAM_MARKING: Marking = APP.marking

/** Answers that count for evaluation, as in a real CBT: saved answers, including "answered & marked". */
export function countedAnswer(state: QState | undefined, answer: string | null | undefined): string | null {
  if (!answer) return null
  return state === 'a' || state === 'am' ? answer : null
}

export type Outcome = 'correct' | 'wrong' | 'skipped' | 'dropped' | 'excluded'

export function outcomeOf(q: Question, chosen: string | null): Outcome {
  if (!isScorable(q)) return 'excluded'
  if (q.dropped) return 'dropped'
  if (!chosen) return 'skipped'
  return chosen === effectiveAnswer(q) ? 'correct' : 'wrong'
}

export function scoreSession(
  questions: Question[],
  answers: Record<string, string | null>,
  states: Record<string, QState>,
  marking: Marking,
  timeTaken: number,
): SessionResult {
  let score = 0, correct = 0, wrong = 0, skipped = 0, maxScore = 0
  const bySubject: SessionResult['bySubject'] = {}
  for (const q of questions) {
    const chosen = countedAnswer(states[q.id], answers[q.id])
    const o = outcomeOf(q, chosen)
    const s = (bySubject[q.subject] ??= { total: 0, correct: 0, wrong: 0, skipped: 0, score: 0 })
    if (o === 'excluded') continue
    s.total++
    maxScore += marking.correct
    if (o === 'dropped') { // a dropped question gets full marks
      score += marking.correct; s.score += marking.correct
      if (chosen) correct++, s.correct++
      else skipped++, s.skipped++
      continue
    }
    if (o === 'correct') { score += marking.correct; correct++; s.correct++; s.score += marking.correct }
    else if (o === 'wrong') { score += marking.wrong; wrong++; s.wrong++; s.score += marking.wrong }
    else { score += marking.unanswered; skipped++; s.skipped++ }
  }
  const attempted = correct + wrong
  return {
    score, maxScore, correct, wrong, skipped, attempted,
    accuracy: attempted ? Math.round((correct / attempted) * 1000) / 10 : 0,
    timeTaken, bySubject,
  }
}
