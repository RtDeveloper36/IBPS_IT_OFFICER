<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { db } from '@/db'
import { useApp } from '@/stores/app'
import { getQuestions, effectiveAnswer, optionLabel, qLabel } from '@/lib/content'
import { saveSession } from '@/lib/sessions'
import { recordPractice } from '@/lib/progress'
import { scoreSession } from '@/lib/scoring'
import type { Question, TestSession } from '@/lib/types'
import QuestionBody from '@/components/QuestionBody.vue'
import VerifyNote from '@/components/VerifyNote.vue'
import { X, ChevronLeft, ChevronRight, Bookmark, BookmarkCheck, Repeat2, Trophy } from 'lucide-vue-next'

const app = useApp()
const route = useRoute()
const router = useRouter()
const s = ref<TestSession | null>(null)
const qs = ref<Question[]>([])
const marks = ref<Set<string>>(new Set())
const finished = ref(false)
let qStart = Date.now()

onMounted(async () => {
  const found = await db.sessions.get(String(route.params.id))
  if (!found) { router.replace('/'); return }
  qs.value = await getQuestions(found.questionIds)
  s.value = found
  marks.value = new Set((await db.bookmarks.toArray()).map((b) => b.qid))
  if (found.status === 'submitted') finished.value = true
  qStart = Date.now()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

const q = computed(() => qs.value[s.value?.current ?? 0])
const answered = computed(() => (q.value ? s.value?.answers[q.value.id] ?? null : null))
const revealed = computed(() => !!q.value && s.value?.states[q.value.id] === 'a')
const done = computed(() => (s.value ? Object.values(s.value.states).filter((x) => x === 'a').length : 0))
const tally = computed(() => {
  let c = 0, w = 0
  for (const x of qs.value) {
    const a = s.value?.answers[x.id]
    if (!a || s.value?.states[x.id] !== 'a') continue
    if (a === effectiveAnswer(x)) c++; else w++
  }
  return { c, w }
})
const isReview = computed(() => s.value?.source?.kind === 'review')
const subj = computed(() => (q.value ? app.subjectById[q.value.subject] : null))

async function choose(k: string) {
  if (!s.value || !q.value || revealed.value) return
  s.value.answers[q.value.id] = k
  s.value.states[q.value.id] = 'a'
  const secs = Math.round((Date.now() - qStart) / 1000)
  s.value.timeSpent[q.value.id] = secs
  await saveSession(s.value)
  await recordPractice(q.value, k, secs, s.value.id, isReview.value)
}
function go(i: number) {
  if (!s.value) return
  if (i >= qs.value.length) { complete(); return }
  s.value.current = Math.max(0, i)
  qStart = Date.now()
  saveSession(s.value)
  window.scrollTo({ top: 0 })
}
async function complete() {
  if (!s.value) return
  const taken = Object.values(s.value.timeSpent).reduce((a, b) => a + b, 0)
  s.value.result = scoreSession(qs.value.filter((x) => s.value!.states[x.id] === 'a'), s.value.answers, s.value.states, s.value.marking, taken)
  s.value.status = 'submitted'
  s.value.submittedAt = Date.now()
  await saveSession(s.value)
  finished.value = true
}
async function toggleMark() {
  if (!q.value) return
  const id = q.value.id
  if (marks.value.has(id)) { await db.bookmarks.delete(id); marks.value.delete(id) }
  else { await db.bookmarks.put({ qid: id, at: Date.now(), note: '' }); marks.value.add(id); app.notify('Bookmarked') }
  marks.value = new Set(marks.value)
}
function onKey(e: KeyboardEvent) {
  if (finished.value) return
  if (['1', '2', '3', '4', '5'].includes(e.key) && Number(e.key) <= Math.max(4, q.value?.options?.length ?? 4)) choose(e.key)
  else if (e.key === 'ArrowRight' || e.key === 'Enter') go((s.value?.current ?? 0) + 1)
  else if (e.key === 'ArrowLeft') go((s.value?.current ?? 0) - 1)
}
// swipe between questions
let sx = 0, sy = 0
function ts(e: TouchEvent) { sx = e.touches[0].clientX; sy = e.touches[0].clientY }
function te(e: TouchEvent) {
  if (!app.settings.swipeInPractice) return
  const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go((s.value?.current ?? 0) + (dx < 0 ? 1 : -1))
}
function close() { router.back() }
const repeatYears = computed(() => (q.value?.repeats ?? []).map((id) => id.split('-')[1]).join(', '))
</script>

<template>
  <div v-if="s" class="min-h-full flex flex-col bg-bg">
    <header class="sticky top-0 z-20 flex items-center gap-3 px-3 sm:px-5 h-14 border-b border-line bg-surface/95 backdrop-blur">
      <button class="btn-ghost btn-sm" aria-label="Close" @click="close"><X class="h-5 w-5" /></button>
      <div class="min-w-0 flex-1">
        <div class="font-semibold truncate text-sm sm:text-base">{{ s.title }}</div>
        <div class="h-1.5 mt-1 rounded-full bg-surface-2 overflow-hidden"><div class="h-full bg-accent rounded-full transition-all" :style="{ width: (done / Math.max(1, qs.length)) * 100 + '%' }" /></div>
      </div>
      <div class="text-sm tabular-nums"><span class="text-good font-semibold">{{ tally.c }}</span> · <span class="text-bad font-semibold">{{ tally.w }}</span></div>
    </header>

    <div v-if="finished" class="flex-1 grid place-items-center p-6">
      <div class="card card-pad max-w-md w-full text-center space-y-4">
        <Trophy class="h-12 w-12 mx-auto text-accent" />
        <h1 class="text-xl font-bold">Set complete</h1>
        <div class="grid grid-cols-3 gap-2">
          <div class="rounded-xl bg-good/10 p-3"><div class="text-2xl font-bold text-good">{{ tally.c }}</div><div class="text-xs muted">correct</div></div>
          <div class="rounded-xl bg-bad/10 p-3"><div class="text-2xl font-bold text-bad">{{ tally.w }}</div><div class="text-xs muted">wrong</div></div>
          <div class="rounded-xl bg-surface-2 p-3"><div class="text-2xl font-bold">{{ qs.length - done }}</div><div class="text-xs muted">skipped</div></div>
        </div>
        <p class="text-sm muted">Wrong answers were added to your Error list for spaced revision.</p>
        <div class="flex flex-col gap-2">
          <router-link :to="`/review/${s.id}`" class="btn-primary">Review answers</router-link>
          <router-link to="/revise" class="btn-soft">Go to Error list</router-link>
          <button class="btn-ghost" @click="router.push('/')">Home</button>
        </div>
      </div>
    </div>

    <main v-else-if="q" class="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-5 pb-32" @touchstart.passive="ts" @touchend.passive="te">
      <div class="flex flex-wrap items-center gap-2 mb-4">
        <span class="chip bg-surface-2 font-semibold">{{ s.current + 1 }} / {{ qs.length }}</span>
        <span class="chip bg-accent-soft text-accent">{{ qLabel(q) }}</span>
        <span v-if="subj" class="chip" :style="{ background: subj.color + '22', color: subj.color }">{{ subj.short }}</span>
        <span v-if="q.repeats?.length" class="chip bg-warn/15 text-warn"><Repeat2 class="h-3.5 w-3.5" />Also asked in {{ repeatYears }}</span>
        <button class="ml-auto btn-ghost btn-sm" :aria-label="marks.has(q.id) ? 'Remove bookmark' : 'Bookmark'" @click="toggleMark">
          <BookmarkCheck v-if="marks.has(q.id)" class="h-5 w-5 text-accent" /><Bookmark v-else class="h-5 w-5" />
        </button>
      </div>

      <QuestionBody :q="q" :selected="answered" :reveal="revealed" @select="choose" />

      <div v-if="revealed" class="mt-4 space-y-3">
        <div class="rounded-xl p-3 font-semibold" :class="answered === effectiveAnswer(q) ? 'bg-good/10 text-good' : 'bg-bad/10 text-bad'">
          {{ answered === effectiveAnswer(q) ? 'Correct!' : `Not quite – the answer is ${optionLabel(q, effectiveAnswer(q))}.` }}
        </div>
        <VerifyNote :q="q" />
      </div>
    </main>

    <footer v-if="!finished" class="fixed bottom-0 inset-x-0 z-20 border-t border-line bg-surface/95 backdrop-blur safe-bottom">
      <div class="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex gap-2">
        <button class="btn-outline" :disabled="s.current === 0" @click="go(s.current - 1)"><ChevronLeft class="h-5 w-5" />Prev</button>
        <button v-if="!revealed" class="btn-ghost" @click="go(s.current + 1)">Skip</button>
        <button class="btn-primary ml-auto" @click="go(s.current + 1)">{{ s.current === qs.length - 1 ? 'Finish' : 'Next' }}<ChevronRight class="h-5 w-5" /></button>
      </div>
    </footer>
  </div>
</template>
