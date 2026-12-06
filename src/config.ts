/**
 * Everything exam-specific lives here. Change these values to reuse the app for another exam.
 * The question content itself lives in public/content (built by tools/build_content.py).
 */
import type { Marking } from '@/lib/types'

export const APP = {
  /** Short name: menu, tab title, install prompt */
  name: 'ITPrep',
  /** Long name for the installed app */
  fullName: 'ITPrep – IBPS SO IT Officer',
  /** Shown on Home and in Settings; the student can change it in Settings */
  exam: 'IBPS SO IT Officer',
  /** Default name for the Home greeting; the student can change it in Settings */
  candidate: '',
  /** Marking for every timed test: +1 for correct, −0.25 for wrong (check the current IBPS notification) */
  marking: { correct: 1, wrong: -0.25, unanswered: 0 } as Marking,
  /** Time allowed per question in timed tests, in seconds (45 min / 60 questions = 45 s) */
  secondsPerQuestion: 45,
  /** Full mock built from the Question Bank: questions taken from each subject (subject id → count) */
  mockWeights: { 'computer-awareness': 20, 'it-knowledge': 40 } as Record<string, number>,
  /** Daily question goal shown on Home (changeable in Settings) */
  dailyGoal: 60,
  /** IndexedDB name and backup file id – keep them unique per app so two apps never mix data */
  storageId: 'itprep',
}

/** Minutes for a timed test of n questions. */
export const testMinutes = (n: number) => Math.max(1, Math.ceil((n * APP.secondsPerQuestion) / 60))

/** '+1 / −0.25' style text for the marking. */
export const markingText = () => `+${APP.marking.correct} / −${Math.abs(APP.marking.wrong)}`
