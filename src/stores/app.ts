import { APP } from '@/config'
import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { db, kvGet, kvSet, requestPersistence, storageStatus } from '@/db'
import { loadManifest, loadOverrides, loadSubjects } from '@/lib/content'
import type { Manifest, Subject } from '@/lib/types'

export type Theme = 'light' | 'dark' | 'system'

export interface Settings {
  name: string
  examName: string
  examDate: string | null
  dailyGoal: number
  dailyMinutes: number
  examTheme: 'light' | 'app'
  readingSize: number
  swipeInPractice: boolean
}

export const CANDIDATE_NAME = APP.candidate

/** Name for the dashboard greeting: the title and first name ('Dr Sanchika'), or just the first name. */
export function greetName(name: string | undefined | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return ''
  if (/^(dr|dr\.)$/i.test(parts[0]) && parts[1]) return `Dr ${parts[1]}`
  return parts[0]
}

const DEFAULTS: Settings = {
  name: CANDIDATE_NAME,
  examName: APP.exam,
  examDate: null,
  dailyGoal: APP.dailyGoal,
  dailyMinutes: 180,
  examTheme: 'light',
  readingSize: 18,
  swipeInPractice: true,
}

export const useApp = defineStore('app', () => {
  const ready = ref(false)
  const loadError = ref<string | null>(null)
  const manifest = ref<Manifest | null>(null)
  /** Main subjects (Question Bank, Test Series, Home). Section subjects such as Professional Knowledge are kept apart. */
  const subjects = ref<Subject[]>([])
  const allSubjects = ref<Subject[]>([])
  const settings = ref<Settings>({ ...DEFAULTS })
  const theme = ref<Theme>((localStorage.getItem('hp-theme') as Theme) || 'system')
  const persisted = ref(false)
  const lastBackup = ref<number | null>(null)
  const toast = ref<{ text: string; kind: 'ok' | 'err' | 'info'; id: number } | null>(null)

  const subjectById = computed(() => Object.fromEntries(allSubjects.value.map((s) => [s.id, s])))

  function applyTheme() {
    const dark = theme.value === 'dark' || (theme.value === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute('content', dark ? '#0b0f17' : '#0f766e')
  }
  watch(theme, (t) => { localStorage.setItem('hp-theme', t); applyTheme() })
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)

  watch(settings, (s) => {
    kvSet('settings', JSON.parse(JSON.stringify(s)))
    document.documentElement.style.setProperty('--hp-reading', `${s.readingSize}px`)
  }, { deep: true })

  async function init() {
    applyTheme()
    try {
      const saved = await kvGet<Partial<Settings>>('settings', {})
      settings.value = { ...DEFAULTS, ...saved }
      // empty, or the earlier default without the title: use the full name with 'Dr'
      document.documentElement.style.setProperty('--hp-reading', `${settings.value.readingSize}px`)
      lastBackup.value = await kvGet<number | null>('lastBackup', null)
      persisted.value = await requestPersistence()
      await loadOverrides()
      const [m, s] = await Promise.all([loadManifest(), loadSubjects()])
      manifest.value = m
      allSubjects.value = s.sort((a, b) => a.order - b.order)
      subjects.value = allSubjects.value.filter((x) => !x.section)
      if (!(await kvGet<number | null>('firstOpen', null))) await kvSet('firstOpen', Date.now())
    } catch (e: any) {
      loadError.value = e?.message ?? String(e)
    } finally {
      ready.value = true
    }
  }

  async function refreshStorage() {
    const st = await storageStatus()
    persisted.value = st.persisted
    return st
  }

  function notify(text: string, kind: 'ok' | 'err' | 'info' = 'ok') {
    toast.value = { text, kind, id: Date.now() }
    const id = toast.value.id
    setTimeout(() => { if (toast.value?.id === id) toast.value = null }, 3200)
  }

  async function resetAll() {
    await db.delete()
    localStorage.removeItem('hp-theme')
    location.href = '/'
  }

  return { ready, loadError, manifest, subjects, allSubjects, subjectById, settings, theme, persisted, lastBackup, toast, init, applyTheme, refreshStorage, notify, resetAll }
})
