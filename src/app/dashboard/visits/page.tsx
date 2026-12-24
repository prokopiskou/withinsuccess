'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { markOwnDevice } from '@/lib/journey'

type Person = {
  key: string
  known: boolean
  firstAt: string
  lastAt: string
  days: number
  views: number
  seconds: number
  scroll: number
  section: string
  source: string
  ad: string
  device: string
  country: string
  price: boolean
  hero: boolean
  buy: boolean
  paid: boolean
}
type Tally = { name: string; people: number; price: number; buy: number; paid: number }
type Data = {
  trackingSince: string | null
  trackingDay: string | null
  funnel: { people: number; half: number; price: number; buy: number; salesTracked: number; medianSeconds: number }
  sales: { count: number; revenue: number; refunded: number }
  buyers: { at: string; name: string; email: string; amount: number; source: string; ad: string; person: Person | null }[]
  unclear: { at: string; name: string; email: string; amount: number }[]
  sources: Tally[]
  left: Tally[]
  people: Person[]
  daily: { day: string; visitors: number; sales: number; revenue: number }[]
}
type ConsentRow = { page: string; shown: number; acceptPct: number; rejectPct: number; partialPct: number; nonePct: number }

const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens' }).format(d)
const eur = (n: number) => n.toLocaleString('el-GR', { maximumFractionDigits: 0 }) + '€'
const when = (s: string) =>
  new Intl.DateTimeFormat('el-GR', { timeZone: 'Europe/Athens', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(s))
const dur = (s: number) => (s < 60 ? `${s}″` : `${Math.floor(s / 60)}′ ${String(s % 60).padStart(2, '0')}″`)
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : '—')
const SOURCE: Record<string, string> = { direct: 'Απευθείας / άγνωστο', internal: 'Από άλλη σελίδα του site', meta: 'Facebook / Instagram', facebook: 'Facebook', instagram: 'Instagram', google: 'Google', tiktok: 'TikTok', youtube: 'YouTube' }
const src = (s: string) => SOURCE[s] || s || '—'

function status(p: Person) {
  if (p.paid) return 'Αγόρασε'
  if (p.buy) return 'Πήγε για πληρωμή, δεν ολοκλήρωσε'
  if (p.price) return 'Είδε την τιμή'
  if (p.scroll >= 50) return 'Κατέβηκε ως τη μέση'
  if (p.seconds < 10 && p.scroll < 10) return 'Έφυγε αμέσως'
  return 'Κοίταξε λίγο'
}

