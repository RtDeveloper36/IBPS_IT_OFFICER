import { db } from '@/db'
import type { Marking, QState, SessionKind, TestSession } from './types'
import { EXAM_MARKING } from './scoring'

export function newId(prefix = 's'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export interface NewSessionOpts {
  kind: SessionKind
  mode: 'exam' | 'practice'
  title: string
  questionIds: string[]
  durationMin?: number
  marking?: Marking
  paperId?: string
  source?: { kind: string; label: string }
}

export async function createSession(o: NewSessionOpts): Promise<TestSession> {
  const now = Date.now()
  const states: Record<string, QState> = {}
  for (const id of o.questionIds) states[id] = 'nv'
  const durationSec = Math.round((o.durationMin ?? Math.max(5, Math.round(o.questionIds.length))) * 60)
  const s: TestSession = {
    id: newId(o.mode === 'exam' ? 'exam' : 'prac'),
    kind: o.kind, mode: o.mode, title: o.title, paperId: o.paperId,
    questionIds: o.questionIds, answers: {}, states, timeSpent: {}, current: 0,
    durationSec, timeLeft: durationSec, marking: o.marking ?? EXAM_MARKING,
    status: o.mode === 'exam' ? 'instructions' : 'running', startedAt: now, updatedAt: now, source: o.source,
  }
  await db.sessions.put(s)
  return s
}

export async function saveSession(s: TestSession) {
  s.updatedAt = Date.now()
  await db.sessions.put(JSON.parse(JSON.stringify(s)))
}

export async function unfinishedExam(): Promise<TestSession | undefined> {
  const list = await db.sessions.where('status').anyOf('running', 'instructions').toArray()
  return list.filter((s) => s.mode === 'exam' && s.status === 'running').sort((a, b) => b.updatedAt - a.updatedAt)[0]
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
