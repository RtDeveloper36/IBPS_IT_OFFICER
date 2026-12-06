<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { imageUrl } from '@/lib/packs'

/** An image stored inside a pack file. Loads when it comes near the screen; keeps its size while loading. */
const props = withDefaults(defineProps<{ src: string; width: number; height: number; alt?: string; eager?: boolean }>(), { alt: '', eager: false })
const emit = defineEmits<{ (e: 'loaded'): void }>()
const url = ref<string | null>(null)
const failed = ref(false)
const el = ref<HTMLElement | null>(null)
let io: IntersectionObserver | undefined

async function load() {
  if (url.value) return
  try { url.value = await imageUrl(props.src); failed.value = false } catch { failed.value = true }
}
onMounted(() => {
  if (props.eager || !('IntersectionObserver' in window)) { load(); return }
  io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io?.disconnect(); load() } }, { rootMargin: '600px 0px' })
  if (el.value) io.observe(el.value)
})
onBeforeUnmount(() => io?.disconnect())
watch(() => props.src, () => { url.value = null; load() })
</script>

<template>
  <div ref="el" class="relative w-full" :style="{ aspectRatio: `${width} / ${height}` }">
    <img v-if="url" :src="url" :width="width" :height="height" :alt="alt" class="absolute inset-0 h-full w-full" decoding="async" @load="emit('loaded')" />
    <div v-else class="absolute inset-0 grid place-items-center rounded-[inherit] bg-surface-2 text-sm text-muted">
      <span v-if="failed">Could not load – check the internet connection <button class="underline ml-1" @click="load">Retry</button></span>
      <span v-else class="h-5 w-5 animate-spin rounded-full border-2 border-muted/40 border-t-accent" />
    </div>
  </div>
</template>
