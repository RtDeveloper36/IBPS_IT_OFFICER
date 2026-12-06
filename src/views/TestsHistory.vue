<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { db } from '@/db'
import { useApp } from '@/stores/app'
import type { TestSession } from '@/lib/types'
import { fmtDate, fmtDuration } from '@/lib/dates'
import { PlayCircle, Trash2, ChevronRight } from 'lucide-vue-next'

const app = useApp()
const list = ref<TestSession[]>([])
const kind = ref<'exam' | 'practice'>('exam')
onMounted(async () => { list.value = (await db.sessions.toArray()).sort((a, b) => b.updatedAt - a.updatedAt) })
const shown = computed(() => list.value.filter((s) => s.mode === kind.value))
async function del(s: TestSession) {
  if (!confirm('Delete this test from your history? Your error and skip lists are not affected.')) return
  await db.sessions.delete(s.id)
  list.value = list.value.filter((x) => x.id !== s.id)
  app.notify('Deleted')
}
const linkOf = (s: TestSession) => s.status === 'submitted' ? `/result/${s.id}` : `/${s.mode === 'exam' ? 'exam' : 'practice'}/${s.id}`
</script>

<template>
  <div class="space-y-5">
    <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">My tests</h1>
    <div class="inline-flex rounded-xl bg-surface-2 p-1">
      <button class="px-4 h-9 rounded-lg text-sm font-semibold" :class="kind === 'exam' ? 'bg-surface shadow-sm' : 'text-muted'" @click="kind = 'exam'">Mock tests</button>
      <button class="px-4 h-9 rounded-lg text-sm font-semibold" :class="kind === 'practice' ? 'bg-surface shadow-sm' : 'text-muted'" @click="kind = 'practice'">Practice sets</button>
    </div>
    <div v-if="!shown.length" class="card card-pad muted text-center">Nothing yet.</div>
    <div class="space-y-2">
      <div v-for="s in shown" :key="s.id" class="card p-4 flex items-center gap-3">
        <router-link :to="linkOf(s)" class="flex-1 min-w-0 flex items-center gap-3">
          <PlayCircle v-if="s.status !== 'submitted'" class="h-6 w-6 text-accent shrink-0" />
          <div class="min-w-0">
            <div class="font-medium truncate">{{ s.title }}</div>
            <div class="text-xs muted">{{ fmtDate(s.startedAt) }} · {{ s.questionIds.length }} questions ·
              <template v-if="s.result">{{ s.result.correct }} correct, {{ s.result.wrong }} wrong · {{ fmtDuration(s.result.timeTaken) }}</template>
              <template v-else>in progress</template></div>
          </div>
        </router-link>
        <div v-if="s.result" class="text-right"><div class="font-bold">{{ s.result.score }}</div><div class="text-[11px] muted">/{{ s.result.maxScore }}</div></div>
        <ChevronRight class="h-4 w-4 text-muted" />
        <button class="btn-ghost btn-sm" aria-label="Delete" @click="del(s)"><Trash2 class="h-4 w-4" /></button>
      </div>
    </div>
  </div>
</template>
