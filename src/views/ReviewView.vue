<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { db } from '@/db'
import { useApp } from '@/stores/app'
import { getQuestions, effectiveAnswer, optionLabel, qLabel } from '@/lib/content'
import { countedAnswer, outcomeOf, type Outcome } from '@/lib/scoring'
import type { Question, TestSession } from '@/lib/types'
import QuestionBody from '@/components/QuestionBody.vue'
import VerifyNote from '@/components/VerifyNote.vue'
import { ArrowLeft, Bookmark, BookmarkCheck, Clock, Repeat2 } from 'lucide-vue-next'

const app = useApp()
const route = useRoute()
const router = useRouter()
const id = String(route.params.id)
const browse = id.startsWith('paper-')
const s = ref<TestSession | null>(null)
const qs = ref<Question[]>([])
const title = ref('')
const filter = ref<'all' | Outcome | 'marked'>('all')
const subject = ref<string>('all')
const marks = ref<Set<string>>(new Set())
const limit = ref(20)

onMounted(async () => {
  s.value = (await db.sessions.get(id)) ?? null
  if (!s.value) { router.replace('/'); return }
  qs.value = await getQuestions(s.value.questionIds)
  title.value = `Review: ${s.value.title}`
  marks.value = new Set((await db.bookmarks.toArray()).map((b) => b.qid))
})

function chosenOf(q: Question) {
  if (!s.value) return null
  return s.value.mode === 'exam' ? countedAnswer(s.value.states[q.id], s.value.answers[q.id]) : (s.value.answers[q.id] ?? null)
}
const rows = computed(() => qs.value.map((q, i) => ({ q, i, chosen: chosenOf(q), o: outcomeOf(q, chosenOf(q)), marked: ['m', 'am'].includes(s.value?.states[q.id] ?? '') })))
const counts = computed(() => {
  const c: Record<string, number> = { all: rows.value.length, correct: 0, wrong: 0, skipped: 0, marked: 0 }
  for (const r of rows.value) { if (r.o in c) c[r.o]++; if (r.marked) c.marked++ }
  return c
})
const shown = computed(() => rows.value.filter((r) => (filter.value === 'all' || (filter.value === 'marked' ? r.marked : r.o === filter.value)) && (subject.value === 'all' || r.q.subject === subject.value)))
const subjects = computed(() => [...new Set(qs.value.map((q) => q.subject))].map((sid) => app.subjectById[sid]).filter(Boolean))
async function toggleMark(qid: string) {
  if (marks.value.has(qid)) { await db.bookmarks.delete(qid); marks.value.delete(qid) }
  else { await db.bookmarks.put({ qid, at: Date.now(), note: '' }); marks.value.add(qid) }
  marks.value = new Set(marks.value)
}
const tabs = computed(() => browse ? [] : [
  { k: 'all', l: 'All' }, { k: 'wrong', l: 'Wrong' }, { k: 'skipped', l: 'Skipped' }, { k: 'correct', l: 'Correct' }, ...(s.value?.mode === 'exam' ? [{ k: 'marked', l: 'Marked' }] : []),
])
</script>

<template>
  <div class="space-y-5">
    <button class="btn-ghost btn-sm -ml-2" @click="router.back()"><ArrowLeft class="h-4 w-4" />Back</button>
    <h1 class="text-2xl font-bold tracking-tight">{{ title }}</h1>
    <div class="flex flex-wrap gap-2 items-center">
      <button v-for="t in tabs" :key="t.k" class="btn-sm btn" :class="filter === t.k ? 'bg-accent text-accent-ink' : 'bg-surface-2'" @click="filter = t.k as any; limit = 20">{{ t.l }} <span class="opacity-70">{{ counts[t.k] }}</span></button>
      <select v-model="subject" class="input !h-9 !w-auto text-sm ml-auto" aria-label="Filter by subject" @change="limit = 20">
        <option value="all">All subjects</option>
        <option v-for="sb in subjects" :key="sb.id" :value="sb.id">{{ sb.name }}</option>
      </select>
    </div>

    <div v-if="!shown.length" class="card card-pad muted text-center">Nothing here.</div>
    <article v-for="r in shown.slice(0, limit)" :key="r.q.id" class="card card-pad">
      <div class="flex flex-wrap items-center gap-2 mb-3">
        <span class="chip bg-surface-2 font-semibold">Q{{ r.i + 1 }}</span>
        <span class="chip bg-accent-soft text-accent">{{ qLabel(r.q) }}</span>
        <span class="chip" :style="{ background: (app.subjectById[r.q.subject]?.color ?? '#888') + '22', color: app.subjectById[r.q.subject]?.color }">{{ app.subjectById[r.q.subject]?.short }}</span>
        <span v-if="!browse" class="chip" :class="r.o === 'correct' ? 'bg-good/15 text-good' : r.o === 'wrong' ? 'bg-bad/15 text-bad' : 'bg-surface-2 text-muted'">
          {{ r.o === 'correct' ? 'Correct' : r.o === 'wrong' ? 'Wrong' : r.o === 'skipped' ? 'Not answered' : r.o === 'dropped' ? 'Dropped' : 'Not scored' }}</span>
        <span v-if="s && s.timeSpent[r.q.id]" class="chip bg-surface-2 text-muted"><Clock class="h-3.5 w-3.5" />{{ s.timeSpent[r.q.id] }}s</span>
        <span v-if="r.q.repeats?.length" class="chip bg-warn/15 text-warn"><Repeat2 class="h-3.5 w-3.5" />Repeated PYQ</span>
        <button class="ml-auto btn-ghost btn-sm" aria-label="Bookmark" @click="toggleMark(r.q.id)">
          <BookmarkCheck v-if="marks.has(r.q.id)" class="h-5 w-5 text-accent" /><Bookmark v-else class="h-5 w-5" />
        </button>
      </div>
      <QuestionBody :q="r.q" :selected="r.chosen" reveal :interactive="false" />
      <div class="mt-3 text-sm">
        <span v-if="!browse">Your answer: <b>{{ optionLabel(r.q, r.chosen) }}</b> · </span>Correct answer: <b class="text-good">{{ optionLabel(r.q, effectiveAnswer(r.q)) }}</b>
      </div>
      <div class="mt-3"><VerifyNote :q="r.q" /></div>
    </article>
    <div v-if="shown.length > limit" class="text-center"><button class="btn-outline" @click="limit += 20">Show more ({{ shown.length - limit }} left)</button></div>
  </div>
</template>
