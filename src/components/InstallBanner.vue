<script setup lang="ts">
import { APP } from '@/config'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Download, X, ShieldCheck } from 'lucide-vue-next'
import { kvGet, kvSet } from '@/db'
import { useApp } from '@/stores/app'
import { useInstall } from '@/composables/useInstall'

const app = useApp()
const route = useRoute()
const { deferred, installed, install: doInstall, isStandalone, isIOS } = useInstall()
const dismissed = ref(true)

onMounted(async () => { dismissed.value = await kvGet<boolean>('installDismissed', false) })
const show = computed(() => route.path === '/' && !isStandalone && !installed.value && !dismissed.value && (deferred.value || isIOS))
async function install() {
  if (await doInstall()) app.notify(`Installed. Open ${APP.name} from your home screen.`)
}
async function dismiss() { dismissed.value = true; await kvSet('installDismissed', true) }
</script>

<template>
  <div v-if="show" class="card mb-5 p-4 flex items-start gap-3 border-accent/40 bg-accent-soft/40">
    <ShieldCheck class="h-6 w-6 text-accent shrink-0 mt-0.5" />
    <div class="flex-1 text-sm">
      <div class="font-semibold text-[15px]">Install {{ APP.name }} on this device</div>
      <p class="muted mt-0.5">It opens like an app, works offline and keeps your progress safer.
        <span v-if="isIOS && !deferred">Tap <b>Share</b> → <b>Add to Home Screen</b>.</span></p>
    </div>
    <button v-if="deferred" class="btn-primary btn-sm" @click="install"><Download class="h-4 w-4" />Install</button>
    <button class="btn-ghost btn-sm" aria-label="Dismiss" @click="dismiss"><X class="h-4 w-4" /></button>
  </div>
</template>
