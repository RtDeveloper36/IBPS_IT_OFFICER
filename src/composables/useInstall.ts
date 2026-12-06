import { ref } from 'vue'

/** The browser fires `beforeinstallprompt` once per page load, so keep it in one shared place. */
const deferred = ref<any>(null)
const installed = ref(false)

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred.value = e })
  window.addEventListener('appinstalled', () => { installed.value = true; deferred.value = null })
}

export const isStandalone = typeof window !== 'undefined'
  && (window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true)
export const isIOS = typeof navigator !== 'undefined'
  && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

export function useInstall() {
  async function install(): Promise<boolean> {
    if (!deferred.value) return false
    deferred.value.prompt()
    const r = await deferred.value.userChoice
    deferred.value = null
    return r?.outcome === 'accepted'
  }
  return { deferred, installed, install, isStandalone, isIOS }
}
