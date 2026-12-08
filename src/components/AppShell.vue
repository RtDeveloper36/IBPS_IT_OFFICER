<script setup lang="ts">
import { APP } from '@/config'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useApp } from '@/stores/app'
import { dueCounts } from '@/lib/progress'
import {
  House, FileStack, RotateCcw, BookOpen, Bookmark, Search, Settings, Sun, Moon, Monitor, ClipboardCheck, History, MoreHorizontal, Sparkles, ClipboardList, BriefcaseBusiness } from 'lucide-vue-next'
import InstallBanner from './InstallBanner.vue'

const app = useApp()
const route = useRoute()
const due = ref(0)
const moreOpen = ref(false)

async function refreshDue() { due.value = (await dueCounts()).due }
onMounted(refreshDue)
watch(() => route.fullPath, () => { refreshDue(); moreOpen.value = false })

const nav = [
  { to: '/', label: 'Home', icon: House, exact: true },
  { to: '/bank', label: 'Question Bank', short: 'Bank', icon: Sparkles },
  { to: '/series', label: 'Test Series', short: 'Tests', icon: ClipboardList },
  { to: '/revise', label: 'Error & Skip Lists', short: 'Revise', icon: RotateCcw, badge: true },
  { to: '/tests', label: 'My Tests', icon: History },
  { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/professional', label: 'Professional Knowledge', short: 'Prof. Knowledge', icon: BriefcaseBusiness },
]
const bottom = [nav[0], nav[1], nav[2], nav[3]]
const more = nav.slice(4)

function isActive(item: { to: string; exact?: boolean }) {
  return item.exact ? route.path === item.to : route.path.startsWith(item.to)
}
const themeIcon = computed(() => (app.theme === 'dark' ? Moon : app.theme === 'light' ? Sun : Monitor))
function cycleTheme() {
  app.theme = app.theme === 'system' ? 'light' : app.theme === 'light' ? 'dark' : 'system'
  app.notify(`Theme: ${app.theme === 'system' ? 'same as device' : app.theme}`, 'info')
}
const pageTitle = computed(() => (route.meta.title as string) || APP.name)
</script>

<template>
  <div class="min-h-full lg:flex">
    <!-- Sidebar (tablet landscape / laptop) -->
    <aside class="hidden lg:flex lg:w-64 xl:w-72 shrink-0 flex-col border-r border-line bg-surface sticky top-0 h-screen">
      <div class="flex items-center gap-3 px-5 h-16 border-b border-line">
        <img src="/favicon.svg" class="h-9 w-9" alt="" />
        <div class="leading-tight">
          <div class="font-bold tracking-tight">{{ APP.name }}</div>
          <div class="text-xs text-muted truncate">{{ app.settings.name ? app.settings.name + ' · ' : '' }}{{ app.settings.examName }}</div>
        </div>
      </div>
      <nav class="flex-1 overflow-y-auto scroll-thin p-3 space-y-1">
        <router-link v-for="item in nav" :key="item.to" :to="item.to"
          class="flex items-center gap-3 rounded-xl px-3 h-11 text-[15px] font-medium transition"
          :class="isActive(item) ? 'bg-accent-soft text-accent' : 'text-ink/80 hover:bg-surface-2'">
          <component :is="item.icon" class="h-5 w-5 shrink-0" />
          <span class="flex-1 truncate">{{ item.label }}</span>
          <span v-if="item.badge && due" class="chip bg-bad text-white">{{ due }}</span>
        </router-link>
      </nav>
      <div class="p-3 border-t border-line">
        <button class="btn-ghost w-full justify-start" @click="cycleTheme">
          <component :is="themeIcon" class="h-5 w-5" />
          <span class="text-sm">Theme: {{ app.theme === 'system' ? 'Auto' : app.theme === 'dark' ? 'Dark' : 'Light' }}</span>
        </button>
      </div>
    </aside>

    <div class="flex-1 min-w-0 flex flex-col">
      <!-- Top bar (portrait tablet / phone) -->
      <header class="lg:hidden sticky top-0 z-30 flex items-center gap-3 h-14 px-4 border-b border-line bg-surface/90 backdrop-blur">
        <img src="/favicon.svg" class="h-8 w-8" alt="" />
        <div class="font-semibold truncate flex-1">{{ pageTitle }}</div>
        <router-link to="/search" class="btn-ghost btn-sm" aria-label="Search"><Search class="h-5 w-5" /></router-link>
        <button class="btn-ghost btn-sm" aria-label="Change theme" @click="cycleTheme"><component :is="themeIcon" class="h-5 w-5" /></button>
      </header>

      <main class="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-8 pb-28 lg:pb-10">
        <InstallBanner />
        <slot />
      </main>
    </div>

    <!-- Bottom tab bar -->
    <nav class="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-line bg-surface/95 backdrop-blur safe-bottom">
      <div class="grid grid-cols-5">
        <router-link v-for="item in bottom" :key="item.to" :to="item.to"
          class="relative flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] font-medium"
          :class="isActive(item) ? 'text-accent' : 'text-muted'">
          <component :is="item.icon" class="h-6 w-6" />
          <span>{{ item.short ?? item.label }}</span>
          <span v-if="item.badge && due" class="absolute top-2 right-[calc(50%-20px)] chip bg-bad text-white px-1.5 py-0 text-[10px]">{{ due }}</span>
        </router-link>
        <button class="flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] font-medium"
          :class="more.some(isActive) ? 'text-accent' : 'text-muted'" @click="moreOpen = !moreOpen">
          <MoreHorizontal class="h-6 w-6" /><span>More</span>
        </button>
      </div>
    </nav>
    <transition name="fade">
      <div v-if="moreOpen" class="lg:hidden fixed inset-0 z-30 bg-black/30" @click="moreOpen = false">
        <div class="absolute bottom-20 right-3 left-3 sm:left-auto sm:w-72 card p-2 shadow-xl" @click.stop>
          <router-link v-for="item in more" :key="item.to" :to="item.to"
            class="flex items-center gap-3 rounded-xl px-3 h-12 font-medium hover:bg-surface-2"
            :class="isActive(item) ? 'text-accent' : ''">
            <component :is="item.icon" class="h-5 w-5" /> {{ item.label }}
          </router-link>
        </div>
      </div>
    </transition>
  </div>
</template>
