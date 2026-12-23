'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

type Row = {
  product: '30days' | '63days'
  visitors: number
  views: number
  sales: number
  revenue: number
  conversionRate: number
  revenuePer1000: number
  sources: { source: string; visitors: number }[]
  pages: { page: string; visitors: number }[]
  daily: { day: string; visitors: number; sales: number; revenue: number }[]
}

const LABEL = { '30days': '30 Μέρες', '63days': '63 Μέρες' } as const
const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens' }).format(d)
const eur = (n: number) => n.toLocaleString('el-GR', { maximumFractionDigits: 0 }) + '€'

type ConsentRow = {
  page: string
  shown: number
  acceptPct: number
  rejectPct: number
  partialPct: number
  nonePct: number
}

export default function VisitsPage() {
  const [from, setFrom] = useState(() => day(new Date(Date.now() - 29 * 864e5)))
  const [to, setTo] = useState(() => day(new Date()))
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [consent, setConsent] = useState<ConsentRow[] | null>(null)

  useEffect(() => {
    let off = false
    fetch(`/api/dashboard/page-visits?from=${from}&to=${to}`)
      .then((r) => r.json())
      .then((j) => {
        if (off) return
        if (j.success) setRows(j.products)
        else setError(j.error || 'Σφάλμα')
      })
      .catch((e) => { if (!off) setError(String(e)) })
    fetch(`/api/dashboard/consent-stats?from=${from}&to=${to}`)
      .then((r) => r.json())
      .then((j) => { if (!off && j.success) setConsent([j.total, ...j.pages]) })
      .catch(() => {})
    return () => { off = true }
  }, [from, to])

  return (
    <main className="min-h-screen bg-white px-6 py-10">
      <div className="max-w-5xl mx-auto">
        <Link href="/dashboard" className="text-xs text-gray-500 hover:text-black">← Dashboard</Link>
        <h1 className="text-2xl font-semibold mt-3 mb-1" style={{ fontFamily: 'Georgia, serif' }}>Επισκέψεις & έσοδα ανά 1.000</h1>
        <p className="text-sm text-gray-500 mb-6">Μετρητής χωρίς cookies: μετράει όλους τους επισκέπτες, όχι μόνο όσους δέχονται cookies. Επισκέπτης = ένας άνθρωπος, μία φορά ανά μέρα, ανά σελίδα.</p>

        <div className="flex gap-3 items-center mb-8 text-sm">
          <label>Από <input type="date" value={from} onChange={(e) => { setRows(null); setError(''); setFrom(e.target.value) }} className="border rounded px-2 py-1 ml-1" /></label>
          <label>Έως <input type="date" value={to} onChange={(e) => { setRows(null); setError(''); setTo(e.target.value) }} className="border rounded px-2 py-1 ml-1" /></label>
        </div>

        {error && <p className="text-red-600 text-sm">{error}</p>}
        {!rows && !error && <p className="text-gray-400 text-sm">Φόρτωση…</p>}

        {rows && (
          <div className="grid md:grid-cols-2 gap-6">
            {rows.map((r) => (
              <section key={r.product} className="border border-gray-200 rounded-2xl p-6">
                <h2 className="text-lg font-semibold mb-4">{LABEL[r.product]}</h2>
                <div className="grid grid-cols-3 gap-4 mb-6">
                  <Stat label="Επισκέπτες" value={r.visitors.toLocaleString('el-GR')} />
                  <Stat label="Πωλήσεις" value={String(r.sales)} />
                  <Stat label="Έσοδα" value={eur(r.revenue)} />
                  <Stat label="Μετατροπή" value={r.conversionRate + '%'} />
                  <Stat label="Έσοδα / 1.000" value={eur(r.revenuePer1000)} strong />
                  <Stat label="Προβολές" value={r.views.toLocaleString('el-GR')} />
                </div>

                <h3 className="text-xs uppercase tracking-widest text-gray-400 mb-2">Από πού ήρθαν</h3>
                <table className="w-full text-sm mb-6">
                  <tbody>
                    {r.sources.map((s) => (
                      <tr key={s.source} className="border-t border-gray-100">
                        <td className="py-1">{s.source}</td>
                        <td className="py-1 text-right">{s.visitors}</td>
                        <td className="py-1 text-right text-gray-400">{r.visitors ? Math.round((s.visitors / r.visitors) * 100) : 0}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <h3 className="text-xs uppercase tracking-widest text-gray-400 mb-2">Ανά μέρα</h3>
                <table className="w-full text-sm">
                  <thead><tr className="text-gray-400 text-xs"><th className="text-left">Μέρα</th><th className="text-right">Επισκ.</th><th className="text-right">Πωλ.</th><th className="text-right">Έσοδα</th><th className="text-right">/1.000</th></tr></thead>
                  <tbody>
                    {r.daily.map((d) => (
                      <tr key={d.day} className="border-t border-gray-100">
                        <td className="py-1">{d.day.slice(5)}</td>
                        <td className="py-1 text-right">{d.visitors}</td>
                        <td className="py-1 text-right">{d.sales}</td>
                        <td className="py-1 text-right">{eur(d.revenue)}</td>
                        <td className="py-1 text-right text-gray-500">{d.visitors ? eur((d.revenue / d.visitors) * 1000) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </div>
        )}

        {consent && (
          <section className="border border-gray-200 rounded-2xl p-6 mt-6">
            <h2 className="text-lg font-semibold mb-1">Αποδοχή cookies</h2>
            <p className="text-xs text-gray-500 mb-4">Ποσοστά επί όσων είδαν το banner. Μετράει από τις 23/12/2026.</p>
            {consent[0].shown === 0 ? (
              <p className="text-gray-400 text-sm">Δεν υπάρχουν ακόμα δεδομένα.</p>
            ) : (
              <table className="w-full text-sm">
                <thead><tr className="text-gray-400 text-xs"><th className="text-left">Σελίδα</th><th className="text-right">Είδαν</th><th className="text-right">Αποδοχή</th><th className="text-right">Απόρριψη</th><th className="text-right">Μερική</th><th className="text-right">Τίποτα</th></tr></thead>
                <tbody>
                  {consent.map((c) => (
                    <tr key={c.page} className="border-t border-gray-100">
                      <td className="py-1">{c.page}</td>
                      <td className="py-1 text-right">{c.shown}</td>
                      <td className="py-1 text-right font-semibold">{c.acceptPct}%</td>
                      <td className="py-1 text-right">{c.rejectPct}%</td>
                      <td className="py-1 text-right">{c.partialPct}%</td>
                      <td className="py-1 text-right text-gray-400">{c.nonePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}
      </div>
    </main>
  )
}

function Stat({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-xs text-gray-400">{label}</p>
      <p className={`text-xl ${strong ? 'font-semibold' : ''}`} style={strong ? { color: '#C9A96E' } : undefined}>{value}</p>
    </div>
  )
}
