<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { db } from '@/db'
import { useApp } from '@/stores/app'
import { getQuestions, qLabel } from '@/lib/content'
import { startPractice } from '@/lib/sets'
import type { Bookmark, Question } from '@/lib/types'
import QuestionBody from '@/components/QuestionBody.vue'
import VerifyNote from '@/components/VerifyNote.vue'
import { Zap, Trash2, BookmarkX } from 'lucide-vue-next'

const app = useApp()
const items = ref<{ b: Bookmark; q: Question }[]>([])
const reveal = ref<Set<string>>(new Set())
onMounted(async () => {
  const bs = (await db.bookmarks.toArray()).sort((a, b) => b.at - a.at)
  const qs = await getQuestions(bs.map((b) => b.qid))
  const m = new Map(qs.map((q) => [q.id, q]))
  items.value = bs.filter((b) => m.has(b.qid)).map((b) => ({ b, q: m.get(b.qid)! }))
})
async function saveNote(b: Bookmark) { await db.bookmarks.put({ ...b }); app.notify('Note saved') }
async function remove(qid: string) { await db.bookmarks.delete(qid); items.value = items.value.filter((x) => x.q.id !== qid) }
function toggle(id: string) { const s = new Set(reveal.value); s.has(id) ? s.delete(id) : s.add(id); reveal.value = s }
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex-1"><h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Bookmarks</h1><p class="muted">Questions you saved.</p></div>
      <button class="btn-primary" :disabled="!items.length" @click="startPractice(items.map((x) => x.q.id), 'Bookmarked questions', { kind: 'bookmarks', label: 'Bookmarks' })"><Zap class="h-4 w-4" />Practise all</button>
    </div>
    <div v-if="!items.length" class="card card-pad text-center space-y-2"><BookmarkX class="h-10 w-10 mx-auto text-muted" /><p class="muted">Tap the bookmark icon on any question to save it here.</p></div>
    <article v-for="x in items" :key="x.q.id" class="card card-pad space-y-3">
      <div class="flex items-center gap-2">
        <span class="chip bg-accent-soft text-accent">{{ qLabel(x.q) }}</span>
        <span class="chip" :style="{ background: (app.subjectById[x.q.subject]?.color ?? '#888') + '22', color: app.subjectById[x.q.subject]?.color }">{{ app.subjectById[x.q.subject]?.short }}</span>
        <button class="ml-auto btn-ghost btn-sm" aria-label="Remove bookmark" @click="remove(x.q.id)"><Trash2 class="h-4 w-4" /></button>
      </div>
      <QuestionBody :q="x.q" :reveal="reveal.has(x.q.id)" :interactive="false" />
      <VerifyNote v-if="reveal.has(x.q.id)" :q="x.q" />
      <button class="btn-outline btn-sm" @click="toggle(x.q.id)">{{ reveal.has(x.q.id) ? 'Hide answer' : 'Show answer' }}</button>
      <div>
        <label class="label" :for="`note-${x.q.id}`">My note</label>
        <textarea :id="`note-${x.q.id}`" v-model="x.b.note" rows="2" class="input !h-auto py-2 mt-1" placeholder="Add a memory hook or textbook reference…" @blur="saveNote(x.b)" />
      </div>
    </article>
  </div>
</template>
