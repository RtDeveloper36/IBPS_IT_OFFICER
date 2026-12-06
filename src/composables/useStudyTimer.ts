import { onBeforeUnmount, onMounted } from 'vue'
import { addStudySeconds } from '@/lib/progress'

/**
 * Counts study minutes only while the app is visible and the student has interacted in the last 2 minutes.
 * Flushes to the database every 30 seconds so nothing is lost if the tablet switches off.
 */
export function useStudyTimer() {
  let lastActive = Date.now()
  let pending = 0
  let tick: number | undefined
  let flush: number | undefined
  const bump = () => { lastActive = Date.now() }
  const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']

  onMounted(() => {
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    tick = window.setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - lastActive < 120000) pending += 5
    }, 5000)
    flush = window.setInterval(() => { if (pending) { addStudySeconds(pending); pending = 0 } }, 30000)
    document.addEventListener('visibilitychange', onVis)
  })
  function onVis() { if (document.visibilityState === 'hidden' && pending) { addStudySeconds(pending); pending = 0 } }
  onBeforeUnmount(() => {
    events.forEach((e) => window.removeEventListener(e, bump))
    clearInterval(tick); clearInterval(flush)
    document.removeEventListener('visibilitychange', onVis)
    if (pending) addStudySeconds(pending)
  })
}
