<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { qLabel } from '@/lib/content'
import { useApp } from '@/stores/app'
import { allQuestions } from '@/lib/sets'
import type { Question } from '@/lib/types'
import Modal from '@/components/Modal.vue'
import QuestionBody from '@/components/QuestionBody.vue'
import VerifyNote from '@/components/VerifyNote.vue'
import { Search } from 'lucide-vue-next'

const app = useApp()
const all = ref<Question[]>([])
const route = useRoute()
const router = useRouter()
const qtext = ref(String(route.query.q ?? ''))
watch(qtext, () => { router.replace({ query: qtext.value ? { q: qtext.value } : {} }) })
const subject = ref('all')
const open = ref<Question | null>(null)
const show = ref(false)
onMounted(async () => { all.value = await allQuestions() })

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
const results = computed(() => {
  const terms = norm(qtext.value).split(/\s+/).filter((t) => t.length > 1)
  if (!terms.length) return []
  return all.value.filter((q) => (subject.value === 'all' || q.subject === subject.value) && terms.every((t) => norm(q.search).includes(t))).slice(0, 60)
})
function snippet(q: Question) {
  const s = q.search.replace(/\s+/g, ' ')
  const t = norm(qtext.value).split(/\s+/).find((x) => x.length > 1) ?? ''
  const i = Math.max(0, s.toLowerCase().indexOf(t) - 60)
  return (i ? '…' : '') + s.slice(i, i + 180) + '…'
}
</script>

<template>
  <div class="space-y-5">
    <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Search</h1>
    <div class="flex flex-col sm:flex-row gap-2">
      <div class="relative flex-1">
        <Search class="absolute left-3 top-3 h-5 w-5 text-muted" />
        <input v-model="qtext" class="input pl-10" placeholder="e.g. normalization, TCP handshake, deadlock" autofocus aria-label="Search" />
      </div>
      <select v-model="subject" class="input sm:!w-56" aria-label="Subject"><option value="all">All subjects</option><option v-for="s in app.subjects" :key="s.id" :value="s.id">{{ s.name }}</option></select>
    </div>
    <p v-if="qtext && !results.length" class="muted">No questions found.</p>
    <p v-else-if="!qtext" class="muted text-sm">Searches all {{ all.length }} questions in the Question Bank and Test Series.</p>
    <div class="space-y-2">
      <button v-for="q in results" :key="q.id" class="card w-full p-4 text-left hover:border-accent/50" @click="open = q; show = false">
        <div class="flex gap-2 mb-1">
          <span class="chip bg-accent-soft text-accent">{{ qLabel(q) }}</span>
          <span class="chip" :style="{ background: (app.subjectById[q.subject]?.color ?? '#888') + '22', color: app.subjectById[q.subject]?.color }">{{ app.subjectById[q.subject]?.short }}</span>
        </div>
        <p class="text-sm leading-relaxed">{{ snippet(q) }}</p>
      </button>
    </div>
    <Modal :open="!!open" :title="open ? qLabel(open) : ''" wide @close="open = null">
      <template v-if="open">
        <QuestionBody :q="open" :reveal="show" :interactive="false" />
        <div v-if="show" class="mt-3"><VerifyNote :q="open" always /></div>
        <button v-else class="btn-outline btn-sm mt-3" @click="show = true">Show answer</button>
      </template>
    </Modal>
  </div>
</template>
