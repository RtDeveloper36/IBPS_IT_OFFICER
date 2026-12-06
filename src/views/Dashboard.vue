<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { db } from '@/db'
import { useApp, greetName } from '@/stores/app'
import { dueCounts, streak as getStreak } from '@/lib/progress'
import { unfinishedExam } from '@/lib/sessions'
import { allQuestions, bankQuestions, questionHistory, startPractice } from '@/lib/sets'
import { shuffle } from '@/lib/sessions'
import { dayKey, daysBetween, fmtDate, fmtDuration, greeting, addDays, startOfDay } from '@/lib/dates'
import type { DailyStat, TestSession } from '@/lib/types'
import ProgressRing from '@/components/ProgressRing.vue'
import Heatmap from '@/components/Heatmap.vue'
import { pct } from '@/components/ui'
import { Flame, CalendarDays, RotateCcw, PlayCircle, Shuffle, Sparkles, ClipboardList, Search, ChevronRight, Target, Clock3, HardDriveDownload } from 'lucide-vue-next'

const app = useApp()
const router = useRouter()
const today = ref<DailyStat>({ day: dayKey(), questions: 0, correct: 0, wrong: 0, seconds: 0, tests: 0, reviews: 0 })
const due = ref({ error: 0, skip: 0, errorDue: 0, skipDue: 0, due: 0 })
const streakN = ref(0)
const heat = ref<Record<string, number>>({})
const unfinished = ref<TestSession | undefined>()
const recent = ref<TestSession[]>([])
const subjStats = ref<{ id: string; att: number; acc: number | null }[]>([])
const week = ref<{ q: number; acc: number | null; mins: number }>({ q: 0, acc: null, mins: 0 })
const hasData = ref(false)
const pickedDay = ref<DailyStat | null>(null)

onMounted(async () => {
  const days = await db.daily.toArray()
  const map = Object.fromEntries(days.map((d) => [d.day, d]))
  today.value = map[dayKey()] ?? today.value
  heat.value = Object.fromEntries(days.map((d) => [d.day, d.questions]))
  hasData.value = days.length > 0
  const wkStart = addDays(startOfDay(Date.now()), -6)
  const wk = days.filter((d) => new Date(d.day + 'T00:00:00').getTime() >= wkStart)
  const wq = wk.reduce((s, d) => s + d.questions, 0), wc = wk.reduce((s, d) => s + d.correct, 0), ww = wk.reduce((s, d) => s + d.wrong, 0)
  week.value = { q: wq, acc: wc + ww ? Math.round((wc / (wc + ww)) * 100) : null, mins: Math.round(wk.reduce((s, d) => s + d.seconds, 0) / 60) }
  due.value = await dueCounts()
  streakN.value = await getStreak()
  unfinished.value = await unfinishedExam()
  recent.value = (await db.sessions.where('status').equals('submitted').toArray()).filter((s) => s.mode === 'exam').sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0)).slice(0, 5)
  const hist = await questionHistory()
  const qs = await allQuestions()
  const agg = new Map<string, { att: number; c: number; w: number }>()
  for (const q of qs) {
    const h = hist.get(q.id); if (!h) continue
    const a = agg.get(q.subject) ?? { att: 0, c: 0, w: 0 }
    a.att++; a.c += h.correct; a.w += h.wrong
    agg.set(q.subject, a)
  }
  subjStats.value = app.subjects.map((s) => { const a = agg.get(s.id); return { id: s.id, att: a?.att ?? 0, acc: a && a.c + a.w ? Math.round((a.c / (a.c + a.w)) * 100) : null } })
})

const daysLeft = computed(() => (app.settings.examDate ? daysBetween(Date.now(), new Date(app.settings.examDate + 'T00:00:00').getTime()) : null))
const goal = computed(() => app.settings.dailyGoal)
const acc = computed(() => (today.value.correct + today.value.wrong ? Math.round((today.value.correct / (today.value.correct + today.value.wrong)) * 100) : null))
const weakest = computed(() => subjStats.value.filter((s) => s.acc !== null && s.att >= 5).sort((a, b) => a.acc! - b.acc!).slice(0, 3).map((s) => s.id))
const backupDue = computed(() => hasData.value && (!app.lastBackup || daysBetween(app.lastBackup, Date.now()) >= 7))

