<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { db } from '@/db'
import { useApp } from '@/stores/app'
import { getQuestions, qLabel } from '@/lib/content'
import { intervals } from '@/lib/progress'
import { startPractice, startTimedTest } from '@/lib/sets'
import { fmtDate, fmtRelative, startOfDay, addDays } from '@/lib/dates'
import type { Question, ReviewItem, ReviewList } from '@/lib/types'
import Modal from '@/components/Modal.vue'
import QuestionBody from '@/components/QuestionBody.vue'
import VerifyNote from '@/components/VerifyNote.vue'
import { CalendarClock, Zap, Timer, Trash2, CheckCircle2, XCircle, MinusCircle, Award } from 'lucide-vue-next'

const app = useApp()
const route = useRoute()
const list = ref<ReviewList>((route.query.list as ReviewList) || 'error')
const items = ref<ReviewItem[]>([])
const qmap = ref<Map<string, Question>>(new Map())
const ivs = ref<number[]>([1, 3, 7, 15, 30])
const subject = ref('all')
const view = ref<'due' | 'all' | 'mastered'>('due')
const open = ref<ReviewItem | null>(null)
const showAns = ref(false)

async function load() {
  items.value = await db.review.where('list').equals(list.value).toArray()
  const qs = await getQuestions(items.value.map((i) => i.qid))
  qmap.value = new Map(qs.map((q) => [q.id, q]))
  ivs.value = await intervals()
}
onMounted(load)
function switchList(l: ReviewList) { list.value = l; subject.value = 'all'; load() }

const now = Date.now()
const active = computed(() => items.value.filter((i) => i.status === 'active'))
const due = computed(() => active.value.filter((i) => i.dueAt <= now))
const mastered = computed(() => items.value.filter((i) => i.status === 'mastered'))
const bySubject = computed(() => {
  const m = new Map<string, { total: number; due: number }>()
  for (const i of active.value) {
    const r = m.get(i.subject) ?? { total: 0, due: 0 }
    r.total++; if (i.dueAt <= now) r.due++
    m.set(i.subject, r)
  }
  return [...m.entries()].map(([id, r]) => ({ s: app.subjectById[id], id, ...r })).sort((a, b) => b.due - a.due || b.total - a.total)
})
const shown = computed(() => {
  const src = view.value === 'due' ? due.value : view.value === 'mastered' ? mastered.value : active.value
  return src.filter((i) => subject.value === 'all' || i.subject === subject.value).sort((a, b) => a.dueAt - b.dueAt)
})
const upcoming = computed(() => {
  const days: { label: string; n: number }[] = []
  const t0 = startOfDay(now)
  for (let d = 1; d <= 7; d++) {
    const a = addDays(t0, d), b = addDays(t0, d + 1)
    days.push({ label: new Date(a).toLocaleDateString('en-IN', { weekday: 'short' }), n: active.value.filter((i) => i.dueAt >= a && i.dueAt < b).length })
  }
  return days
})
const maxUp = computed(() => Math.max(1, ...upcoming.value.map((d) => d.n)))

