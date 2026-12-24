'use client'

import { useEffect } from 'react'
import { captureUTMs } from '@/lib/utmCapture'
import Journey from './Journey'

/**
 * Mount on landing pages to capture UTMs.
 * Renders nothing, just runs side effect on mount.
 */
export default function UTMCapture() {
  useEffect(() => {
    captureUTMs()
  }, [])

  // Διαδρομή επισκέπτη: μετράει μόνο /30days* και /63days*
  return <Journey />
}
