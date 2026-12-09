'use client'

import { useEffect } from 'react'
import { captureUTMs } from '@/lib/utmCapture'
import PageVisit from './PageVisit'

/**
 * Mount on landing pages to capture UTMs.
 * Renders nothing, just runs side effect on mount.
 */
export default function UTMCapture() {
  useEffect(() => {
    captureUTMs()
  }, [])

  // Μετρητής επισκέψεων: μετράει μόνο /30days* και /63days* (φίλτρο στον server)
  return <PageVisit />
}