async function quickMix() {
  const qs = await bankQuestions()
  const ids = shuffle(qs).slice(0, 20).map((q) => q.id)
  startPractice(ids, 'Quick mix – 20 questions', { kind: 'mix', label: 'Quick mix' })
}
function pickDay(day: string) {
  db.daily.get(day).then((d) => { pickedDay.value = d ?? { day, questions: 0, correct: 0, wrong: 0, seconds: 0, tests: 0, reviews: 0 } })
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex-1 min-w-0">
        <p class="muted text-sm">{{ new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }) }}</p>
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">{{ greeting() }}{{ greetName(app.settings.name) ? ', ' + greetName(app.settings.name) : '' }}</h1>
      </div>
      <div class="flex items-center gap-2 rounded-xl bg-surface border border-line px-3 h-11">
        <Flame class="h-5 w-5" :class="streakN ? 'text-orange-500' : 'text-muted'" />
        <span class="font-semibold">{{ streakN }}</span><span class="muted text-sm">day streak</span>
      </div>
    </div>

    <div v-if="backupDue" class="card p-4 flex items-center gap-3 border-warn/40 bg-warn/5">
      <HardDriveDownload class="h-6 w-6 text-warn shrink-0" />
      <div class="flex-1 text-sm"><b>Back up your progress.</b> {{ app.lastBackup ? `Last backup ${daysBetween(app.lastBackup, Date.now())} days ago.` : 'No backup yet.' }} Save a copy to Google Drive in one tap.</div>
      <router-link to="/settings#backup" class="btn-outline btn-sm">Back up</router-link>
    </div>

    <div v-if="unfinished" class="card p-4 flex items-center gap-4 border-accent/50 bg-accent-soft/40">
      <PlayCircle class="h-8 w-8 text-accent shrink-0" />
      <div class="flex-1 min-w-0"><div class="font-semibold truncate">{{ unfinished.title }}</div>
        <div class="text-sm muted">Unfinished test · {{ Math.round(unfinished.timeLeft / 60) }} min left · question {{ unfinished.current + 1 }} of {{ unfinished.questionIds.length }}</div></div>
      <router-link :to="`/exam/${unfinished.id}`" class="btn-primary">Resume</router-link>
    </div>

    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <!-- Today -->
      <div class="card card-pad flex items-center gap-5">
        <ProgressRing :value="today.questions" :max="goal" :size="116" :stroke="11">
          <div><div class="text-2xl font-bold leading-none">{{ today.questions }}</div><div class="text-[11px] muted mt-1">of {{ goal }} Qs</div></div>
        </ProgressRing>
        <div class="flex-1 min-w-0">
          <div class="font-semibold flex items-center gap-2"><Target class="h-4 w-4 text-accent" />Today</div>
          <dl class="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
            <div><dt class="muted text-xs">Accuracy</dt><dd class="font-semibold">{{ acc === null ? '—' : acc + '%' }}</dd></div>
            <div><dt class="muted text-xs">Studied</dt><dd class="font-semibold">{{ fmtDuration(today.seconds) }}</dd></div>
            <div><dt class="muted text-xs">Tests</dt><dd class="font-semibold">{{ today.tests }}</dd></div>
            <div><dt class="muted text-xs">Revised</dt><dd class="font-semibold">{{ today.reviews }}</dd></div>
          </dl>
        </div>
      </div>

      <!-- Reviews due -->
      <router-link to="/revise" class="card card-pad block hover:border-accent/50">
        <div class="flex items-center gap-2 font-semibold"><RotateCcw class="h-4 w-4 text-accent" />Revision due</div>
        <div class="mt-2 text-4xl font-bold">{{ due.due }}</div>
        <div class="text-sm muted">questions to revise today</div>
        <div class="mt-3 flex gap-2 text-sm">
          <span class="chip bg-bad/10 text-bad">Errors {{ due.errorDue }}/{{ due.error }}</span>
          <span class="chip bg-surface-2">Skipped {{ due.skipDue }}/{{ due.skip }}</span>
        </div>
      </router-link>

      <!-- Countdown -->
      <div class="card card-pad">
        <div class="flex items-center gap-2 font-semibold"><CalendarDays class="h-4 w-4 text-accent" />{{ app.settings.examName }}</div>
        <template v-if="daysLeft !== null">
          <div class="mt-2 text-4xl font-bold">{{ Math.max(0, daysLeft) }}</div>
          <div class="text-sm muted">days left · {{ fmtDate(new Date(app.settings.examDate + 'T00:00:00').getTime()) }}</div>
          <div class="mt-2 text-sm">This week: <b>{{ week.q }}</b> questions · {{ week.acc === null ? '—' : week.acc + '%' }} accuracy · {{ week.mins }} min</div>
        </template>
        <template v-else>
          <p class="mt-2 text-sm muted">Set your exam date to see a countdown and plan revision.</p>
          <router-link to="/settings" class="btn-outline btn-sm mt-3">Set exam date</router-link>
        </template>
      </div>
    </div>

    <!-- Quick actions -->
    <div class="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
      <button class="card p-4 text-left hover:border-accent/50" @click="router.push('/bank')"><Sparkles class="h-6 w-6 text-accent" /><div class="font-semibold mt-2">Question Bank</div><div class="text-xs muted">Subject-wise practice</div></button>
      <button class="card p-4 text-left hover:border-accent/50" @click="router.push('/series')"><ClipboardList class="h-6 w-6 text-accent" /><div class="font-semibold mt-2">Test Series</div><div class="text-xs muted">Full tests, real exam screen</div></button>
      <button class="card p-4 text-left hover:border-accent/50" @click="quickMix"><Shuffle class="h-6 w-6 text-accent" /><div class="font-semibold mt-2">Quick mix</div><div class="text-xs muted">20 random questions</div></button>
      <button class="card p-4 text-left hover:border-accent/50" @click="router.push('/revise')"><RotateCcw class="h-6 w-6 text-accent" /><div class="font-semibold mt-2">Revise</div><div class="text-xs muted">Your mistakes come back</div></button>
      <button class="card p-4 text-left hover:border-accent/50" @click="router.push('/search')"><Search class="h-6 w-6 text-accent" /><div class="font-semibold mt-2">Search</div><div class="text-xs muted">Find any question</div></button>
    </div>

    <div class="grid gap-4 lg:grid-cols-5">
      <div class="card card-pad lg:col-span-3">
        <div class="flex items-center justify-between mb-3"><h2 class="section-title">Subject strength</h2><span class="text-xs muted">accuracy on questions practised</span></div>
        <div class="space-y-2.5">
          <div v-for="st in subjStats" :key="st.id" class="flex items-center gap-3">
            <div class="w-28 sm:w-40 truncate text-sm" :class="weakest.includes(st.id) ? 'font-semibold text-bad' : ''">{{ app.subjectById[st.id]?.short }}</div>
            <div class="flex-1 h-3 rounded-full bg-surface-2 overflow-hidden">
              <div class="h-full rounded-full" :style="{ width: (st.acc ?? 0) + '%', background: app.subjectById[st.id]?.color }" />
            </div>
            <div class="w-24 text-right text-xs muted">{{ st.acc === null ? 'not started' : `${st.acc}% · ${st.att} Qs` }}</div>
          </div>
        </div>
        <p v-if="weakest.length" class="mt-3 text-sm">Weakest right now: <b>{{ weakest.map((w) => app.subjectById[w]?.short).join(', ') }}</b>. Open the Question Bank to practise them.</p>
      </div>
      <div class="card card-pad lg:col-span-2 space-y-3">
        <h2 class="section-title">Activity</h2>
        <Heatmap :data="heat" :goal="goal" @pick="pickDay" />
        <div v-if="pickedDay" class="text-sm rounded-xl bg-surface-2 p-3">
          <b>{{ fmtDate(new Date(pickedDay.day + 'T00:00:00').getTime()) }}:</b> {{ pickedDay.questions }} questions, {{ pickedDay.correct }} correct, {{ fmtDuration(pickedDay.seconds) }} studied, {{ pickedDay.tests }} tests.
        </div>
      </div>
    </div>

    <div class="card card-pad">
      <div class="flex items-center justify-between mb-2"><h2 class="section-title">Recent mock tests</h2><router-link to="/tests" class="text-sm text-accent font-semibold">All tests</router-link></div>
      <div v-if="!recent.length" class="text-sm muted py-2">No tests yet. Take a test from the Test Series under real exam conditions.</div>
      <router-link v-for="s in recent" :key="s.id" :to="`/result/${s.id}`" class="flex items-center gap-3 py-3 border-b border-line last:border-0 hover:text-accent">
        <Clock3 class="h-5 w-5 text-muted" />
        <div class="flex-1 min-w-0"><div class="font-medium truncate">{{ s.title }}</div><div class="text-xs muted">{{ fmtDate(s.submittedAt ?? s.startedAt) }} · {{ s.result?.accuracy }}% accuracy</div></div>
        <div class="font-bold">{{ s.result?.score }}<span class="text-xs muted font-normal">/{{ s.result?.maxScore }}</span></div>
        <ChevronRight class="h-4 w-4 text-muted" />
      </router-link>
    </div>
  </div>
</template>
