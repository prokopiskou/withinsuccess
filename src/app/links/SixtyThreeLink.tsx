'use client'

import { useEffect, useState } from 'react'
import LinkButton from './LinkButton'
import { isSixtyThreeClosed, SIXTY_THREE_START_SHORT } from '@/lib/sixtyThree'

/** 63 Μέρες στα links: χρυσό πλαίσιο με την έναρξη. Κρύβεται μόνο του όταν κλείσουν οι εγγραφές. */
export default function SixtyThreeLink() {
  const [closed, setClosed] = useState(false)
  useEffect(() => setClosed(isSixtyThreeClosed()), [])
  if (closed) return null

  return (
    <LinkButton
      href="/63days"
      title="63 Μέρες Ζωής"
      subtitle="Σύστημα 9 εβδομάδων · Μία πράξη τη μέρα"
      symbol="◆"
      destination="63days"
      featured
      badge={`Έναρξη ${SIXTY_THREE_START_SHORT}`}
    />
  )
}
