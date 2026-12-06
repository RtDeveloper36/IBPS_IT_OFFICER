<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Modal from './Modal.vue'
import type { Question } from '@/lib/types'
import type { QHistory } from '@/lib/sets'
import { startTimedTest } from '@/lib/sets'
import { shuffle } from '@/lib/sessions'
import { Timer } from 'lucide-vue-next'
import { testMinutes, markingText } from '@/config'

const props = defineProps<{ open: boolean; title: string; pool: Question[]; history: Map<string, QHistory>; sourceKind: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const count = ref<number | 'all'>(20)
const filter = ref<'all' | 'unseen' | 'wrong'>('all')
const order = ref<'random' | 'year'>('random')
const years = ref<number[]>([])

const allYears = computed(() => [...new Set(props.pool.map((q) => q.year))].sort((a, b) => b - a))
watch(() => props.open, (o) => { if (o) years.value = [...allYears.value] })

const filtered = computed(() => props.pool.filter((q) => {
  if (!years.value.includes(q.year)) return false
  const h = props.history.get(q.id)
  if (filter.value === 'unseen') return !h
  if (filter.value === 'wrong') return !!h && h.wrong > 0
  return true
}))
const chosen = computed(() => {
  let list = order.value === 'random' ? shuffle(filtered.value) : [...filtered.value].sort((a, b) => b.year - a.year || a.n - b.n)
  if (count.value !== 'all') list = list.slice(0, count.value)
  return list
})
function toggleYear(y: number) {
  years.value = years.value.includes(y) ? years.value.filter((x) => x !== y) : [...years.value, y]
}
async function go() {
  const ids = chosen.value.map((q) => q.id)
  const src = { kind: props.sourceKind, label: props.title }
  await startTimedTest(ids, props.title, testMinutes(ids.length), src)
  emit('close')
}
</script>

<template>
  <Modal :open="open" :title="title" @close="emit('close')">
    <div class="space-y-5">
      <div class="card p-3 flex gap-3 items-start">
        <Timer class="h-5 w-5 text-accent shrink-0 mt-0.5" />
        <div class="text-sm"><div class="font-semibold">Real exam screen</div>
          <div class="muted">Instructions, then the test with a timer, question palette and Mark for Review. Submit whenever you are done to see your score and the answers. {{ markingText() }} marking.</div></div>
      </div>
      <div>
        <div class="label mb-2">Questions</div>
        <div class="flex flex-wrap gap-2">
          <button v-for="c in [10, 20, 30, 50, 'all']" :key="c" class="btn-sm btn" :class="count === c ? 'bg-accent text-accent-ink' : 'bg-surface-2'" @click="count = c as any">{{ c === 'all' ? 'All' : c }}</button>
        </div>
      </div>
      <div>
        <div class="label mb-2">Which questions</div>
        <div class="flex flex-wrap gap-2">
          <button class="btn-sm btn" :class="filter === 'all' ? 'bg-accent text-accent-ink' : 'bg-surface-2'" @click="filter = 'all'">All</button>
          <button class="btn-sm btn" :class="filter === 'unseen' ? 'bg-accent text-accent-ink' : 'bg-surface-2'" @click="filter = 'unseen'">Not attempted yet</button>
          <button class="btn-sm btn" :class="filter === 'wrong' ? 'bg-accent text-accent-ink' : 'bg-surface-2'" @click="filter = 'wrong'">Got wrong before</button>
        </div>
      </div>
      <div v-if="allYears.length > 1">
        <div class="label mb-2">Years</div>
        <div class="flex flex-wrap gap-2">
          <button v-for="y in allYears" :key="y" class="btn-sm btn" :class="years.includes(y) ? 'bg-accent-soft text-accent ring-1 ring-accent/40' : 'bg-surface-2 text-muted'" @click="toggleYear(y)">{{ y }}</button>
        </div>
      </div>
      <div v-if="allYears.length > 1">
        <div class="label mb-2">Order</div>
        <div class="flex gap-2">
          <button class="btn-sm btn" :class="order === 'random' ? 'bg-accent text-accent-ink' : 'bg-surface-2'" @click="order = 'random'">Shuffle</button>
          <button class="btn-sm btn" :class="order === 'year' ? 'bg-accent text-accent-ink' : 'bg-surface-2'" @click="order = 'year'">By year</button>
        </div>
      </div>
    </div>
    <template #footer>
      <span class="mr-auto self-center text-sm muted">{{ chosen.length }} of {{ filtered.length }} questions · {{ testMinutes(chosen.length) }} min</span>
      <button class="btn-ghost" @click="emit('close')">Cancel</button>
      <button class="btn-primary" :disabled="!chosen.length" @click="go"><Timer class="h-4 w-4" />Start test</button>
    </template>
  </Modal>
</template>
