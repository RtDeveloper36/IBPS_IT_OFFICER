<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useApp } from '@/stores/app'
import { db } from '@/db'
import { loadExpected, loadExpectedIndex, loadSeriesIndex, loadSeriesTest } from '@/lib/content'
import { questionHistory, startTimedTest, type QHistory } from '@/lib/sets'
import type { Question, SeriesTestMeta, TestSession } from '@/lib/types'
import { APP, testMinutes, markingText } from '@/config'
import SetBuilder from '@/components/SetBuilder.vue'
import Modal from '@/components/Modal.vue'
import { BriefcaseBusiness, Timer, ChevronDown, ChevronRight, Info, PlayCircle, CheckCircle2, Shuffle } from 'lucide-vue-next'

/** Subject id of the Professional Knowledge section (content-src/subjects.json). */
const SUBJECT = 'pro-knowledge'

const app = useApp()
const route = useRoute()
const router = useRouter()
const qs = ref<Question[]>([])
const titles = ref<Record<string, string>>({})
const tests = ref<SeriesTestMeta[]>([])
const sessions = ref<TestSession[]>([])
const hist = ref<Map<string, QHistory>>(new Map())
const error = ref('')
const open = ref<string | null>(null)
const builder = ref<{ title: string; pool: Question[] } | null>(null)
const confirm = ref<SeriesTestMeta | null>(null)
const busy = ref(false)

