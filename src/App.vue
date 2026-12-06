<script setup lang="ts">
import { APP } from '@/config'
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useApp } from '@/stores/app'
import AppShell from '@/components/AppShell.vue'
import ToastHost from '@/components/ToastHost.vue'
import UpdatePrompt from '@/components/UpdatePrompt.vue'
import { useStudyTimer } from '@/composables/useStudyTimer'

const app = useApp()
const route = useRoute()
const bare = computed(() => !!route.meta.bare)
onMounted(() => app.init())
useStudyTimer()
const reload = () => window.location.reload()
</script>

<template>
  <div v-if="!app.ready" class="grid h-full place-items-center">
    <div class="flex flex-col items-center gap-3 text-muted">
      <img src="/favicon.svg" class="h-12 w-12 animate-pulse" alt="" />
      <span class="text-sm">Loading {{ APP.name }}…</span>
    </div>
  </div>
  <div v-else-if="app.loadError" class="grid h-full place-items-center p-6">
    <div class="card card-pad max-w-md text-center">
      <h1 class="text-lg font-semibold">Could not load the question papers</h1>
      <p class="muted mt-2 text-sm">{{ app.loadError }}. Check your internet connection and reload. Once loaded, the app works offline.</p>
      <button class="btn-primary mt-4" @click="reload">Reload</button>
    </div>
  </div>
  <template v-else>
    <router-view v-if="bare" />
    <AppShell v-else>
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" :key="$route.fullPath" />
        </transition>
      </router-view>
    </AppShell>
  </template>
  <ToastHost />
  <UpdatePrompt />
</template>
