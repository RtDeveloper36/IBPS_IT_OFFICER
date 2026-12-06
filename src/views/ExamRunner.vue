<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { db } from '@/db'
import { useApp } from '@/stores/app'
import { getQuestions } from '@/lib/content'
import { saveSession } from '@/lib/sessions'
import { paperHome } from '@/lib/sets'
import { scoreSession } from '@/lib/scoring'
import { recordExam } from '@/lib/progress'
import { fmtClock } from '@/lib/dates'
import type { Question, QState, TestSession } from '@/lib/types'
import QuestionBody from '@/components/QuestionBody.vue'
import Modal from '@/components/Modal.vue'
import { LayoutGrid, ChevronLeft, ChevronRight, User, Clock, X } from 'lucide-vue-next'

const app = useApp()
const route = useRoute()
const router = useRouter()
const s = ref<TestSession | null>(null)
const qs = ref<Question[]>([])
const sel = ref<string | null>(null)
const agreed = ref(false)
const paletteOpen = ref(false)
const submitOpen = ref(false)
const leaveOpen = ref(false)
const submitting = ref(false)
const scroller = ref<HTMLElement | null>(null)
let timer: number | undefined
let saveTick = 0

onMounted(async () => {
  const found = await db.sessions.get(String(route.params.id))
  if (!found) { router.replace('/'); return }
  if (found.status === 'submitted') { router.replace(`/result/${found.id}`); return }
  // Load the questions before showing the session, so nothing renders against an empty list.
  qs.value = await getQuestions(found.questionIds)
  s.value = found
  if (found.status === 'running') begin()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => { clearInterval(timer); window.removeEventListener('keydown', onKey); if (s.value && s.value.status === 'running') saveSession(s.value) })

const q = computed(() => qs.value[s.value?.current ?? 0])
const total = computed(() => qs.value.length)
const counts = computed(() => {
  const c: Record<QState, number> = { nv: 0, na: 0, a: 0, m: 0, am: 0 }
  if (s.value) for (const id of s.value.questionIds) c[s.value.states[id] ?? 'nv']++
  return c
})
const lowTime = computed(() => (s.value?.timeLeft ?? 0) <= 300)
const midTime = computed(() => (s.value?.timeLeft ?? 0) <= 600)

function visit(i: number) {
  if (!s.value || !qs.value.length) return
  s.value.current = Math.max(0, Math.min(total.value - 1, i))
  const id = qs.value[s.value.current].id
  if (s.value.states[id] === 'nv') s.value.states[id] = 'na'
  sel.value = s.value.answers[id] ?? null
  paletteOpen.value = false
  saveSession(s.value)
}
function begin() {
  if (!s.value) return
  if (s.value.status !== 'running') { s.value.status = 'running'; s.value.startedAt = Date.now() }
  visit(s.value.current)
  clearInterval(timer)
  timer = window.setInterval(() => {
    if (!s.value || s.value.status !== 'running') return
    s.value.timeLeft = Math.max(0, s.value.timeLeft - 1)
    const id = q.value?.id
    if (id && document.visibilityState === 'visible') s.value.timeSpent[id] = (s.value.timeSpent[id] ?? 0) + 1
    if (++saveTick % 5 === 0) saveSession(s.value)
    if (s.value.timeLeft <= 0) finish(true)
  }, 1000)
}
function setState(st: QState) { if (s.value && q.value) s.value.states[q.value.id] = st }
function saveNext() {
  if (!s.value || !q.value) return
  if (sel.value) { s.value.answers[q.value.id] = sel.value; setState('a') }
  else if (!s.value.answers[q.value.id]) setState('na')
  next()
}
function saveMark() {
  if (!s.value || !q.value) return
  if (sel.value) { s.value.answers[q.value.id] = sel.value; setState('am') } else setState('m')
  next()
}
function markNext() {
  if (!s.value || !q.value) return
  setState(s.value.answers[q.value.id] ? 'am' : 'm')
  next()
}
function clearResp() {
  if (!s.value || !q.value) return
  sel.value = null
  s.value.answers[q.value.id] = null
  setState('na')
  saveSession(s.value)
}
function next() {
  if (!s.value) return
  if (s.value.current < total.value - 1) visit(s.value.current + 1)
  else { saveSession(s.value); paletteOpen.value = true }
}
function back() { if (s.value && s.value.current > 0) visit(s.value.current - 1) }

async function finish(auto = false) {
  if (!s.value || submitting.value) return
  submitting.value = true
  clearInterval(timer)
  const taken = s.value.durationSec - s.value.timeLeft
  s.value.result = scoreSession(qs.value, s.value.answers, s.value.states, s.value.marking, taken)
  s.value.status = 'submitted'
  s.value.submittedAt = Date.now()
  await saveSession(s.value)
  await recordExam(s.value)
  if (auto) app.notify('Time is up – your test was submitted.', 'info')
  router.replace(`/result/${s.value.id}`)
}
function onKey(e: KeyboardEvent) {
  if (!s.value || s.value.status !== 'running' || submitOpen.value) return
  if (['1', '2', '3', '4', '5'].includes(e.key) && Number(e.key) <= Math.max(4, q.value?.options?.length ?? 4)) sel.value = e.key
  else if (e.key === 'ArrowRight') next()
  else if (e.key === 'ArrowLeft') back()
  else if (e.key.toLowerCase() === 's') saveNext()
  else if (e.key.toLowerCase() === 'm') markNext()
}
async function leave() { if (s.value) await saveSession(s.value); router.push(paperHome(s.value?.paperId, '/')) }

const palClass: Record<QState, string> = { nv: 'pal-nv', na: 'pal-na', a: 'pal-a', m: 'pal-m', am: 'pal-am' }
const legend: { k: QState; label: string }[] = [
  { k: 'a', label: 'Answered' }, { k: 'na', label: 'Not Answered' }, { k: 'nv', label: 'Not Visited' },
  { k: 'm', label: 'Marked for Review' }, { k: 'am', label: 'Answered & Marked for Review (will be evaluated)' },
]
const forceLight = computed(() => app.settings.examTheme === 'light')
watch(() => s.value?.status, (st, prev) => { if (st === 'running' && prev === 'instructions') begin() })
watch(() => s.value?.current, () => scroller.value?.scrollTo({ top: 0 }))
</script>

<template>
  <div v-if="s" class="h-full flex flex-col bg-bg text-ink" :class="forceLight ? 'exam-light' : ''">
    <!-- Header -->
    <header class="flex items-center gap-3 px-3 sm:px-5 h-14 bg-[#0f3d3a] text-white shrink-0">
      <img src="/favicon.svg" class="h-8 w-8" alt="" />
      <div class="min-w-0 flex-1">
        <div class="font-semibold truncate text-sm sm:text-base">{{ s.title }}</div>
        <div class="text-[11px] opacity-80 hidden sm:block">Computer Based Test · {{ total }} questions</div>
      </div>
      <div v-if="s.status === 'running'" class="flex items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-lg font-bold tabular-nums"
        :class="lowTime ? 'bg-red-600' : midTime ? 'bg-amber-500 text-black' : 'bg-white/15'" role="timer" aria-live="off">
        <Clock class="h-4 w-4" />{{ fmtClock(s.timeLeft) }}
      </div>
      <div class="hidden sm:flex items-center gap-2 text-sm min-w-0"><span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/20"><User class="h-4 w-4" /></span><span class="truncate max-w-[14rem]">{{ app.settings.name || 'Candidate' }}</span></div>
      <button v-if="s.status === 'running'" class="lg:hidden btn-sm btn bg-white/15 text-white" aria-label="Question palette" @click="paletteOpen = true"><LayoutGrid class="h-5 w-5" /></button>
      <button class="btn-sm btn bg-white/10 text-white" aria-label="Leave test" @click="leaveOpen = true"><X class="h-5 w-5" /></button>
    </header>

    <!-- Instructions -->
    <div v-if="s.status === 'instructions'" class="flex-1 overflow-y-auto">
      <div class="max-w-3xl mx-auto p-4 sm:p-8">
        <div class="card card-pad space-y-4">
          <h1 class="text-xl font-bold">General Instructions</h1>
          <div class="flex flex-wrap gap-x-6 gap-y-1 rounded-xl bg-surface-2 px-4 py-3 text-sm">
            <div><span class="muted">Candidate:</span> <b>{{ app.settings.name || 'Candidate' }}</b></div>
            <div><span class="muted">Test:</span> <b>{{ s.title }}</b></div>
          </div>
          <ol class="list-decimal pl-5 space-y-2 text-[15px] leading-relaxed">
            <li>The test has <b>{{ total }} questions</b> and lasts <b>{{ Math.round(s.durationSec / 60) }} minutes</b>. The clock at the top right counts down. When it reaches zero, the test is submitted automatically.</li>
            <li>Marking: <b>+{{ s.marking.correct }}</b> for a correct answer, <b>{{ s.marking.wrong }}</b> for a wrong answer, 0 for an unanswered question.</li>
            <li>Select an option, then tap <b>Save &amp; Next</b> to save it. An option that is selected but not saved is not counted.</li>
            <li><b>Save &amp; Mark for Review</b> saves your answer and marks it to look at again. It will be evaluated. <b>Mark for Review &amp; Next</b> marks the question without saving a new answer.</li>
            <li>Use the question palette to jump to any question. The colours mean:</li>
          </ol>
          <div class="grid sm:grid-cols-2 gap-3 pl-5">
            <div v-for="l in legend" :key="l.k" class="flex items-center gap-3 text-sm"><span class="pal" :class="palClass[l.k]">7</span>{{ l.label }}</div>
          </div>
          <p class="text-sm muted">Your answers are saved on this device every few seconds. If the device switches off, reopen the app and tap <b>Resume</b>.</p>
          <label class="flex items-start gap-3 rounded-xl border border-line p-3 cursor-pointer">
            <input v-model="agreed" type="checkbox" class="mt-1 h-5 w-5 accent-[var(--hp-accent)]" />
            <span class="text-[15px]">I have read and understood the instructions. I am ready to begin.</span>
          </label>
          <div class="flex justify-end"><button class="btn-primary" :disabled="!agreed" @click="s.status = 'running'">Start test</button></div>
        </div>
      </div>
    </div>

    <!-- Running -->
    <div v-else class="flex-1 min-h-0 flex">
      <section class="flex-1 min-w-0 flex flex-col">
        <div class="flex items-center gap-3 px-4 sm:px-6 h-12 border-b border-line bg-surface shrink-0">
          <div class="font-semibold">Question {{ s.current + 1 }}</div>
          <span class="text-sm muted">of {{ total }}</span>
          <div class="ml-auto text-xs muted hidden sm:block">Shortcuts: 1–4 choose · S save · M mark · ←/→ move</div>
        </div>
        <div ref="scroller" class="flex-1 overflow-y-auto scroll-thin">
          <div class="max-w-4xl mx-auto px-4 sm:px-6 py-5" v-if="q">
            <QuestionBody :q="q" :selected="sel" @select="(k) => (sel = k)" />
          </div>
        </div>
        <div class="shrink-0 border-t border-line bg-surface px-3 sm:px-6 py-3 safe-bottom space-y-2">
          <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
            <button class="btn btn-sm h-11 bg-violet-600 text-white hover:bg-violet-700" @click="markNext">Mark for Review &amp; Next</button>
            <button class="btn btn-sm h-11 bg-amber-500 text-black hover:bg-amber-600" @click="saveMark">Save &amp; Mark for Review</button>
            <button class="btn btn-sm h-11 bg-surface-2 text-ink border border-line" @click="clearResp">Clear Response</button>
            <button class="btn btn-sm h-11 bg-green-600 text-white hover:bg-green-700" @click="saveNext">Save &amp; Next</button>
          </div>
          <div class="flex gap-2">
            <button class="btn-outline btn-sm h-11" :disabled="s.current === 0" @click="back"><ChevronLeft class="h-4 w-4" />Back</button>
            <button class="btn-outline btn-sm h-11" :disabled="s.current === total - 1" @click="next">Next<ChevronRight class="h-4 w-4" /></button>
            <button class="btn btn-sm h-11 ml-auto bg-[#0f3d3a] text-white px-6" @click="submitOpen = true">Submit</button>
          </div>
        </div>
      </section>

      <!-- Palette: side panel on wide screens, drawer on portrait -->
      <transition name="fade"><div v-if="paletteOpen" class="lg:hidden fixed inset-0 z-40 bg-black/40" @click="paletteOpen = false" /></transition>
      <aside class="w-80 xl:w-96 shrink-0 border-l border-line bg-surface flex flex-col fixed lg:static inset-y-0 right-0 z-50 transition-transform duration-200"
        :class="paletteOpen ? 'translate-x-0 shadow-2xl' : 'translate-x-full lg:translate-x-0'">
        <div class="p-4 border-b border-line">
          <div class="flex items-center justify-between mb-3"><div class="font-semibold">Question palette</div>
            <button class="lg:hidden btn-ghost btn-sm" aria-label="Close palette" @click="paletteOpen = false"><X class="h-5 w-5" /></button></div>
          <div class="grid grid-cols-2 gap-2 text-xs">
            <div v-for="l in legend" :key="l.k" class="flex items-center gap-2" :class="l.k === 'am' ? 'col-span-2' : ''">
              <span class="pal !h-8 !w-8 text-xs" :class="palClass[l.k]">{{ counts[l.k] }}</span>{{ l.label }}
            </div>
          </div>
        </div>
        <div class="flex-1 overflow-y-auto scroll-thin p-4">
          <div class="grid grid-cols-6 gap-2">
            <button v-for="(id, i) in s.questionIds" :key="id" class="pal" :class="[palClass[s.states[id] ?? 'nv'], i === s.current ? 'outline outline-2 outline-offset-2 outline-accent' : '']"
              :aria-label="`Question ${i + 1}`" @click="visit(i)">{{ i + 1 }}</button>
          </div>
        </div>
        <div class="p-4 border-t border-line"><button class="btn w-full bg-[#0f3d3a] text-white" @click="submitOpen = true">Submit test</button></div>
      </aside>
    </div>

    <Modal :open="submitOpen" title="Submit the test?" @close="submitOpen = false">
      <table class="w-full text-sm">
        <tbody>
          <tr v-for="l in legend" :key="l.k" class="border-b border-line last:border-0">
            <td class="py-2 flex items-center gap-2"><span class="pal !h-7 !w-7 text-[11px]" :class="palClass[l.k]" />{{ l.label }}</td>
            <td class="py-2 text-right font-semibold">{{ counts[l.k] }}</td>
          </tr>
        </tbody>
      </table>
      <p class="mt-3 text-sm muted">Time left: {{ fmtClock(s.timeLeft) }}. After submitting you cannot change your answers.</p>
      <template #footer>
        <button class="btn-ghost" @click="submitOpen = false">Go back</button>
        <button class="btn bg-[#0f3d3a] text-white" :disabled="submitting" @click="finish()">Yes, submit</button>
      </template>
    </Modal>
    <Modal :open="leaveOpen" title="Leave the test?" @close="leaveOpen = false">
      <p class="text-[15px]">Your answers and remaining time are saved. You can resume this test later from Home or the paper page. The clock pauses while you are away.</p>
      <template #footer>
        <button class="btn-ghost" @click="leaveOpen = false">Stay</button>
        <button class="btn-primary" @click="leave">Save and leave</button>
      </template>
    </Modal>
  </div>
</template>