onMounted(async () => {
  try {
    const [idx, list, series] = await Promise.all([loadExpectedIndex(), loadExpected(SUBJECT), loadSeriesIndex()])
    titles.value = idx.subjects.find((s) => s.subject === SUBJECT)?.titles ?? {}
    qs.value = list
    tests.value = series.tests.filter((t) => t.subject === SUBJECT)
  } catch (e: any) { error.value = e?.message ?? 'Could not load the questions' }
  sessions.value = (await db.sessions.toArray()).filter((s) => s.paperId?.startsWith('pro-'))
  hist.value = await questionHistory()
  const h = route.hash.match(/^#t(\d+)$/)
  if (h) {
    const t = tests.value.find((x) => x.test === Number(h[1]))
    if (t) { open.value = topicOfTest(t); await nextTick(); document.getElementById(`t${h[1]}`)?.scrollIntoView({ block: 'center' }) }
  }
})

const subject = computed(() => app.subjectById[SUBJECT])
const name = computed(() => subject.value?.name ?? 'Professional Knowledge')

/** Tests are titled 'Professional Knowledge – <topic title> – Test n'. */
function topicOfTest(t: SeriesTestMeta): string | null {
  for (const [id, title] of Object.entries(titles.value)) if (t.title.includes(`– ${title}`)) return id
  return null
}

interface Row { t: SeriesTestMeta; best: TestSession | null; last: TestSession | null; unfinished: TestSession | null; tries: number }
function rowOf(t: SeriesTestMeta): Row {
  const mine = sessions.value.filter((s) => s.paperId === `pro-${t.test}`).sort((a, b) => b.startedAt - a.startedAt)
  const done = mine.filter((s) => s.status === 'submitted' && s.result)
  const best = done.slice().sort((a, b) => b.result!.score - a.result!.score)[0] ?? null
  return { t, best, last: done[0] ?? null, unfinished: mine.find((s) => s.mode === 'exam' && s.status !== 'submitted') ?? null, tries: done.length }
}

const topics = computed(() => {
  const by = new Map<string, Question[]>()
  for (const q of qs.value) { const t = q.expected!.topic; by.set(t, [...(by.get(t) ?? []), q]) }
  return [...by.entries()].map(([id, list]) => {
    const seen = list.filter((q) => hist.value.has(q.id))
    const correct = seen.filter((q) => hist.value.get(q.id)!.last === 'correct').length
    const rows = tests.value.filter((t) => topicOfTest(t) === id).map(rowOf)
    return { id, title: titles.value[id] ?? id, qs: list, seen: seen.length, correct, rows, done: rows.filter((r) => r.tries > 0).length }
  })
})
const seenTotal = computed(() => qs.value.filter((q) => hist.value.has(q.id)).length)
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
const shortTitle = (t: SeriesTestMeta) => t.title.replace(/^Professional Knowledge – /, '')

async function startExam(t: SeriesTestMeta) {
  confirm.value = null
  busy.value = true
  try {
    const list = await loadSeriesTest(t.test)
    await startTimedTest(list.map((q) => q.id), shortTitle(t), testMinutes(list.length), { kind: 'pro', label: name.value }, `pro-${t.test}`)
  } catch (e: any) { app.notify(e?.message ?? 'Could not open the test', 'err') } finally { busy.value = false }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2"><BriefcaseBusiness class="h-7 w-7 text-accent" />{{ name }}</h1>
      <p class="muted mt-1">{{ qs.length }} questions in {{ topics.length }} topics, only from your Professional Knowledge PDFs · {{ seenTotal }} practised</p>
    </div>

    <div class="card card-pad flex gap-3 text-sm">
      <Info class="h-5 w-5 shrink-0 text-accent mt-0.5" />
      <p>Every test here runs on the <b>real exam screen</b>: instructions, timer, question palette, Mark for Review and Submit, then your score with the correct answers and explanations.
        {{ APP.secondsPerQuestion }} seconds per question, {{ markingText() }} marking. Open a topic to take its ready-made tests, or use <b>Custom test</b> to pick the number of questions.</p>
    </div>

    <div v-if="error" class="card card-pad text-bad">{{ error }}</div>

    <div v-if="qs.length" class="card card-pad flex flex-wrap items-center gap-4">
      <Shuffle class="h-8 w-8 text-accent shrink-0" />
      <div class="flex-1 min-w-[14rem]">
        <div class="font-semibold">Mixed test from all topics</div>
        <div class="text-sm muted">Choose how many questions; they are drawn from every topic in this section.</div>
      </div>
      <button class="btn-primary" @click="builder = { title: `${name} – mixed test`, pool: qs }"><Timer class="h-5 w-5" />Start test</button>
    </div>

    <div class="space-y-3">
      <div v-for="x in topics" :key="x.id" class="card overflow-hidden">
        <div class="p-4 flex flex-wrap items-center gap-3">
          <span class="h-3 w-3 rounded-full shrink-0" :style="{ background: subject?.color ?? '#7c3aed' }" />
          <div class="flex-1 min-w-[12rem]">
            <div class="font-semibold">{{ x.title }}</div>
            <div class="text-sm muted">{{ x.qs.length }} questions · {{ x.rows.length }} {{ x.rows.length === 1 ? 'test' : 'tests' }} · {{ x.seen }} practised<span v-if="x.seen"> · {{ pct(x.correct, x.seen) }}% correct</span></div>
            <div class="mt-2 h-1.5 rounded-full bg-surface-2 overflow-hidden max-w-sm"><div class="h-full bg-accent rounded-full" :style="{ width: pct(x.seen, x.qs.length) + '%' }" /></div>
          </div>
          <button class="btn-ghost btn-sm" :aria-expanded="open === x.id" @click="open = open === x.id ? null : x.id">
            <component :is="open === x.id ? ChevronDown : ChevronRight" class="h-4 w-4" />Tests
          </button>
          <button class="btn-primary btn-sm" @click="builder = { title: `${name} – ${x.title} – test`, pool: x.qs }"><Timer class="h-4 w-4" />Custom test</button>
        </div>
        <div v-if="open === x.id" class="border-t border-line divide-y divide-line">
          <div v-for="r in x.rows" :id="`t${r.t.test}`" :key="r.t.test" class="px-4 py-3 flex flex-wrap items-center gap-3">
            <div class="flex-1 min-w-[12rem]">
              <div class="font-medium leading-snug">{{ shortTitle(r.t) }}</div>
              <div class="text-sm muted">{{ r.t.count }} questions · {{ testMinutes(r.t.count) }} minutes</div>
              <div v-if="r.best?.result" class="text-sm mt-0.5 flex items-center gap-1">
                <CheckCircle2 class="h-4 w-4 text-good" />
                Best {{ r.best.result.score }}/{{ r.best.result.maxScore }} ({{ pct(r.best.result.correct, r.best.result.attempted) }}% accuracy)
                <span class="muted">· {{ r.tries }} {{ r.tries === 1 ? 'attempt' : 'attempts' }}</span>
                <router-link :to="`/result/${r.last!.id}`" class="ml-1 text-accent font-semibold">Result</router-link>
              </div>
            </div>
            <button v-if="r.unfinished" class="btn-primary btn-sm" @click="router.push(`/exam/${r.unfinished.id}`)"><PlayCircle class="h-4 w-4" />Resume</button>
            <button v-else class="btn-soft btn-sm" :disabled="busy" @click="confirm = r.t"><Timer class="h-4 w-4" />Start test</button>
          </div>
        </div>
      </div>
    </div>

    <SetBuilder :open="!!builder" :title="builder?.title ?? ''" :pool="builder?.pool ?? []" :history="hist" source-kind="pro" @close="builder = null" />

    <Modal :open="!!confirm" :title="confirm ? shortTitle(confirm) : ''" @close="confirm = null">
      <div v-if="confirm" class="space-y-3 text-sm">
        <p><b>{{ confirm.count }} questions</b> in <b>{{ testMinutes(confirm.count) }} minutes</b>, on the same screen as the real exam.</p>
        <p>Marking: +{{ APP.marking.correct }} for a correct answer, −{{ Math.abs(APP.marking.wrong) }} for a wrong one, 0 if left blank.</p>
        <p class="muted">You can pause by leaving the test; resume it from this page.</p>
        <div class="flex justify-end gap-2 pt-1">
          <button class="btn-ghost" @click="confirm = null">Cancel</button>
          <button class="btn-primary" :disabled="busy" @click="startExam(confirm)"><Timer class="h-4 w-4" />Start test</button>
        </div>
      </div>
    </Modal>
  </div>
</template>
