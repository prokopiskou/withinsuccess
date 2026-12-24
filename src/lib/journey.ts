/** Διαδρομή επισκέπτη: κοινά για browser. Ο μετρητής είναι στο components/Journey.tsx. */
export const JOURNEY_EVENT = 'ws-journey'
const PID_KEY = 'ws_pid'
const ME_KEY = 'ws_me'

export type JourneyMark = 'buy'

/** Σημειώνει ένα βήμα (πάτησε κουμπί κ.λπ.). Δεν κάνει τίποτα αν δεν τρέχει ο μετρητής. */
export function markJourney(mark: JourneyMark) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(JOURNEY_EVENT, { detail: mark }))
}

/**
 * Σταθερό id συσκευής, για να ενώνονται επισκέψεις διαφορετικών ημερών και η αγορά.
 * ΜΟΝΟ με αποδοχή στατιστικών. Χωρίς αποδοχή δεν δημιουργείται, και αν υπήρχε σβήνεται.
 */
export function journeyPid(): string {
  if (typeof window === 'undefined') return ''
  try {
    const c = JSON.parse(localStorage.getItem('ws_consent') || 'null')
    if (!c || c.statistics !== true) {
      localStorage.removeItem(PID_KEY)
      return ''
    }
    let id = localStorage.getItem(PID_KEY) || ''
    if (!/^[0-9a-f]{32}$/.test(id)) {
      const b = crypto.getRandomValues(new Uint8Array(16))
      id = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
      localStorage.setItem(PID_KEY, id)
    }
    return id
  } catch {
    return ''
  }
}

/** Οι συσκευές που ανοίγουν το dashboard δεν μετράνε ως επισκέπτες. */
export function markOwnDevice() {
  try { localStorage.setItem(ME_KEY, '1') } catch {}
}
export function isOwnDevice(): boolean {
  try { return localStorage.getItem(ME_KEY) === '1' } catch { return false }
}
