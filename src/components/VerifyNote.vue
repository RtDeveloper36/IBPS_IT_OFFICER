<script setup lang="ts">
import { computed } from 'vue'
import type { Question } from '@/lib/types'
import { effectiveAnswer, optionLabel, isRemoved } from '@/lib/content'
import { ShieldCheck, ShieldAlert, ShieldQuestion, Ban, Lightbulb } from 'lucide-vue-next'

const props = defineProps<{ q: Question; always?: boolean }>()
const v = computed(() => props.q.verification)
const ans = computed(() => effectiveAnswer(props.q))
const keyL = computed(() => optionLabel(props.q, props.q.key))
const checkedL = computed(() => optionLabel(props.q, v.value.checkedAnswer))
</script>

<template>
  <div v-if="q.expected" class="rounded-xl border border-accent/30 bg-accent-soft/40 p-3 text-sm flex gap-2">
    <Lightbulb class="h-5 w-5 shrink-0 text-accent" />
    <div class="space-y-1 min-w-0">
      <div><b>Answer: {{ optionLabel(q, ans) }}.</b> {{ q.expected.explanation }}</div>
      <div v-if="q.expected.source" class="text-xs muted">Source: {{ q.expected.source }}</div>
    </div>
  </div>
  <div v-else-if="q.series && !q.excluded && !isRemoved(q)" class="rounded-xl border border-accent/30 bg-accent-soft/40 p-3 text-sm flex gap-2">
    <Lightbulb class="h-5 w-5 shrink-0 text-accent" />
    <div class="space-y-1 min-w-0">
      <div><b>Answer: {{ optionLabel(q, ans) }}.</b> <span class="whitespace-pre-line">{{ q.series.explanation }}</span></div>
      <div class="text-xs muted">Test {{ q.series.test }} · {{ q.series.title }}</div>
    </div>
  </div>
  <div v-else-if="q.dropped" class="rounded-xl border border-line bg-surface-2 p-3 text-sm flex gap-2">
    <Ban class="h-5 w-5 shrink-0 text-muted" />
    <div><b>Dropped question.</b> Full marks are given for this question.</div>
  </div>
  <div v-else-if="q.excluded || isRemoved(q)" class="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm flex gap-2">
    <Ban class="h-5 w-5 shrink-0 text-warn" />
    <div><b>Not scored.</b> {{ isRemoved(q) ? 'You removed this question from scoring.' : v.reason }}</div>
  </div>
  <div v-else-if="v.status === 'disputed'" class="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm flex gap-2">
    <ShieldAlert class="h-5 w-5 shrink-0 text-warn" />
    <div>
      <b>Answer under review.</b> The source key says <b>{{ keyL }}</b>; the AI check suggests <b>{{ checkedL }}</b>.
      Scored as <b>{{ optionLabel(q, ans) }}</b>. <span class="muted">{{ v.reason }}</span>
    </div>
  </div>
  <div v-else-if="v.status === 'no-key'" class="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 text-sm flex gap-2">
    <ShieldQuestion class="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
    <div><b>No official key in the source.</b> Answer <b>{{ checkedL }}</b> was worked out by the AI check
      ({{ v.confidence }} confidence). <span class="muted">{{ v.reason }}</span></div>
  </div>
  <div v-else-if="v.status === 'unverified'" class="rounded-xl border border-line bg-surface-2 p-3 text-sm flex gap-2">
    <ShieldQuestion class="h-5 w-5 shrink-0 text-muted" />
    <div><b>Key not independently confirmed.</b> <span class="muted">{{ v.reason }}</span> Check against your textbook.</div>
  </div>
  <div v-else-if="always" class="rounded-xl border border-good/30 bg-good/5 p-3 text-sm flex gap-2">
    <ShieldCheck class="h-5 w-5 shrink-0 text-good" />
    <div><b>Answer verified.</b> The AI check agrees with the key. <span class="muted">{{ v.reason }}</span></div>
  </div>
</template>
