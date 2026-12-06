<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Question } from '@/lib/types'
import { renderMd } from '@/lib/markdown'
import { effectiveAnswer, isScorable } from '@/lib/content'
import { useApp } from '@/stores/app'
import { Check, X, ZoomIn } from 'lucide-vue-next'
import PackImage from '@/components/PackImage.vue'

const props = withDefaults(defineProps<{
  q: Question
  selected?: string | null
  reveal?: boolean
  interactive?: boolean
  compact?: boolean
}>(), { selected: null, reveal: false, interactive: true, compact: false })
const emit = defineEmits<{ (e: 'select', key: string): void }>()

const html = computed(() => renderMd(props.q.stem))
const correct = computed(() => effectiveAnswer(props.q))
// most questions have four options; a few coaching-test questions have a fifth ('e) none')
const keys = computed(() => (props.q.options?.length ?? 0) > 4 ? props.q.options.map((_, i) => String(i + 1)) : ['1', '2', '3', '4'])
const app = useApp()
const zoom = ref(false)
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') zoom.value = false }
watch(zoom, (z) => (z ? window.addEventListener('keydown', onKey) : window.removeEventListener('keydown', onKey)))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
/** Show paper images so their printed text matches the app's question text size (Settings → text size),
 *  instead of stretching small crops across the screen. textScale is measured per image at build time. */
const imgMax = computed(() => Math.round((props.q.imageW ?? 800) * (props.q.textScale ?? 0.8) * (app.settings.readingSize / 18)))

function cls(k: string) {
  const chosen = props.selected === k
  if (props.reveal && isScorable(props.q)) {
    if (k === correct.value) return 'border-good bg-good/10 ring-1 ring-good/40'
    if (chosen) return 'border-bad bg-bad/10 ring-1 ring-bad/40'
    return 'border-line opacity-80'
  }
  return chosen ? 'border-accent bg-accent-soft ring-2 ring-accent/40' : 'border-line hover:bg-surface-2'
}
function pick(k: string) { if (props.interactive && !props.reveal) emit('select', k) }
</script>

<template>
  <div>
    <div v-if="q.display === 'image' && q.image" class="q-img-wrap relative group">
      <div class="q-img cursor-zoom-in overflow-hidden" :style="{ maxWidth: `min(100%, ${imgMax}px)` }" @click="zoom = true">
        <PackImage :src="q.image" :width="q.imageW ?? 800" :height="q.imageH ?? 200" :alt="`Question ${q.n}`" eager />
      </div>
      <button type="button" class="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg bg-black/5 text-black/60 opacity-70 hover:opacity-100"
        aria-label="Zoom question" @click="zoom = true"><ZoomIn class="h-4 w-4" /></button>
    </div>
    <div v-else class="q-text" v-html="html" />

    <div class="mt-4" :class="q.display === 'image' ? 'grid grid-cols-2 sm:grid-cols-4 gap-2.5' : 'space-y-2.5'">
      <button v-for="(k, i) in keys" :key="k" type="button"
        class="w-full flex items-center gap-3 rounded-xl border text-left transition"
        :class="[cls(k), q.display === 'image' ? 'min-h-14 px-4 justify-center' : 'min-h-14 px-3.5 py-2.5', interactive && !reveal ? 'cursor-pointer' : 'cursor-default']"
        :aria-pressed="selected === k" @click="pick(k)">
        <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-bold"
          :class="selected === k && !reveal ? 'border-accent bg-accent text-accent-ink' : 'border-line'">
          {{ q.labels[i] }}
        </span>
        <span v-if="q.display === 'text'" class="flex-1 text-[calc(var(--hp-reading)-1px)] leading-snug">{{ q.options[i] }}</span>
        <span v-else class="font-medium">Option {{ q.labels[i] }}</span>
        <template v-if="reveal && isScorable(q)">
          <Check v-if="k === correct" class="h-5 w-5 text-good shrink-0" />
          <X v-else-if="selected === k" class="h-5 w-5 text-bad shrink-0" />
        </template>
      </button>
    </div>
    <Teleport to="body">
      <div v-if="zoom && q.image" class="fixed inset-0 z-[90] bg-black/80 flex flex-col" @click.self="zoom = false">
        <div class="flex justify-end p-3"><button class="btn btn-sm bg-white/15 text-white" aria-label="Close zoom" @click="zoom = false"><X class="h-5 w-5" />Close</button></div>
        <div class="flex-1 overflow-auto p-3" @click.self="zoom = false">
          <div class="mx-auto rounded-lg bg-white overflow-hidden" :style="{ width: `clamp(${q.imageW}px, 100%, ${(q.imageW ?? 800) * 2}px)` }">
            <PackImage :src="q.image" :width="q.imageW ?? 800" :height="q.imageH ?? 200" eager />
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
