'use client'
import { isSixtyThreeClosed, SIXTY_THREE_START_SHORT } from '@/lib/sixtyThree'

const GOLD = '#C9A96E'

/** Μπάρα πάνω πάνω στην αρχική. Κρύβεται μόνη της όταν κλείσουν οι εγγραφές. */
export default function SixtyThreeHomeBanner() {
  if (isSixtyThreeClosed()) return null
  return (
    <a
      href="/63days"
      className="block w-full py-2.5 px-4 text-center text-xs sm:text-sm tracking-wide hover:opacity-90 transition-opacity"
      style={{ backgroundColor: '#1A1A1A', color: 'white' }}
    >
      <span className="font-semibold">63 Μέρες Ζωής</span>
      <span className="text-gray-400 mx-2">·</span>
      <span className="text-gray-300">Έναρξη {SIXTY_THREE_START_SHORT}</span>
      <span className="text-gray-400 mx-2">·</span>
      <span className="underline whitespace-nowrap" style={{ color: GOLD }}>Δες το πρόγραμμα →</span>
    </a>
  )
}
