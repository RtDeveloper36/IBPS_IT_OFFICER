<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useApp } from '@/stores/app'
import { loadExpectedIndex, loadExpected } from '@/lib/content'
import { questionHistory, startTimedTest, type QHistory } from '@/lib/sets'
import { shuffle } from '@/lib/sessions'
import type { ExpectedIndex, Question } from '@/lib/types'
import { APP, testMinutes, markingText } from '@/config'
import SetBuilder from '@/components/SetBuilder.vue'
import { Sparkles, Timer, ChevronDown, ChevronRight, Info } from 'lucide-vue-next'

const app = useApp()
const idx = ref<ExpectedIndex | null>(null)
const bySubject = ref<Record<string, Question[]>>({})
const hist = ref<Map<string, QHistory>>(new Map())
const error = ref('')
const open = ref<string | null>(null)
const builder = ref<{ title: string; pool: Question[] } | null>(null)

/** Questions per subject in the full mock (src/config.ts). */
const MOCK_WEIGHTS = APP.mockWeights

onMounted(async () => {
  try {
    idx.value = await loadExpectedIndex()
    const lists = await Promise.all(idx.value.subjects.map((s) => loadExpected(s.subject)))
    bySubject.value = Object.fromEntries(idx.value.subjects.map((s, i) => [s.subject, lists[i]]))
  } catch (e: any) { error.value = e?.message ?? 'Could not load the expected questions' }
  hist.value = await questionHistory()
})

const topicTitle = computed(() => {
  const m = new Map<string, string>()
  for (const s of idx.value?.subjects ?? []) for (const [id, title] of Object.entries(s.titles ?? {})) m.set(id, title)
  return m
})
const subjects = computed(() => app.subjects.map((s) => {
  const qs = bySubject.value[s.id] ?? []
  const seen = qs.filter((q) => hist.value.has(q.id))
  const correct = seen.filter((q) => hist.value.get(q.id)!.last === 'correct').length
  const topics = new Map<string, Question[]>()
  for (const q of qs) { const t = q.expected!.topic; topics.set(t, [...(topics.get(t) ?? []), q]) }
  return { s, qs, seen: seen.length, correct, topics: [...topics.entries()] }
}))
const total = computed(() => subjects.value.reduce((n, x) => n + x.qs.length, 0))

function mockIds(): string[] {
  const ids: string[] = []
  for (const x of subjects.value) {
    const want = MOCK_WEIGHTS[x.s.id] ?? 0
    if (!want || !x.qs.length) continue
    // unseen questions first, then the ones got wrong, then the rest
    const rank = (q: Question) => { const h = hist.value.get(q.id); return !h ? 0 : h.last !== 'correct' ? 1 : 2 }
    const pool = shuffle(x.qs).sort((a, b) => rank(a) - rank(b))
    ids.push(...pool.slice(0, want).map((q) => q.id))
  }
  return shuffle(ids)
}
const mockSize = computed(() => subjects.value.reduce((n, x) => n + Math.min(MOCK_WEIGHTS[x.s.id] ?? 0, x.qs.length), 0))
async function startMock() {
  const ids = mockIds()
  await startTimedTest(ids, `Full mock test (${ids.length} questions)`, testMinutes(ids.length), { kind: 'expected', label: 'Full mock' })
}
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2"><Sparkles class="h-7 w-7 text-accent" />Question Bank</h1>
      <p class="muted mt-1">{{ total }} questions, subject-wise and topic-wise, each with its answer and explanation.</p>
    </div>

    <div class="card card-pad flex gap-3 text-sm">
      <Info class="h-5 w-5 shrink-0 text-accent mt-0.5" />
      <p>Every subject and topic runs on the <b>real exam screen</b>: read the instructions, start the test, move with the question palette, use Mark for Review, and submit when you are ready.
        You then get your score, the correct answers and explanations. Timer: {{ APP.secondsPerQuestion }} seconds per question, {{ markingText() }} marking. Open <b>By topic</b> to take a test on one topic.</p>
    </div>

    <div v-if="error" class="card card-pad text-bad">{{ error }}</div>

    <div class="card card-pad flex flex-wrap items-center gap-4">
      <Timer class="h-8 w-8 text-accent shrink-0" />
      <div class="flex-1 min-w-[14rem]">
        <div class="font-semibold">Full mock test</div>
        <div class="text-sm muted">{{ mockSize }} questions on the exam screen in {{ testMinutes(mockSize) }} minutes, from every subject. Questions you have not seen come first.</div>
      </div>
      <button class="btn-primary" :disabled="mockSize < 10" @click="startMock"><Timer class="h-5 w-5" />Start mock</button>
    </div>

    <div class="space-y-3">
      <div v-for="x in subjects" :key="x.s.id" class="card overflow-hidden">
        <div class="p-4 flex flex-wrap items-center gap-3">
          <span class="h-3 w-3 rounded-full shrink-0" :style="{ background: x.s.color }" />
          <div class="flex-1 min-w-[12rem]">
            <div class="font-semibold">{{ x.s.name }}</div>
            <div v-if="x.qs.length" class="text-sm muted">{{ x.qs.length }} questions · {{ x.seen }} practised<span v-if="x.seen"> · {{ pct(x.correct, x.seen) }}% correct</span></div>
            <div v-else class="text-sm muted">Being written – coming soon</div>
            <div v-if="x.qs.length" class="mt-2 h-1.5 rounded-full bg-surface-2 overflow-hidden max-w-sm"><div class="h-full bg-accent rounded-full" :style="{ width: pct(x.seen, x.qs.length) + '%' }" /></div>
          </div>
          <template v-if="x.qs.length">
            <button class="btn-ghost btn-sm" :aria-expanded="open === x.s.id" @click="open = open === x.s.id ? null : x.s.id">
              <component :is="open === x.s.id ? ChevronDown : ChevronRight" class="h-4 w-4" />By topic
            </button>
            <button class="btn-primary btn-sm" @click="builder = { title: `${x.s.name} – test`, pool: x.qs }"><Timer class="h-4 w-4" />Start test</button>
          </template>
        </div>
        <div v-if="open === x.s.id" class="border-t border-line divide-y divide-line">
          <div v-for="[tid, qs] in x.topics" :key="tid" class="px-4 py-2.5 flex items-center gap-3">
            <span class="flex-1 min-w-0 truncate text-sm">{{ topicTitle.get(tid) ?? tid }}</span>
            <span class="text-xs muted tabular-nums">{{ qs.filter((q) => hist.has(q.id)).length }}/{{ qs.length }}</span>
            <button class="btn-soft btn-sm" @click="builder = { title: `${x.s.name} – ${topicTitle.get(tid) ?? 'Topic'} – test`, pool: qs }"><Timer class="h-4 w-4" />Start test</button>
          </div>
        </div>
      </div>
    </div>

    <SetBuilder :open="!!builder" :title="builder?.title ?? ''" :pool="builder?.pool ?? []" :history="hist" source-kind="expected" @close="builder = null" />
  </div>
</template>
