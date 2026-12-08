export type SubjectId = string

export interface Subject {
  code: string
  id: SubjectId
  name: string
  short: string
  color: string
  order: number
  /** Shown only in its own sidebar section (not in Question Bank, Test Series, Search or Home) */
  section?: boolean
}

export type VerificationStatus = 'confirmed' | 'corrected' | 'disputed' | 'unverified' | 'no-key'

export interface Verification {
  status: VerificationStatus
  checkedAnswer: string | null
  confidence: 'high' | 'medium' | 'low'
  reason: string
}

export interface Question {
  id: string
  year: number
  n: number
  srcNo: number
  subject: SubjectId
  labels: string[]
  key: string | null
  answer: string | null
  verification: Verification
  dropped?: boolean
  excluded?: boolean
  display: 'text' | 'image'
  stem?: string
  options: string[]
  image?: string
  imageW?: number
  imageH?: number
  /** Display scale that makes the printed text match the app's question text size. */
  textScale?: number
  search: string
  repeats?: string[]
  /** Present on expected (practice) questions written for the app – not from an AIAPGET paper. */
  expected?: ExpectedInfo
  /** Present on questions from the coaching test series PDFs. */
  series?: SeriesInfo
}
export interface SeriesInfo { test: number; title: string; explanation: string }
export interface SeriesTestMeta { test: number; title: string; subject: string; date: string | null; count: number; scored: number; file: string }
export interface SeriesIndex { version: string; generated: string; total: number; tests: SeriesTestMeta[] }

export interface ExpectedInfo {
  topic: string
  format: string
  difficulty: 'easy' | 'moderate' | 'hard'
  explanation: string
  source: string
  highYield?: boolean
}

/** One subject of the question bank: topic id → question count, and topic id → topic title. */
export interface ExpectedSubjectMeta { subject: SubjectId; count: number; file: string; topics: Record<string, number>; titles?: Record<string, string> }
export interface ExpectedIndex { version: string; generated: string; total: number; subjects: ExpectedSubjectMeta[] }

export interface PaperMeta {
  id: string
  year: number
  title: string
  date: string
  questionCount: number
  durationMin: number
  keyType: 'official-final' | 'official-provisional' | 'coaching' | 'none'
  keySource: string
  format: 'text' | 'image'
  verification: Record<string, number>
  subjects: Record<string, number>
  file: string
}

export interface Paper extends Omit<PaperMeta, 'verification' | 'subjects' | 'file'> {
  exam: string
  marking: Marking
  questions: Question[]
}

export interface Marking { correct: number; wrong: number; unanswered: number }

export interface Manifest { version: string; generated: string; questions: number; bank: number; series: number; tests: number }

/** Answer state inside an exam (NTA states). */
export type QState = 'nv' | 'na' | 'a' | 'm' | 'am'

export type SessionKind = 'paper' | 'custom' | 'practice'

export interface TestSession {
  id: string
  kind: SessionKind
  mode: 'exam' | 'practice'
  title: string
  paperId?: string
  questionIds: string[]
  answers: Record<string, string | null>
  states: Record<string, QState>
  timeSpent: Record<string, number>
  current: number
  durationSec: number
  timeLeft: number
  marking: Marking
  status: 'instructions' | 'running' | 'submitted'
  startedAt: number
  updatedAt: number
  submittedAt?: number
  result?: SessionResult
  source?: { kind: string; label: string }
}

export interface SessionResult {
  score: number
  maxScore: number
  correct: number
  wrong: number
  skipped: number
  attempted: number
  accuracy: number
  timeTaken: number
  bySubject: Record<string, { total: number; correct: number; wrong: number; skipped: number; score: number }>
}

export interface Attempt {
  id?: number
  qid: string
  subject: string
  sessionId: string | null
  source: 'exam' | 'practice' | 'review'
  chosen: string | null
  correct: boolean | null
  seconds: number
  at: number
  day: string
}

export type ReviewList = 'error' | 'skip'

export interface ReviewItem {
  list: ReviewList
  qid: string
  subject: string
  addedAt: number
  box: number
  dueAt: number
  status: 'active' | 'mastered'
  lastResult: 'correct' | 'wrong' | 'skipped' | null
  reviews: number
  history: { at: number; result: 'correct' | 'wrong' | 'skipped' }[]
}

export interface DailyStat {
  day: string
  questions: number
  correct: number
  wrong: number
  seconds: number
  tests: number
  reviews: number
}

export interface Bookmark { qid: string; at: number; note: string }

export interface AnswerChoice { qid: string; choice: 'key' | 'checked' | 'remove'; at: number }

