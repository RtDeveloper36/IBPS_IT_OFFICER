<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { addDays, dayKey, startOfDay } from '@/lib/dates'

const props = withDefaults(defineProps<{ data: Record<string, number>; weeks?: number; goal?: number }>(), { weeks: 26, goal: 100 })
const emit = defineEmits<{ (e: 'pick', day: string): void }>()

// Show as many whole weeks as fit the card, always ending with the current week.
const CELL = 16, GAP = 3
const wrap = ref<HTMLElement | null>(null)
const fit = ref(12)
let ro: ResizeObserver | undefined
onMounted(() => {
  const measure = (w: number) => { fit.value = Math.max(6, Math.min(props.weeks, Math.floor((w + GAP) / (CELL + GAP)))) }
  if (wrap.value) measure(wrap.value.clientWidth)
  ro = new ResizeObserver(([e]) => measure(e.contentRect.width))
  if (wrap.value) ro.observe(wrap.value)
})
onBeforeUnmount(() => ro?.disconnect())

const cells = computed(() => {
  const today = startOfDay(Date.now())
  const dow = (new Date(today).getDay() + 6) % 7 // Monday = 0
  const start = addDays(today, -(fit.value * 7 - 1) + (6 - dow)) // last column = this week, Monday to Sunday
  const cols: { day: string; v: number; future: boolean }[][] = []
  for (let w = 0; w < fit.value; w++) {
    const col = []
    for (let d = 0; d < 7; d++) {
      const t = addDays(start, w * 7 + d)
      const k = dayKey(t)
      col.push({ day: k, v: props.data[k] ?? 0, future: t > today })
    }
    cols.push(col)
  }
  return cols
})
function level(v: number) {
  if (!v) return 0
  const f = v / props.goal
  return f >= 1 ? 4 : f >= 0.6 ? 3 : f >= 0.3 ? 2 : 1
}
const colors = ['var(--hp-surface-2)', 'color-mix(in srgb, var(--hp-accent) 40%, transparent)', 'color-mix(in srgb, var(--hp-accent) 60%, transparent)', 'color-mix(in srgb, var(--hp-accent) 80%, transparent)', 'var(--hp-accent)']
const todayKey = dayKey()
</script>

<template>
  <div ref="wrap">
    <div class="flex" :style="{ gap: GAP + 'px' }">
      <div v-for="(col, i) in cells" :key="i" class="flex flex-col" :style="{ gap: GAP + 'px' }">
        <button v-for="c in col" :key="c.day" class="rounded-[4px]" :disabled="c.future"
          :class="c.day === todayKey ? 'ring-2 ring-accent/50' : ''"
          :style="{ width: CELL + 'px', height: CELL + 'px', background: c.future ? 'transparent' : colors[level(c.v)] }"
          :title="`${c.day}: ${c.v} questions`" :aria-label="`${c.day}: ${c.v} questions`" @click="emit('pick', c.day)" />
      </div>
    </div>
    <div class="mt-2 flex items-center gap-1.5 text-xs text-muted">
      Less <span v-for="l in 5" :key="l" class="h-3 w-3 rounded-[3px]" :style="{ background: colors[l - 1] }" /> More
    </div>
  </div>
</template>