export default function VisitsPage() {
  const [product, setProduct] = useState<'63days' | '30days'>('63days')
  const [from, setFrom] = useState(() => day(new Date(Date.now() - 6 * 864e5)))
  const [to, setTo] = useState(() => day(new Date()))
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [consent, setConsent] = useState<ConsentRow[] | null>(null)

  useEffect(() => { markOwnDevice() }, [])

  useEffect(() => {
    let off = false
    fetch(`/api/dashboard/journeys?product=${product}&from=${from}&to=${to}`)
      .then((r) => r.json())
      .then((j) => { if (off) return; if (j.success) setData(j); else setError(j.error || 'Σφάλμα') })
      .catch((e) => { if (!off) setError(String(e)) })
    fetch(`/api/dashboard/consent-stats?from=${from}&to=${to}`)
      .then((r) => r.json())
      .then((j) => { if (!off && j.success) setConsent([j.total, ...j.pages]) })
      .catch(() => {})
    return () => { off = true }
  }, [product, from, to])

  const reset = () => { setData(null); setError('') }
  const f = data?.funnel
  const steps = f
    ? [
        ['Μπήκαν', f.people],
        ['Κατέβηκαν ως τη μέση', f.half],
        ['Είδαν την τιμή', f.price],
        ['Πάτησαν αγορά', f.buy],
        ['Αγόρασαν', f.salesTracked],
      ] as [string, number][]
    : []

  return (
    <main className="min-h-screen bg-white px-4 sm:px-6 py-10">
      <div className="max-w-5xl mx-auto">
        <Link href="/dashboard" className="text-xs text-gray-500 hover:text-black">← Dashboard</Link>
        <h1 className="text-2xl font-semibold mt-3 mb-1" style={{ fontFamily: 'Georgia, serif' }}>Επισκέπτες και αγορές</h1>
        <p className="text-sm text-gray-500 mb-6">Δικά μας δεδομένα. Οι αγορές έρχονται απευθείας από το Stripe.</p>

        <div className="flex flex-wrap gap-3 items-center mb-8 text-sm">
          {(['63days', '30days'] as const).map((p) => (
            <button key={p} onClick={() => { reset(); setProduct(p) }} className={`px-4 py-1.5 rounded-full border ${product === p ? 'bg-black text-white border-black' : 'border-gray-300'}`}>
              {p === '63days' ? '63 Μέρες' : '30 Μέρες'}
            </button>
          ))}
          <label>Από <input type="date" value={from} onChange={(e) => { reset(); setFrom(e.target.value) }} className="border rounded px-2 py-1 ml-1" /></label>
          <label>Έως <input type="date" value={to} onChange={(e) => { reset(); setTo(e.target.value) }} className="border rounded px-2 py-1 ml-1" /></label>
        </div>

        {error && <p className="text-red-600 text-sm">{error}</p>}
        {!data && !error && <p className="text-gray-400 text-sm">Φόρτωση…</p>}

        {data && f && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
              <Stat label="Αγορές" value={String(data.sales.count)} strong />
              <Stat label="Έσοδα" value={eur(data.sales.revenue)} strong />
              <Stat label="Επιστροφές" value={String(data.sales.refunded)} />
              <Stat label="Συνήθης χρόνος στη σελίδα" value={f.people ? dur(f.medianSeconds) : '—'} />
            </div>

            <Box title="Από την είσοδο στην αγορά" note={data.trackingSince ? `Το ποσοστό δείχνει πόσοι πέρασαν από το προηγούμενο βήμα. Η μέτρηση ξεκίνησε ${when(data.trackingSince)}. Παλιότερες αγορές φαίνονται πιο κάτω, αλλά δεν μπαίνουν εδώ.` : 'Η μέτρηση δεν έχει ξεκινήσει ακόμα.'}>
              {steps.map(([label, n], i) => (
                <div key={label} className="mb-3">
                  <div className="flex justify-between text-sm mb-1">
                    <span>{label}</span>
                    <span><b>{n}</b> <span className="text-gray-500">{i ? pct(n, steps[i - 1][1]) : ''}</span></span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: f.people ? `${Math.min(100, (n / f.people) * 100)}%` : 0, backgroundColor: '#C9A96E' }} />
                  </div>
                </div>
              ))}
            </Box>

            <Box title={`Ποιοι αγόρασαν (${data.buyers.length})`} note="Η διαδρομή φαίνεται μόνο για όσους δέχτηκαν cookies στατιστικών.">
              <Table head={['Πότε', 'Όνομα', 'Ποσό', 'Από πού', 'Διαδρομή']}>
                {data.buyers.map((b, i) => (
                  <tr key={i} className="border-t border-gray-100 align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{when(b.at)}</td>
                    <td className="py-2 pr-3">{b.name || '—'}<br /><span className="text-gray-400 text-xs">{b.email}</span></td>
                    <td className="py-2 pr-3">{eur(b.amount)}</td>
                    <td className="py-2 pr-3">{src(b.source)}{b.ad && <><br /><span className="text-gray-400 text-xs">{b.ad}</span></>}</td>
                    <td className="py-2 text-gray-600">{b.person ? `${b.person.days} ${b.person.days === 1 ? 'μέρα' : 'μέρες'}, ${b.person.views} επισκέψεις, ${dur(b.person.seconds)}` : '—'}</td>
                  </tr>
                ))}
              </Table>
              {data.unclear.length > 0 && (
                <p className="text-xs text-amber-700 mt-4">
                  Αδιευκρίνιστες ({data.unclear.length}), δεν μετράνε παραπάνω: {data.unclear.map((u) => `${u.name || u.email || 'άγνωστο'} ${eur(u.amount)} (${when(u.at)})`).join(' · ')}
                </p>
              )}
            </Box>

            <div className="grid md:grid-cols-2 gap-6">
              <Box title="Από πού ήρθαν">
                <TallyTable rows={data.sources.map((s) => ({ ...s, name: src(s.name) }))} total={f.people} first="Πηγή" />
              </Box>
              <Box title="Πού σταμάτησαν όσοι δεν αγόρασαν" note="Η τελευταία ενότητα που είδαν.">
                <Table head={['Ενότητα', 'Άτομα', '']}>
                  {data.left.slice(0, 15).map((s) => (
                    <tr key={s.name} className="border-t border-gray-100"><td className="py-1 pr-3">{s.name}</td><td className="py-1 pr-3">{s.people}</td><td className="py-1 text-gray-400">{pct(s.people, f.people)}</td></tr>
                  ))}
                </Table>
              </Box>
            </div>

            <Box title="Ανά μέρα">
              <Table head={['Μέρα', 'Μπήκαν', 'Αγορές', 'Έσοδα', 'Αγοράζουν']}>
                {data.daily.map((d) => {
                  const tracked = !!data.trackingDay && d.day > data.trackingDay
                  const partial = d.day === data.trackingDay
                  return (
                    <tr key={d.day} className="border-t border-gray-100">
                      <td className="py-1 pr-3">{d.day.slice(8)}/{d.day.slice(5, 7)}</td>
                      <td className="py-1 pr-3">{tracked || partial ? d.visitors : '—'}{partial && <span className="text-gray-400 text-xs"> (μισή μέρα)</span>}</td>
                      <td className="py-1 pr-3">{d.sales}</td>
                      <td className="py-1 pr-3">{eur(d.revenue)}</td>
                      <td className="py-1">{tracked ? pct(d.sales, d.visitors) : '—'}</td>
                    </tr>
                  )
                })}
              </Table>
            </Box>

            <Box title="Ένας ένας οι επισκέπτες" note="Οι 200 πιο πρόσφατοι, χωρίς όνομα. Ο ίδιος άνθρωπος σε άλλη μέρα μετράει ξανά, εκτός αν δέχτηκε cookies.">
              <Table head={['Τελευταία φορά', 'Επισκέπτης', 'Από πού', 'Έμεινε', 'Κατέβηκε', 'Τελευταία ενότητα', 'Τι έκανε']}>
                {data.people.map((p, i) => (
                  <tr key={i} className="border-t border-gray-100">
                    <td className="py-1.5 pr-3 whitespace-nowrap">{when(p.lastAt)}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">#{p.key} <span className="text-gray-400 text-xs">{[p.device, p.country, p.days > 1 ? `${p.days} μέρες` : ''].filter(Boolean).join(' · ')}</span></td>
                    <td className="py-1.5 pr-3">{src(p.source)}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{dur(p.seconds)}</td>
                    <td className="py-1.5 pr-3">{p.scroll}%</td>
                    <td className="py-1.5 pr-3">{p.section || 'Πρώτη οθόνη'}</td>
                    <td className={`py-1.5 ${p.paid ? 'font-semibold' : ''}`} style={p.paid || p.buy ? { color: '#8A6D2F' } : undefined}>{status(p)}</td>
                  </tr>
                ))}
              </Table>
            </Box>
          </>
        )}

        {consent && (
          <Box title="Αποδοχή cookies" note="Ποσοστά επί όσων είδαν το banner. Μετράει από τις 23/12/2026.">
            {consent[0].shown === 0 ? <p className="text-gray-400 text-sm">Δεν υπάρχουν ακόμα δεδομένα.</p> : (
              <Table head={['Σελίδα', 'Είδαν', 'Αποδοχή', 'Απόρριψη', 'Μερική', 'Τίποτα']}>
                {consent.map((c) => (
                  <tr key={c.page} className="border-t border-gray-100">
                    <td className="py-1 pr-3">{c.page}</td><td className="py-1 pr-3">{c.shown}</td><td className="py-1 pr-3 font-semibold">{c.acceptPct}%</td><td className="py-1 pr-3">{c.rejectPct}%</td><td className="py-1 pr-3">{c.partialPct}%</td><td className="py-1 text-gray-400">{c.nonePct}%</td>
                  </tr>
                ))}
              </Table>
            )}
          </Box>
        )}
      </div>
    </main>
  )
}

function Box({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="border border-gray-200 rounded-2xl p-5 sm:p-6 mb-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {note && <p className="text-xs text-gray-500 mt-1">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead><tr className="text-gray-400 text-xs">{head.map((h, i) => <th key={i} className="font-normal pb-2 pr-3 whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

function TallyTable({ rows, total, first }: { rows: Tally[]; total: number; first: string }) {
  return (
    <Table head={[first, 'Μπήκαν', '', 'Είδαν τιμή', 'Πάτησαν αγορά']}>
      {rows.map((s) => (
        <tr key={s.name} className="border-t border-gray-100">
          <td className="py-1 pr-3">{s.name}</td><td className="py-1 pr-3">{s.people}</td><td className="py-1 pr-3 text-gray-400">{pct(s.people, total)}</td><td className="py-1 pr-3">{s.price}</td><td className="py-1">{s.buy}</td>
        </tr>
      ))}
    </Table>
  )
}

function Stat({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-xs text-gray-400">{label}</p>
      <p className={`text-2xl ${strong ? 'font-semibold' : ''}`} style={strong ? { color: '#8A6D2F' } : undefined}>{value}</p>
    </div>
  )
}
