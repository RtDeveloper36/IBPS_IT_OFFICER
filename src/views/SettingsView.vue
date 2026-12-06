<script setup lang="ts">
import { computed, markRaw, onMounted, ref } from 'vue'
import { useApp, type Theme } from '@/stores/app'
import { kvGet, kvSet, requestPersistence, db } from '@/db'
import { saveBackup, readBackup, restoreBackup } from '@/lib/backup'
import { DEFAULT_INTERVALS, intervals } from '@/lib/progress'
import { downloadAllForOffline, loadOverrides } from '@/lib/content'
import { APP } from '@/config'
import { fmtDate, fmtRelative } from '@/lib/dates'
import { useInstall } from '@/composables/useInstall'
import Modal from '@/components/Modal.vue'
import { Sun, Moon, Monitor, ShieldCheck, ShieldAlert, Download, Upload, HardDriveDownload, Smartphone, Trash2, CloudDownload, Info } from 'lucide-vue-next'

const app = useApp()
const { deferred, install, isStandalone, isIOS, installed } = useInstall()
const st = ref({ persisted: false, usage: 0, quota: 0 })
const ivText = ref('')
const ivError = ref('')
const restoreInfo = ref<{ json: any; counts: Record<string, number>; exportedAt: string } | null>(null)
const restoreMode = ref<'merge' | 'replace'>('merge')
const fileInput = ref<HTMLInputElement | null>(null)
const offline = ref<{ done: number; total: number; running: boolean; finished: boolean }>({ done: 0, total: 0, running: false, finished: false })
const resetOpen = ref(false)
const resetText = ref('')
const counts = ref({ attempts: 0, sessions: 0, review: 0, bookmarks: 0 })
const firstOpen = ref<number | null>(null)

onMounted(async () => {
  st.value = await app.refreshStorage()
  ivText.value = (await intervals()).join(', ')
  counts.value = { attempts: await db.attempts.count(), sessions: await db.sessions.count(), review: await db.review.count(), bookmarks: await db.bookmarks.count() }
  firstOpen.value = await kvGet<number | null>('firstOpen', null)
})

const mb = (b: number) => (b / 1024 / 1024).toFixed(b > 100 * 1024 * 1024 ? 0 : 1)
const totalQ = computed(() => app.manifest?.questions ?? 0)
const themes: { k: Theme; l: string; i: any }[] = [{ k: 'light', l: 'Light', i: Sun }, { k: 'dark', l: 'Dark', i: Moon }, { k: 'system', l: 'Auto', i: Monitor }]

async function protect() {
  const ok = await requestPersistence()
  st.value = await app.refreshStorage()
  app.notify(ok ? 'Storage is protected on this device' : 'The browser did not allow it yet. Install the app to the home screen, then try again.', ok ? 'ok' : 'info')
}
async function backup() {
  try {
    const how = await saveBackup()
    app.lastBackup = Date.now()
    app.notify(how === 'shared' ? 'Backup shared' : 'Backup file downloaded')
  } catch (e: any) { app.notify('Backup failed: ' + (e?.message ?? e), 'err') }
}
async function pickFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  try { restoreInfo.value = markRaw(await readBackup(f)); restoreMode.value = 'merge' }
  catch (err: any) { app.notify(err?.message ?? 'Could not read that file', 'err') }
  finally { if (fileInput.value) fileInput.value.value = '' }
}
async function doRestore() {
  if (!restoreInfo.value) return
  try {
    await restoreBackup(restoreInfo.value.json, restoreMode.value)
    await loadOverrides()
    const saved = await kvGet<any>('settings', null)
    if (saved) app.settings = { ...app.settings, ...saved }
    app.lastBackup = await kvGet<number | null>('lastBackup', null)
    restoreInfo.value = null
    app.notify('Progress restored')
    setTimeout(() => location.reload(), 900)
  } catch (e: any) { app.notify('Restore failed: ' + (e?.message ?? e), 'err') }
}
async function saveIntervals() {
  const nums = ivText.value.split(/[ ,]+/).map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0)
  const ok = nums.length >= 2 && nums.length <= 8 && nums.every((n, i) => i === 0 || n > nums[i - 1])
  if (!ok) { ivError.value = 'Enter 2–8 increasing numbers of days, e.g. 1, 3, 7, 15, 30'; return }
  ivError.value = ''
  await kvSet('leitnerIntervals', nums)
  ivText.value = nums.join(', ')
  app.notify('Revision gaps saved')
}
async function resetIntervals() { await kvSet('leitnerIntervals', DEFAULT_INTERVALS); ivText.value = DEFAULT_INTERVALS.join(', '); ivError.value = ''; app.notify('Back to 1, 3, 7, 15, 30 days') }
async function getOffline() {
  offline.value = { done: 0, total: 0, running: true, finished: false }
  try {
    await downloadAllForOffline((done, total) => { offline.value.done = done; offline.value.total = total })
    offline.value.finished = true
    app.notify('All questions saved for offline use')
  } finally { offline.value.running = false; st.value = await app.refreshStorage() }
}
async function doInstall() { if (await install()) app.notify('Installed') }
</script>

