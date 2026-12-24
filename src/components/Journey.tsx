'use client'

import { useEffect } from 'react'
import { JOURNEY_EVENT, isOwnDevice, journeyPid, type JourneyMark } from '@/lib/journey'

const PAGES = /^\/(30days|63days)/
const FLUSH_MS = 10_000
const IDLE_MS = 60_000

/**
 * Τι κάνει ο επισκέπτης στη σελίδα: χρόνος, πόσο κατέβηκε, ποια ενότητα είδε, αν είδε τιμή, αν πάτησε αγορά.
 * Δεν γράφει τίποτα στη συσκευή χωρίς αποδοχή στατιστικών.
 */
export default function Journey({ paid = false }: { paid?: boolean }) {
  useEffect(() => {
    const u = new URL(window.location.href)
    if (!PAGES.test(u.pathname) || isOwnDevice()) return
    if (paid && !u.searchParams.has('session_id')) return

    const q = u.searchParams
    let first = true
    let dirty = true
    let seconds = 0
    let scroll = 0
    let sectionNo = 0
    let section = ''
    let price = false
    let hero = false
    let buy = false
    let lastActive = Date.now()

    function flush() {
      if (!dirty && seconds < 1) return
      const body: Record<string, unknown> = { page: u.pathname, pid: journeyPid(), seconds, scroll, section, section_no: sectionNo, price, hero, buy }
      if (first) {
        Object.assign(body, {
          view: true,
          paid,
          ref: document.referrer || '',
          utm_source: q.get('utm_source') || '',
          utm_medium: q.get('utm_medium') || '',
          utm_campaign: q.get('utm_campaign') || '',
          utm_content: q.get('utm_content') || '',
          fbclid: q.has('fbclid'),
          ttclid: q.has('ttclid'),
        })
      }
      first = false
      dirty = false
      seconds = 0
      try {
        fetch('/api/ev', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          keepalive: true,
        }).catch(() => {})
      } catch {}
    }

    const active = () => { lastActive = Date.now() }
    function onScroll() {
      active()
      const h = document.documentElement.scrollHeight - window.innerHeight
      const p = h <= 0 ? 100 : Math.min(100, Math.round((window.scrollY / h) * 100))
      if (p > scroll) { scroll = p; dirty = true }
    }
    function onMark(e: Event) {
      const m = (e as CustomEvent<JourneyMark>).detail
      if (m === 'buy') buy = true
      dirty = true
      flush()
    }
    // Κάθε κουμπί που οδηγεί στην κάρτα της τιμής
    function onClick(e: MouseEvent) {
      if ((e.target as HTMLElement | null)?.closest?.('a[href="#apofasi"]') && !hero) { hero = true; dirty = true }
    }
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }

    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        const el = e.target as HTMLElement
        if (el.dataset.journey === 'price') {
          if (!price) { price = true; dirty = true }
        } else {
          const n = Number(el.dataset.journeyNo || 0)
          if (n > sectionNo) {
            sectionNo = n
            section = (el.querySelector('h1, h2, p')?.textContent || el.id || '').trim().slice(0, 60)
            const label = Array.from(el.querySelectorAll('p')).find((p) => p.className.includes('uppercase'))?.textContent
            if (label) section = label.trim().slice(0, 60)
            dirty = true
          }
        }
      }
    }, { rootMargin: '0px 0px -40% 0px' })
    document.querySelectorAll<HTMLElement>('main section').forEach((el, i) => {
      el.dataset.journeyNo = String(i + 1)
      io.observe(el)
    })
    document.querySelectorAll<HTMLElement>('[data-journey="price"]').forEach((el) => io.observe(el))

    const tick = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - lastActive < IDLE_MS) seconds++
    }, 1000)
    const beat = setInterval(flush, FLUSH_MS)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointerdown', active, { passive: true })
    window.addEventListener(JOURNEY_EVENT, onMark)
    document.addEventListener('click', onClick)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    flush()

    return () => {
      flush()
      io.disconnect()
      clearInterval(tick)
      clearInterval(beat)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointerdown', active)
      window.removeEventListener(JOURNEY_EVENT, onMark)
      document.removeEventListener('click', onClick)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
    }
  }, [paid])

  return null
}
