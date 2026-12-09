'use client'

import { useEffect } from 'react'

/** Στέλνει μία επίσκεψη στον μετρητή. Χωρίς cookies, χωρίς αποθήκευση στη συσκευή. */
export default function PageVisit() {
  useEffect(() => {
    try {
      const u = new URL(window.location.href)
      const q = u.searchParams
      fetch('/api/pv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          page: u.pathname,
          ref: document.referrer || '',
          utm_source: q.get('utm_source') || '',
          utm_medium: q.get('utm_medium') || '',
          utm_campaign: q.get('utm_campaign') || '',
          fbclid: q.has('fbclid'),
          ttclid: q.has('ttclid'),
        }),
      }).catch(() => {})
    } catch {}
  }, [])
  return null
}