<template>
  <div class="space-y-6 max-w-3xl">
    <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Settings</h1>

    <section class="card card-pad space-y-4">
      <h2 class="section-title">Profile and exam</h2>
      <div class="grid sm:grid-cols-2 gap-4">
        <div><label class="label" for="nm">Your name</label><input id="nm" v-model.trim="app.settings.name" class="input mt-1" placeholder="Shown on the dashboard, exam screen and results" /></div>
        <div><label class="label" for="ex">Target exam</label><input id="ex" v-model.trim="app.settings.examName" class="input mt-1" /></div>
        <div><label class="label" for="dt">Exam date</label><input id="dt" v-model="app.settings.examDate" type="date" class="input mt-1" /></div>
      </div>
    </section>

    <section class="card card-pad space-y-4">
      <h2 class="section-title">Daily goal</h2>
      <div class="grid sm:grid-cols-2 gap-4">
        <div><label class="label" for="g1">Questions a day</label><input id="g1" v-model.number="app.settings.dailyGoal" type="number" min="10" max="1000" step="10" class="input mt-1" /></div>
        <div><label class="label" for="g2">Study minutes a day</label><input id="g2" v-model.number="app.settings.dailyMinutes" type="number" min="15" max="900" step="15" class="input mt-1" /></div>
      </div>
      <p class="text-xs muted">Study time counts only while the app is open and in use, and pauses after 2 minutes without a tap.</p>
    </section>

    <section class="card card-pad space-y-5">
      <h2 class="section-title">Appearance</h2>
      <div>
        <div class="label mb-1.5">Theme</div>
        <div class="inline-flex rounded-xl bg-surface-2 p-1">
          <button v-for="t in themes" :key="t.k" class="px-4 h-10 rounded-lg text-sm font-semibold flex items-center gap-2" :class="app.theme === t.k ? 'bg-surface shadow-sm' : 'text-muted'" @click="app.theme = t.k"><component :is="t.i" class="h-4 w-4" />{{ t.l }}</button>
        </div>
      </div>
      <div>
        <label class="label" for="rs">Question text size · {{ app.settings.readingSize }}px</label>
        <input id="rs" v-model.number="app.settings.readingSize" type="range" min="15" max="24" class="w-full mt-2 accent-[var(--hp-accent)]" />
        <p class="q-text mt-1">Which remedy has "burning pains relieved by heat"?</p>
      </div>
      <div>
        <div class="label mb-1.5">Mock test screen</div>
        <div class="inline-flex rounded-xl bg-surface-2 p-1">
          <button class="px-4 h-10 rounded-lg text-sm font-semibold" :class="app.settings.examTheme === 'light' ? 'bg-surface shadow-sm' : 'text-muted'" @click="app.settings.examTheme = 'light'">Always light, like NTA</button>
          <button class="px-4 h-10 rounded-lg text-sm font-semibold" :class="app.settings.examTheme === 'app' ? 'bg-surface shadow-sm' : 'text-muted'" @click="app.settings.examTheme = 'app'">Follow app theme</button>
        </div>
      </div>
      <label class="flex items-center gap-3 cursor-pointer">
        <input v-model="app.settings.swipeInPractice" type="checkbox" class="h-5 w-5 accent-[var(--hp-accent)]" />
        <span class="text-sm">Swipe left or right to change question in practice</span>
      </label>
    </section>

    <section class="card card-pad space-y-3">
      <h2 class="section-title">Revision gaps</h2>
      <p class="text-sm muted">Days before a question from the Error or Skip list comes back. Each correct answer moves it to the next gap; a wrong answer starts again from the first. After the last gap it is marked mastered.</p>
      <div class="flex flex-wrap gap-2 items-start">
        <input v-model="ivText" class="input !w-64" aria-label="Revision gaps in days" @keyup.enter="saveIntervals" />
        <button class="btn-primary" @click="saveIntervals">Save</button>
        <button class="btn-ghost" @click="resetIntervals">Default</button>
      </div>
      <p v-if="ivError" class="text-sm text-bad">{{ ivError }}</p>
    </section>

    <section id="backup" class="card card-pad space-y-4 scroll-mt-24">
      <h2 class="section-title">Your data on this device</h2>
      <div class="flex items-start gap-3 rounded-xl p-3" :class="st.persisted ? 'bg-good/10' : 'bg-warn/10'">
        <component :is="st.persisted ? ShieldCheck : ShieldAlert" class="h-6 w-6 shrink-0" :class="st.persisted ? 'text-good' : 'text-warn'" />
        <div class="flex-1 text-sm">
          <b>{{ st.persisted ? 'Storage is protected.' : 'Storage is not protected yet.' }}</b>
          {{ st.persisted ? 'The browser will not clear your progress to free space. Switching the tablet off is safe.' : 'Your progress is saved, but the browser could clear it if the tablet runs very low on space. Install the app and tap Protect.' }}
          <div class="muted mt-1">Using {{ mb(st.usage) }} MB{{ st.quota ? ` of ${mb(st.quota)} MB available` : '' }} · {{ counts.attempts }} answers, {{ counts.sessions }} tests, {{ counts.review }} list items, {{ counts.bookmarks }} bookmarks</div>
        </div>
        <button v-if="!st.persisted" class="btn-outline btn-sm" @click="protect">Protect</button>
      </div>
      <div class="grid sm:grid-cols-2 gap-3">
        <button class="btn-primary" @click="backup"><HardDriveDownload class="h-5 w-5" />Back up now</button>
        <button class="btn-soft" @click="fileInput?.click()"><Upload class="h-5 w-5" />Restore from a backup</button>
        <input ref="fileInput" type="file" accept="application/json,.json" class="hidden" @change="pickFile" />
      </div>
      <p class="text-sm muted">{{ app.lastBackup ? `Last backup ${fmtRelative(app.lastBackup)} (${fmtDate(app.lastBackup)}).` : 'No backup yet.' }} The backup is one small file. On the tablet, choose Google Drive in the share sheet so a copy is always safe, even if the tablet is lost or reset.</p>
      <div class="border-t border-line pt-4">
        <div class="block text-sm font-semibold mb-2">Save for offline use</div>
        <div class="flex flex-wrap items-center gap-3">
          <button class="btn-outline" :disabled="offline.running" @click="getOffline"><CloudDownload class="h-5 w-5" />{{ offline.running ? 'Saving…' : 'Save offline' }}</button>
          <span v-if="offline.running || offline.finished" class="text-sm muted">{{ offline.finished ? 'Done – all questions saved' : offline.total ? `${offline.done} / ${offline.total} files` : 'Saving…' }}</span>
        </div>
        <p class="text-xs muted mt-2">Questions you open are saved automatically. Use this to save every question in advance so the app works without internet – best on Wi-Fi.</p>
      </div>
    </section>

    <section class="card card-pad space-y-3">
      <h2 class="section-title">Install as an app</h2>
      <p v-if="isStandalone || installed" class="text-sm flex items-center gap-2"><Smartphone class="h-5 w-5 text-good" />{{ APP.name }} is installed on this device.</p>
      <template v-else>
        <p class="text-sm muted">Installing gives a home-screen icon, full-screen exams, offline use, and stronger protection for your data.</p>
        <button v-if="deferred" class="btn-primary" @click="doInstall"><Download class="h-5 w-5" />Install {{ APP.name }}</button>
        <p v-else-if="isIOS" class="text-sm">On iPad: tap <b>Share</b> → <b>Add to Home Screen</b>.</p>
        <p v-else class="text-sm">In Chrome: open the <b>⋮</b> menu → <b>Add to Home screen</b> or <b>Install app</b>.</p>
      </template>
    </section>

    <section class="card card-pad space-y-2 text-sm">
      <h2 class="section-title flex items-center gap-2"><Info class="h-4 w-4" />About</h2>
      <p>{{ totalQ }} questions: {{ app.manifest?.bank ?? 0 }} in the Question Bank and {{ app.manifest?.series ?? 0 }} in {{ app.manifest?.tests ?? 0 }} Test Series tests. Built for {{ APP.exam }} preparation.</p>
      <p class="muted">Content version {{ app.manifest?.version }} · built {{ app.manifest?.generated }}{{ firstOpen ? ` · using since ${fmtDate(firstOpen)}` : '' }}</p>
    </section>

    <section class="card card-pad space-y-3 border-bad/30">
      <h2 class="section-title text-bad">Reset</h2>
      <p class="text-sm muted">Deletes all progress on this device: answers, tests, error and skip lists, bookmarks and settings. Make a backup first.</p>
      <button class="btn-outline !text-bad !border-bad/40" @click="resetOpen = true; resetText = ''"><Trash2 class="h-5 w-5" />Reset all data</button>
    </section>

    <Modal :open="!!restoreInfo" title="Restore progress" @close="restoreInfo = null">
      <template v-if="restoreInfo">
        <p class="text-sm">Backup from <b>{{ fmtDate(new Date(restoreInfo.exportedAt).getTime()) }}</b>: {{ restoreInfo.counts.attempts }} answers, {{ restoreInfo.counts.sessions }} tests, {{ restoreInfo.counts.review }} list items, {{ restoreInfo.counts.bookmarks }} bookmarks.</p>
        <div class="mt-4 space-y-2">
          <label class="flex gap-3 items-start cursor-pointer"><input v-model="restoreMode" type="radio" value="merge" class="mt-1 accent-[var(--hp-accent)]" /><span class="text-sm"><b>Merge</b> – keep what is on this device and add the backup.</span></label>
          <label class="flex gap-3 items-start cursor-pointer"><input v-model="restoreMode" type="radio" value="replace" class="mt-1 accent-[var(--hp-accent)]" /><span class="text-sm"><b>Replace</b> – delete progress on this device and use only the backup.</span></label>
        </div>
      </template>
      <template #footer>
        <button class="btn-ghost" @click="restoreInfo = null">Cancel</button>
        <button class="btn-primary" @click="doRestore">Restore</button>
      </template>
    </Modal>

    <Modal :open="resetOpen" title="Reset all data?" @close="resetOpen = false">
      <p class="text-sm">This cannot be undone. Type <b>RESET</b> to confirm.</p>
      <input v-model="resetText" class="input mt-3" aria-label="Type RESET" />
      <template #footer>
        <button class="btn-ghost" @click="resetOpen = false">Cancel</button>
        <button class="btn btn-sm !h-10 bg-bad text-white" :disabled="resetText !== 'RESET'" @click="app.resetAll()">Delete everything</button>
      </template>
    </Modal>
  </div>
</template>
