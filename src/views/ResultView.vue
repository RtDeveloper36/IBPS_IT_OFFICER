<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { db } from '@/db'
import { useApp } from '@/stores/app'
import { getQuestions } from '@/lib/content'
import { countedAnswer, outcomeOf } from '@/lib/scoring'
import { startPractice, paperHome } from '@/lib/sets'
import { fmtDuration, fmtDate } from '@/lib/dates'
import type { Question, TestSession } from '@/lib/types'
import ProgressRing from '@/components/ProgressRing.vue'
import { pct } from '@/components/ui'
import { ListChecks, RotateCcw, SkipForward, ArrowLeft } from 'lucide-vue-next'

const app = useApp()
const route = useRoute()
const router = useRouter()
const s = ref<TestSession | null>(null)
const qs = ref<Question[]>([])

onMounted(async () => {
  s.value = (await db.sessions.get(String(route.params.id))) ?? null
  if (!s.value) { router.replace('/'); return }
  if (s.value.status !== 'submitted') { router.replace(`/${s.value.mode === 'exam' ? 'exam' : 'practice'}/${s.value.id}`); return }
  qs.value = await getQuestions(s.value.questionIds)
})
const r = computed(() => s.value?.result)
const outcomes = computed(() => qs.value.map((q) => ({ q, o: outcomeOf(q, s.value?.mode === 'exam' ? countedAnswer(s.value!.states[q.id], s.value!.answers[q.id]) : (s.value?.answers[q.id] ?? null)) })))
const wrongIds = computed(() => outcomes.value.filter((x) => x.o === 'wrong').map((x) => x.q.id))
const skipIds = computed(() => outcomes.value.filter((x) => x.o === 'skipped').map((x) => x.q.id))
const subjRows = computed(() => Object.entries(r.value?.bySubject ?? {}).map(([id, v]) => ({ s: app.subjectById[id], ...v })).sort((a, b) => b.total - a.total))
const avgTime = computed(() => (r.value && r.value.attempted ? Math.round(r.value.timeTaken / r.value.attempted) : 0))
const weakest = computed(() => [...subjRows.value].filter((x) => x.correct + x.wrong >= 3).sort((a, b) => a.correct / (a.correct + a.wrong) - b.correct / (b.correct + b.wrong)).slice(0, 2))
</script>

<template>
  <div v-if="s && r" class="space-y-6">
    <button class="btn-ghost btn-sm -ml-2" @click="router.push(paperHome(s.paperId, '/tests'))"><ArrowLeft class="h-4 w-4" />Back</button>
    <div>
      <h1 class="text-2xl font-bold tracking-tight">{{ s.title }}</h1>
      <p class="muted"><template v-if="app.settings.name">{{ app.settings.name }} · </template>{{ s.mode === 'exam' ? 'Mock test' : 'Practice' }} · {{ fmtDate(s.submittedAt ?? s.startedAt) }}</p>
    </div>

    <div class="grid gap-4 md:grid-cols-3">
      <div class="card card-pad flex items-center gap-5 md:col-span-2">
        <ProgressRing :value="Math.max(0, r.score)" :max="r.maxScore" :size="132" :stroke="12">
          <div><div class="text-3xl font-bold">{{ r.score }}</div><div class="text-xs muted">of {{ r.maxScore }}</div></div>
        </ProgressRing>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 flex-1">
          <div><div class="text-2xl font-bold text-good">{{ r.correct }}</div><div class="text-sm muted">Correct</div></div>
          <div><div class="text-2xl font-bold text-bad">{{ r.wrong }}</div><div class="text-sm muted">Wrong</div></div>
          <div><div class="text-2xl font-bold">{{ r.skipped }}</div><div class="text-sm muted">Skipped</div></div>
          <div><div class="text-2xl font-bold">{{ r.accuracy }}%</div><div class="text-sm muted">Accuracy</div></div>
          <div><div class="text-2xl font-bold">{{ fmtDuration(r.timeTaken) }}</div><div class="text-sm muted">Time taken</div></div>
          <div><div class="text-2xl font-bold">{{ avgTime }}s</div><div class="text-sm muted">Per answer</div></div>
        </div>
      </div>
      <div class="card card-pad space-y-2">
        <h2 class="section-title">Next steps</h2>
        <router-link :to="`/review/${s.id}`" class="btn-primary w-full"><ListChecks class="h-5 w-5" />Review answers</router-link>
        <button class="btn-soft w-full" :disabled="!wrongIds.length" @click="startPractice(wrongIds, `${s.title} – wrong answers`, { kind: 'retry', label: 'Wrong answers' })"><RotateCcw class="h-5 w-5" />Retry {{ wrongIds.length }} wrong</button>
        <button class="btn-soft w-full" :disabled="!skipIds.length" @click="startPractice(skipIds, `${s.title} – skipped`, { kind: 'retry', label: 'Skipped' })"><SkipForward class="h-5 w-5" />Try {{ skipIds.length }} skipped</button>
        <p v-if="s.mode === 'exam'" class="text-xs muted pt-1">{{ wrongIds.length }} added to your Error list and {{ skipIds.length }} to your Skip list. They will come back for revision after 1, 3, 7, 15 and 30 days.</p>
      </div>
    </div>

    <div v-if="weakest.length" class="card card-pad bg-warn/5 border-warn/30 text-sm">
      <b>Focus next on:</b> {{ weakest.map((w) => `${w.s?.name} (${pct(w.correct, w.correct + w.wrong)}%)`).join(', ') }}.
    </div>

    <div class="card card-pad overflow-x-auto">
      <h2 class="section-title mb-3">Subject-wise</h2>
      <table class="w-full text-sm min-w-[520px]">
        <thead><tr class="text-left muted border-b border-line"><th class="py-2 font-medium">Subject</th><th class="font-medium text-right">Qs</th><th class="font-medium text-right">Correct</th><th class="font-medium text-right">Wrong</th><th class="font-medium text-right">Skipped</th><th class="font-medium text-right">Score</th><th class="font-medium text-right">Accuracy</th></tr></thead>
        <tbody>
          <tr v-for="x in subjRows" :key="x.s?.id" class="border-b border-line last:border-0">
            <td class="py-2.5"><span class="inline-block h-2.5 w-2.5 rounded-full mr-2" :style="{ background: x.s?.color }" />{{ x.s?.name }}</td>
            <td class="text-right">{{ x.total }}</td><td class="text-right text-good">{{ x.correct }}</td><td class="text-right text-bad">{{ x.wrong }}</td>
            <td class="text-right">{{ x.skipped }}</td><td class="text-right font-semibold">{{ x.score }}</td>
            <td class="text-right">{{ x.correct + x.wrong ? pct(x.correct, x.correct + x.wrong) + '%' : '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