function practise(ids: string[], label: string) {
  startPractice(ids, label, { kind: 'review', label })
}
function practiseDue() {
  const ids = shown.value.filter((i) => view.value !== 'due' || i.dueAt <= now).map((i) => i.qid)
  practise(ids, `${list.value === 'error' ? 'Error' : 'Skip'} list – ${view.value === 'due' ? 'due today' : 'all'}${subject.value !== 'all' ? ' · ' + app.subjectById[subject.value]?.short : ''}`)
}
function timedTest() {
  const ids = shown.value.map((i) => i.qid)
  startTimedTest(ids, `${list.value === 'error' ? 'Error' : 'Skip'} list test`, ids.length, { kind: 'review', label: 'List test' })
}
async function remove(i: ReviewItem) {
  await db.review.delete([i.list, i.qid])
  items.value = items.value.filter((x) => !(x.qid === i.qid && x.list === i.list))
  open.value = null
  app.notify('Removed from the list')
}
function boxLabel(i: ReviewItem) {
  if (i.status === 'mastered') return 'Mastered'
  return `Step ${i.box + 1} of ${ivs.value.length}`
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Revise mistakes</h1>
      <p class="muted mt-1">Wrong answers go to the Error list. Questions you left unanswered in a test go to the Skip list. Each comes back after {{ ivs.join(', ') }} days until you get it right every time.</p>
    </div>
    <div class="inline-flex rounded-xl bg-surface-2 p-1">
      <button class="px-4 h-9 rounded-lg text-sm font-semibold" :class="list === 'error' ? 'bg-surface shadow-sm' : 'text-muted'" @click="switchList('error')">Error list</button>
      <button class="px-4 h-9 rounded-lg text-sm font-semibold" :class="list === 'skip' ? 'bg-surface shadow-sm' : 'text-muted'" @click="switchList('skip')">Skip list</button>
    </div>

    <div class="grid gap-4 md:grid-cols-3">
      <div class="card card-pad md:col-span-2 flex flex-wrap items-center gap-5">
        <div><div class="text-4xl font-bold">{{ due.length }}</div><div class="muted text-sm">due today</div></div>
        <div><div class="text-2xl font-semibold">{{ active.length }}</div><div class="muted text-sm">in the list</div></div>
        <div><div class="text-2xl font-semibold text-good">{{ mastered.length }}</div><div class="muted text-sm">mastered</div></div>
        <div class="flex gap-2 ml-auto">
          <button class="btn-primary" :disabled="!shown.length" @click="practiseDue"><Zap class="h-5 w-5" />Practise {{ view === 'due' ? 'due' : 'all' }}</button>
          <button class="btn-soft" :disabled="!shown.length" @click="timedTest"><Timer class="h-5 w-5" />Timed test</button>
        </div>
      </div>
      <div class="card card-pad">
        <div class="text-sm font-semibold mb-2 flex items-center gap-2"><CalendarClock class="h-4 w-4 text-accent" />Coming up this week</div>
        <div class="flex items-end gap-2 h-20">
          <div v-for="d in upcoming" :key="d.label" class="flex-1 flex flex-col items-center gap-1">
            <div class="w-full rounded-md bg-accent/70" :style="{ height: Math.max(4, (d.n / maxUp) * 56) + 'px' }" :title="`${d.n} due`" />
            <div class="text-[11px] muted">{{ d.label }}</div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="bySubject.length" class="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
      <button class="card p-3 text-left" :class="subject === 'all' ? 'ring-2 ring-accent border-accent' : ''" @click="subject = 'all'">
        <div class="font-semibold">All subjects</div><div class="text-sm muted">{{ due.length }} due · {{ active.length }} total</div>
      </button>
      <button v-for="b in bySubject" :key="b.id" class="card p-3 text-left" :class="subject === b.id ? 'ring-2 ring-accent border-accent' : ''" @click="subject = b.id">
        <div class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full" :style="{ background: b.s?.color }" /><span class="font-semibold truncate">{{ b.s?.short }}</span></div>
        <div class="text-sm muted">{{ b.due }} due · {{ b.total }} total</div>
      </button>
    </div>

    <div class="flex gap-2">
      <button v-for="v in [{ k: 'due', l: 'Due now' }, { k: 'all', l: 'All active' }, { k: 'mastered', l: 'Mastered' }]" :key="v.k" class="btn-sm btn" :class="view === v.k ? 'bg-accent text-accent-ink' : 'bg-surface-2'" @click="view = v.k as any">{{ v.l }}</button>
    </div>

    <div v-if="!items.length" class="card card-pad text-center space-y-2">
      <Award class="h-10 w-10 mx-auto text-accent" />
      <div class="font-semibold">Your {{ list === 'error' ? 'Error' : 'Skip' }} list is empty</div>
      <p class="muted text-sm">{{ list === 'error' ? 'Wrong answers from tests and practice appear here automatically.' : 'Questions you leave unanswered in a timed test appear here.' }}</p>
      <router-link to="/series" class="btn-primary">Take a test</router-link>
    </div>
    <div v-else-if="!shown.length" class="card card-pad text-center muted">Nothing {{ view === 'due' ? 'due right now – well done!' : 'here' }}</div>
    <div class="space-y-2">
      <button v-for="i in shown" :key="i.qid" class="card w-full p-3 sm:p-4 text-left flex items-center gap-3 hover:border-accent/50" @click="open = i; showAns = false">
        <span class="h-10 w-1.5 rounded-full shrink-0" :style="{ background: app.subjectById[i.subject]?.color }" />
        <div class="flex-1 min-w-0">
          <div class="text-sm font-semibold">{{ qmap.get(i.qid) ? qLabel(qmap.get(i.qid)!) : '' }} <span class="muted font-normal">· {{ app.subjectById[i.subject]?.short }}</span></div>
          <div class="text-xs muted">{{ boxLabel(i) }} · added {{ fmtRelative(i.addedAt) }} · {{ i.status === 'mastered' ? 'done' : i.dueAt <= now ? 'due now' : 'next on ' + fmtDate(i.dueAt) }}</div>
        </div>
        <div class="flex gap-0.5">
          <template v-for="(h, k) in i.history.slice(-5)" :key="k">
            <CheckCircle2 v-if="h.result === 'correct'" class="h-4 w-4 text-good" />
            <XCircle v-else-if="h.result === 'wrong'" class="h-4 w-4 text-bad" />
            <MinusCircle v-else class="h-4 w-4 text-muted" />
          </template>
        </div>
      </button>
    </div>

    <Modal :open="!!open" :title="open && qmap.get(open.qid) ? qLabel(qmap.get(open.qid)!) : ''" wide @close="open = null">
      <template v-if="open && qmap.get(open.qid)">
        <QuestionBody :q="qmap.get(open.qid)!" :reveal="showAns" :interactive="false" />
        <div v-if="showAns" class="mt-3"><VerifyNote :q="qmap.get(open.qid)!" /></div>
        <button v-else class="btn-outline btn-sm mt-3" @click="showAns = true">Show answer</button>
      </template>
      <template #footer>
        <button class="btn-ghost text-bad mr-auto" @click="open && remove(open)"><Trash2 class="h-4 w-4" />Remove</button>
        <button class="btn-primary" @click="open && practise([open.qid], 'Retry one question')"><Zap class="h-4 w-4" />Retry now</button>
      </template>
    </Modal>
  </div>
</template>
