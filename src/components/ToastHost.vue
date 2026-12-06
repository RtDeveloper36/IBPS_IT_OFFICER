<script setup lang="ts">
import { useApp } from '@/stores/app'
import { CheckCircle2, AlertTriangle, Info } from 'lucide-vue-next'
const app = useApp()
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-24 lg:bottom-6 z-[60] flex justify-center px-4">
    <transition name="fade">
      <div v-if="app.toast" :key="app.toast.id" role="status"
        class="pointer-events-auto flex items-center gap-2 rounded-xl bg-ink text-bg px-4 py-3 text-sm font-medium shadow-lg max-w-md">
        <CheckCircle2 v-if="app.toast.kind === 'ok'" class="h-5 w-5 text-emerald-400 dark:text-emerald-600" />
        <AlertTriangle v-else-if="app.toast.kind === 'err'" class="h-5 w-5 text-red-400" />
        <Info v-else class="h-5 w-5 text-sky-400 dark:text-sky-600" />
        {{ app.toast.text }}
      </div>
    </transition>
  </div>
</template>
