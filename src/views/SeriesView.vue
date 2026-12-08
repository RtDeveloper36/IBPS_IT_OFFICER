<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useApp } from '@/stores/app'
import { db } from '@/db'
import { loadSeriesIndex, loadSeriesTest } from '@/lib/content'
import { startPractice, startTimedTest } from '@/lib/sets'
import type { SeriesIndex, SeriesTestMeta, TestSession } from '@/lib/types'
import { fmtDate } from '@/lib/dates'
import Modal from '@/components/Modal.vue'
import { APP, testMinutes, markingText } from '@/config'
import { ClipboardList, Timer, Zap, PlayCircle, ChevronDown, ChevronRight, Info, CheckCircle2 } from 'lucide-vue-next'

const app = useApp()
const route = useRoute()
const router = useRouter()
const idx = ref<SeriesIndex | null>(null)
const sessions = ref<TestSession[]>([])
const error = ref('')
const closed = ref<Set<string>>(new Set())
const filter = ref<'all' | 'todo' | 'done'>('all')
const confirm = ref<SeriesTestMeta | null>(null)
const busy = ref(false)

onMounted(async () => {
  try { idx.value = await loadSeriesIndex() } catch (e: any) { error.value = e?.message ?? 'Could not load the test series' }
  sessions.value = (await db.sessions.toArray()).filter((s) => s.paperId?.startsWith('series-'))
  const h = route.hash.match(/^#t(\d+)$/)
  if (h) { await nextTick(); document.getElementById(`t${h[1]}`)?.scrollIntoView({ block: 'center' }) }
})

interface Row { t: SeriesTestMeta; best: TestSession | null; last: TestSession | null; unfinished: TestSession | null; tries: number }
function rowOf(t: SeriesTestMeta): Row {
  const mine = sessions.value.filter((s) => s.paperId === `series-${t.test}`).sort((a, b) => b.startedAt - a.startedAt)
  const done = mine.filter((s) => s.status === 'submitted' && s.result)
  const best = done.slice().sort((a, b) => b.result!.score - a.result!.score)[0] ?? null
  return { t, best, last: done[0] ?? null, unfinished: mine.find((s) => s.mode === 'exam' && s.status !== 'submitted') ?? null, tries: done.length }
}
const groups = computed(() => {
  const tests = idx.value?.tests ?? []
  const mixed = { id: 'mixed', name: 'Full mock tests (all subjects)', color: 'var(--hp-accent, #0f766e)' }
  return [mixed, ...app.subjects].map((s) => {
    const rows = tests.filter((t) => t.subject === s.id).map(rowOf)
      .filter((r) => filter.value === 'all' || (filter.value === 'done' ? r.tries > 0 : r.tries === 0))
    return { s, rows, done: tests.filter((t) => t.subject === s.id).map(rowOf).filter((r) => r.tries > 0).length, total: tests.filter((t) => t.subject === s.id).length }
  }).filter((g) => g.total > 0)
})
const mainIds = computed(() => new Set(['mixed', ...app.subjects.map((s) => s.id)]))
const mainTests = computed(() => (idx.value?.tests ?? []).filter((t) => mainIds.value.has(t.subject)))
const doneCount = computed(() => mainTests.value.filter((t) => rowOf(t).tries > 0).length)
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
function toggle(id: string) { const s = new Set(closed.value); s.has(id) ? s.delete(id) : s.add(id); closed.value = s }

async function startExam(t: SeriesTestMeta) {
  confirm.value = null
  busy.value = true
  try {
    const qs = await loadSeriesTest(t.test)
    await startTimedTest(qs.map((q) => q.id), `Test ${t.test} · ${t.title}`, testMinutes(qs.length), { kind: 'series', label: `Test ${t.test}` }, `series-${t.test}`)
  } catch (e: any) { app.notify(e?.message ?? 'Could not open the test', 'err') } finally { busy.value = false }
}
async function practise(t: SeriesTestMeta) {
  busy.value = true
  try {
    const qs = await loadSeriesTest(t.test)
    await startPractice(qs.map((q) => q.id), `Test ${t.test} · ${t.title} – practice`, { kind: 'series', label: `Test ${t.test}` })
  } catch (e: any) { app.notify(e?.message ?? 'Could not open the test', 'err') } finally { busy.value = false }
}
const dateLabel = (d: string | null) => (d ? fmtDate(new Date(d + 'T00:00:00').getTime()) : '')
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2"><ClipboardList class="h-7 w-7 text-accent" />Test Series</h1>
      <p class="muted mt-1" v-if="idx">{{ mainTests.length }} tests · {{ mainTests.reduce((n, t) => n + t.count, 0) }} questions · {{ doneCount }} attempted</p>
    </div>

    <div class="card card-pad flex gap-3 text-sm">
      <Info class="h-5 w-5 shrink-0 text-accent mt-0.5" />
      <p>Full tests, sorted by subject. <b>Start test</b> opens the real exam screen with a timer of {{ APP.secondsPerQuestion }} seconds per question and {{ markingText() }} marking.
        <b>Practise</b> shows the answer and explanation after each question.</p>
    </div>

    <div v-if="error" class="card card-pad text-bad">{{ error }}</div>

    <div class="flex flex-wrap gap-2" role="group" aria-label="Show tests">
      <button v-for="f in (['all', 'todo', 'done'] as const)" :key="f" class="btn-sm" :class="filter === f ? 'btn-primary' : 'btn-soft'" :aria-pressed="filter === f" @click="filter = f">
        {{ f === 'all' ? 'All tests' : f === 'todo' ? 'Not attempted' : 'Attempted' }}
      </button>
    </div>

    <div class="space-y-3">
      <div v-for="g in groups" :key="g.s.id" class="card overflow-hidden">
        <button class="w-full p-4 flex items-center gap-3 text-left" :aria-expanded="!closed.has(g.s.id)" @click="toggle(g.s.id)">
          <span class="h-3 w-3 rounded-full shrink-0" :style="{ background: g.s.color }" />
          <div class="flex-1 min-w-0">
            <div class="font-semibold">{{ g.s.name }}</div>
            <div class="text-sm muted">{{ g.total }} {{ g.total === 1 ? 'test' : 'tests' }} · {{ g.done }} attempted</div>
          </div>
          <component :is="closed.has(g.s.id) ? ChevronRight : ChevronDown" class="h-5 w-5 muted" />
        </button>
        <div v-if="!closed.has(g.s.id)" class="border-t border-line divide-y divide-line">
          <div v-if="!g.rows.length" class="px-4 py-3 text-sm muted">No tests in this view.</div>
          <div v-for="r in g.rows" :id="`t${r.t.test}`" :key="r.t.test" class="px-4 py-3 flex flex-wrap items-center gap-3">
            <div class="h-11 w-11 shrink-0 rounded-xl grid place-items-center font-bold text-sm"
              :class="r.tries ? 'bg-good/15 text-good' : 'bg-surface-2 text-muted'">{{ r.t.test }}</div>
            <div class="flex-1 min-w-[12rem]">
              <div class="font-medium leading-snug">{{ r.t.title }}</div>
              <div class="text-sm muted">
                {{ r.t.count }} questions<span v-if="r.t.date"> · {{ dateLabel(r.t.date) }}</span>
                <span v-if="r.t.scored < r.t.count"> · {{ r.t.count - r.t.scored }} without answer</span>
              </div>
              <div v-if="r.best?.result" class="text-sm mt-0.5 flex items-center gap-1">
                <CheckCircle2 class="h-4 w-4 text-good" />
                Best {{ r.best.result.score }}/{{ r.best.result.maxScore }} ({{ pct(r.best.result.correct, r.best.result.attempted) }}% accuracy)
                <span class="muted">· {{ r.tries }} {{ r.tries === 1 ? 'attempt' : 'attempts' }}</span>
                <router-link :to="`/result/${r.last!.id}`" class="ml-1 text-accent font-semibold">Result</router-link>
              </div>
            </div>
            <div class="flex gap-2 ml-auto">
              <button class="btn-soft btn-sm" :disabled="busy" @click="practise(r.t)"><Zap class="h-4 w-4" />Practise</button>
              <button v-if="r.unfinished" class="btn-primary btn-sm" @click="router.push(`/exam/${r.unfinished.id}`)"><PlayCircle class="h-4 w-4" />Resume</button>
              <button v-else class="btn-primary btn-sm" :disabled="busy" @click="confirm = r.t"><Timer class="h-4 w-4" />Start test</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <Modal :open="!!confirm" :title="confirm ? `Test ${confirm.test} · ${confirm.title}` : ''" @close="confirm = null">
      <div v-if="confirm" class="space-y-3 text-sm">
        <p><b>{{ confirm.count }} questions</b> in <b>{{ testMinutes(confirm.count) }} minutes</b>, on the same screen as the real exam.</p>
        <p>Marking: +{{ APP.marking.correct }} for a correct answer, −{{ Math.abs(APP.marking.wrong) }} for a wrong one, 0 if left blank.
          <span v-if="confirm.scored < confirm.count">{{ confirm.count - confirm.scored }} questions have no answer in the source; they are shown but not scored.</span></p>
        <p class="muted">You can pause by leaving the test; it can be resumed from this page.</p>
        <div class="flex justify-end gap-2 pt-1">
          <button class="btn-ghost" @click="confirm = null">Cancel</button>
          <button class="btn-primary" :disabled="busy" @click="startExam(confirm)"><Timer class="h-4 w-4" />Start test</button>
        </div>
      </div>
    </Modal>
  </div>
</template>
