'use client'

import { useEffect, useState } from 'react'
import ClosedProgramCTA from '@/components/ClosedProgramCTA'
import ClosedBanner from '@/components/ClosedBanner'
import { trackBeginCheckout, generateEventId } from '@/lib/analytics'
import { startCheckout } from '@/lib/checkout'
import {
  isSixtyThreeClosed,
  sixtyThreeTier,
  sixtyThreeNextTier,
  sixtyThreeTierIndex,
  SIXTY_THREE_TIERS,
  SIXTY_THREE_START_SHORT,
} from '@/lib/sixtyThree'

const GOLD = '#C9A96E'

/** Ρολόι που ανανεώνεται κάθε δευτερόλεπτο (για τιμή + αντίστροφη μέτρηση). */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return d > 0 ? `${d}μ ${pad(h)}ώ ${pad(m)}λ` : `${pad(h)}:${pad(m)}:${pad(sec)}`
}

async function handleCheckout() {
  if (isSixtyThreeClosed()) {
    window.location.reload()
    return
  }
  const price = sixtyThreeTier().price
  const eventId = generateEventId('checkout')
  trackBeginCheckout({ id: '63days-program', name: '63 Μέρες Ζωής', price }, eventId)
  // Fallback: αν αποτύχει το API, ξαναφορτώνει τη σελίδα (κανένα παλιό payment link με λάθος τιμή)
  await startCheckout('63days', '/63days#apofasi', eventId)
}

/** Κάρτα αγοράς: τιμή, επόμενη τιμή, αντίστροφη μέτρηση, κουμπί. Μετά το κλείσιμο → waitlist. */
export function SixtyThreeCTA({ source = '63days' }: { source?: string }) {
  const now = useNow()
  const [loading, setLoading] = useState(false)

  if (isSixtyThreeClosed(now)) return <ClosedProgramCTA source={source} />

  const tier = sixtyThreeTier(now)
  const next = sixtyThreeNextTier(now)

  return (
    <div data-journey="price" className="text-center bg-white rounded-3xl px-8 py-8 shadow-sm border border-gray-100 max-w-2xl mx-auto">
      <p className="text-xs tracking-widest uppercase mb-3" style={{ color: GOLD }}>
        Τιμή έως {tier.endsLabel}
      </p>
      <p className="text-5xl font-semibold mb-3" style={{ fontFamily: 'Georgia, serif' }}>
        {tier.price}€
      </p>
      <p className="text-sm text-gray-500 mb-6" suppressHydrationWarning>
        {next
          ? <>Μετά γίνεται {next.price}€ · σε <span className="font-medium text-gray-800">{fmt(tier.endsAt - now)}</span></>
          : <>Τελική τιμή · οι εγγραφές κλείνουν σε <span className="font-medium text-gray-800">{fmt(tier.endsAt - now)}</span></>}
      </p>
      <button
        onClick={async () => {
          if (loading) return
          setLoading(true)
          try { await handleCheckout() } finally { setTimeout(() => setLoading(false), 4000) }
        }}
        disabled={loading}
        className="w-full sm:w-auto px-10 py-4 rounded-full bg-black text-white text-sm font-medium tracking-wide hover:opacity-90 transition-opacity disabled:opacity-60"
      >
        {loading ? 'Μεταφορά στην πληρωμή…' : 'Κατοχύρωσε τη θέση σου'}
      </button>
      <p className="text-xs text-gray-400 mt-5">
        Έναρξη {SIXTY_THREE_START_SHORT} · Ασφαλής πληρωμή μέσω Stripe
      </p>
    </div>
  )
}

/** Κουμπί στην πρώτη οθόνη: πάει στην κάρτα αγοράς (#apofasi), όπου φαίνεται η τιμή. Κρύβεται όταν κλείσουν οι εγγραφές. */
export function SixtyThreeHeroButton() {
  const now = useNow()
  if (isSixtyThreeClosed(now)) return null
  return (
    <div className="mb-10">
      <a
        href="#apofasi"
        className="inline-block w-full sm:w-auto px-10 py-4 rounded-full bg-black text-white text-sm font-medium tracking-wide hover:opacity-90 transition-opacity"
      >
        Κατοχύρωσε τη θέση σου
      </a>
      <p className="text-xs text-gray-500 mt-3">Έναρξη {SIXTY_THREE_START_SHORT}</p>
    </div>
  )
}

/** Μπάρα στην κορυφή: έναρξη + αντίστροφη μέτρηση, ΧΩΡΙΣ ποσό (η τιμή φαίνεται μόνο στην κάρτα αγοράς). */
export function SixtyThreeBar() {
  const now = useNow()
  if (isSixtyThreeClosed(now)) return <ClosedBanner />

  const idx = sixtyThreeTierIndex(now)
  const tier = sixtyThreeTier(now)
  const last = idx === SIXTY_THREE_TIERS.length - 1
  const label = last
    ? 'Οι εγγραφές κλείνουν σε '
    : idx === 0
      ? 'Η αρχική τιμή λήγει σε '
      : 'Η τιμή ανεβαίνει σε '

  return (
    <div className="w-full py-3 px-4 text-center" style={{ backgroundColor: '#1A1A1A', color: 'white' }}>
      <p className="text-xs sm:text-sm tracking-wide" suppressHydrationWarning>
        <span className="font-semibold">Έναρξη {SIXTY_THREE_START_SHORT}</span>
        <span className="text-gray-400 mx-2">·</span>
        <span className="text-gray-300 whitespace-nowrap">{label}{fmt(tier.endsAt - now)}</span>
        {/* Desktop: στην ίδια γραμμή. Κινητό: σε δική του γραμμή από κάτω, ποτέ σπασμένο. */}
        <span className="hidden sm:inline text-gray-400 mx-2">·</span>
        <a
          href="#pos-leitourgei"
          className="block sm:inline mt-1.5 sm:mt-0 underline whitespace-nowrap hover:opacity-80 transition-opacity"
          style={{ color: GOLD }}
        >
          Δες πώς λειτουργεί ↓
        </a>
      </p>
    </div>
  )
}
