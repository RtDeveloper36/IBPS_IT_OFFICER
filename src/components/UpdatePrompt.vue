<script setup lang="ts">
import { APP } from '@/config'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { RefreshCw } from 'lucide-vue-next'

const { needRefresh, updateServiceWorker } = useRegisterSW({ immediate: true })
</script>

<template>
  <transition name="fade">
    <div v-if="needRefresh" class="fixed top-3 inset-x-3 sm:inset-x-auto sm:right-4 z-[70] card shadow-xl p-3 flex items-center gap-3 sm:max-w-sm">
      <RefreshCw class="h-5 w-5 text-accent shrink-0" />
      <div class="text-sm flex-1">A new version of {{ APP.name }} is ready. Your progress is kept.</div>
      <button class="btn-primary btn-sm" @click="updateServiceWorker(true)">Reload</button>
    </div>
  </transition>
</template>
