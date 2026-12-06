<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { X } from 'lucide-vue-next'
const props = defineProps<{ open: boolean; title?: string; wide?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') emit('close') }
watch(() => props.open, (o) => (o ? window.addEventListener('keydown', onKey) : window.removeEventListener('keydown', onKey)), { immediate: true })
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[80] bg-black/40 grid place-items-end sm:place-items-center p-0 sm:p-4" @click.self="emit('close')">
        <div role="dialog" aria-modal="true" class="card w-full max-h-[90vh] overflow-y-auto scroll-thin rounded-b-none sm:rounded-2xl shadow-2xl"
          :class="wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'">
          <div class="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface px-5 h-14">
            <h2 class="font-semibold flex-1 truncate">{{ title }}</h2>
            <button class="btn-ghost btn-sm" aria-label="Close" @click="emit('close')"><X class="h-5 w-5" /></button>
          </div>
          <div class="p-5"><slot /></div>
          <div v-if="$slots.footer" class="sticky bottom-0 border-t border-line bg-surface px-5 py-3 flex gap-2 justify-end"><slot name="footer" /></div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>
