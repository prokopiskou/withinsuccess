import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/manychat-utils'
import { getStripeClient } from '@/lib/stripeClient'
import { athensDay } from '@/lib/visitor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Πραγματικά δεδομένα ανά προϊόν: επισκέπτες (πίνακας journeys) + πωλήσεις (Stripe).
 * GET ?product=63days|30days&from=YYYY-MM-DD&to=YYYY-MM-DD (ημέρες Αθήνας)
 *
 * Το προϊόν μιας πώλησης διαβάζεται ΜΟΝΟ από το metadata.product του Stripe, ποτέ από το ποσό.
 * Ό,τι μοιάζει με 63 αλλά δεν έχει product, εμφανίζεται χωριστά ως «αδιευκρίνιστη».
 */
type Row = {
  id: number
  day: string
  page: string
  visitor: string
  pid: string | null
  first_at: string
  last_at: string
  views: number
  seconds: number
  max_scroll: number
  last_section: string | null
  section_no: number
  source: string
  campaign: string | null
  content: string | null
  device: string | null
  country: string | null
  price_at: string | null
  hero_at: string | null
  buy_at: string | null
  paid_at: string | null
}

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
  sectionNo: number
  source: string
  ad: string
  device: string
  country: string
  price: boolean
  hero: boolean
  buy: boolean
  paid: boolean
}

const PRICES_63 = [59, 79, 99, 119]

/** Μεσάνυχτα Αθήνας → timestamp (χειμερινή/θερινή ώρα σωστά) */
function athensMidnight(day: string): number {
  for (const off of ['+02:00', '+03:00']) {
    const t = Date.parse(`${day}T00:00:00${off}`)
    if (athensDay(new Date(t)) === day && athensDay(new Date(t - 1)) !== day) return t
  }
  return Date.parse(`${day}T00:00:00+02:00`)
}

function toPeople(rows: Row[]): Person[] {
  // Μέσα στην ίδια μέρα, γραμμές χωρίς pid ενώνονται με τον ίδιο επισκέπτη που έχει pid
  const pidOf = new Map<string, string>()
  for (const r of rows) if (r.pid) pidOf.set(`${r.day}|${r.visitor}`, r.pid)

  const map = new Map<string, Person & { daySet: Set<string> }>()
  for (const r of rows) {
    const dv = `${r.day}|${r.visitor}`
    const pid = r.pid || pidOf.get(dv) || ''
    const key = pid || dv
    const landing = !r.page.endsWith('/thank-you')
    let p = map.get(key)
    if (!p) {
      p = {
        key, known: !!pid, firstAt: r.first_at, lastAt: r.last_at, days: 0, views: 0, seconds: 0, scroll: 0,
        section: '', sectionNo: 0, source: '', ad: '', device: r.device || '', country: r.country || '',
        price: false, hero: false, buy: false, paid: false, daySet: new Set(),
      }
      map.set(key, p)
    }
    p.daySet.add(r.day)
    p.paid ||= !!r.paid_at
    if (r.last_at > p.lastAt) p.lastAt = r.last_at
    if (!landing) continue
    // Πηγή = από πού ήρθε την πρώτη φορά
    if (!p.source || r.first_at < p.firstAt) {
      p.source = r.source
      p.ad = r.content || r.campaign || ''
    }
    if (r.first_at < p.firstAt) p.firstAt = r.first_at
    p.views += r.views
    p.seconds += r.seconds
    p.scroll = Math.max(p.scroll, r.max_scroll)
    if (r.section_no > p.sectionNo) { p.sectionNo = r.section_no; p.section = r.last_section || '' }
    p.price ||= !!r.price_at
    p.hero ||= !!r.hero_at
    p.buy ||= !!r.buy_at
  }
  return [...map.values()].map(({ daySet, ...p }) => ({ ...p, days: daySet.size })).filter((p) => p.views > 0)
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const re = /^\d{4}-\d{2}-\d{2}$/
    const product = sp.get('product') === '30days' ? '30days' : '63days'
    const to = re.test(sp.get('to') || '') ? sp.get('to')! : athensDay()
    const from = re.test(sp.get('from') || '') ? sp.get('from')! : athensDay(new Date(Date.now() - 6 * 864e5))

    // 1) Επισκέπτες
    const { data: firstRow, error: firstErr } = await supabaseAdmin
      .from('journeys').select('first_at').order('id').limit(1)
    if (firstErr) throw new Error(firstErr.message)
    const trackingSince: string | null = firstRow?.[0]?.first_at || null

    const rows: Row[] = []
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabaseAdmin
        .from('journeys').select('*')
        .like('page', `/${product}%`)
        .gte('day', from).lte('day', to)
        .order('id').range(offset, offset + 999)
      if (error) throw new Error(error.message)
      rows.push(...((data || []) as Row[]))
      if (!data || data.length < 1000) break
    }
    const people = toPeople(rows)

    // 2) Πωλήσεις
    const stripe = getStripeClient()
    const gte = Math.floor(athensMidnight(from) / 1000)
    const lt = Math.floor((athensMidnight(to) + 26 * 3600e3) / 1000)
    const byPid = new Map(people.filter((p) => p.known).map((p) => [p.key, p]))
    const buyers: { at: string; name: string; email: string; amount: number; source: string; ad: string; person: Person | null }[] = []
    const unclear: { at: string; name: string; email: string; amount: number }[] = []
    let refunded = 0
    for await (const c of stripe.charges.list({ created: { gte, lt }, limit: 100 })) {
      if (c.status !== 'succeeded') continue
      const at = new Date(c.created * 1000)
      const d = athensDay(at)
      if (d < from || d > to) continue
      const m = (c.metadata || {}) as Record<string, string>
      const base = {
        at: at.toISOString(),
        name: c.billing_details?.name || '',
        email: c.billing_details?.email || c.receipt_email || '',
        amount: (c.amount - (c.amount_refunded || 0)) / 100,
      }
      if (m.product === product) {
        if (c.refunded) { refunded++; continue }
        const person = (m.ws_pid && byPid.get(m.ws_pid)) || null
        buyers.push({ ...base, source: m.utm_source || person?.source || '', ad: m.utm_content || m.utm_campaign || person?.ad || '', person })
      } else if (product === '63days' && !m.product && !m.app && !m.kind && !m.program && !c.refunded && PRICES_63.includes(c.amount / 100)) {
        unclear.push(base)
      }
    }

    // 3) Χωνί. Η μετατροπή υπολογίζεται μόνο για πωλήσεις αφότου άρχισε η μέτρηση.
    const count = (f: (p: Person) => boolean) => people.filter(f).length
    const salesTracked = trackingSince ? buyers.filter((b) => b.at >= trackingSince).length : 0
    const revenue = buyers.reduce((t, b) => t + b.amount, 0)
    const secs = people.map((p) => p.seconds).sort((a, b) => a - b)

    const daily: Record<string, { visitors: number; sales: number; revenue: number }> = {}
    const day = (d: string) => (daily[d] ||= { visitors: 0, sales: 0, revenue: 0 })
    const seen = new Set<string>()
    for (const r of rows) {
      if (r.page.endsWith('/thank-you') || seen.has(`${r.day}|${r.visitor}`)) continue
      seen.add(`${r.day}|${r.visitor}`)
      day(r.day).visitors++
    }
    for (const b of buyers) {
      const x = day(athensDay(new Date(b.at)))
      x.sales++
      x.revenue += b.amount
    }

    const tally = (key: (p: Person) => string) => {
      const t: Record<string, { people: number; price: number; buy: number; paid: number }> = {}
      for (const p of people) {
        const x = (t[key(p)] ||= { people: 0, price: 0, buy: 0, paid: 0 })
        x.people++
        if (p.price) x.price++
        if (p.buy) x.buy++
        if (p.paid) x.paid++
      }
      return Object.entries(t).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.people - a.people)
    }

    return NextResponse.json({
      success: true,
      product, from, to, trackingSince,
      trackingDay: trackingSince ? athensDay(new Date(trackingSince)) : null,
      funnel: {
        people: people.length,
        half: count((p) => p.scroll >= 50),
        price: count((p) => p.price),
        buy: count((p) => p.buy),
        salesTracked,
        medianSeconds: secs.length ? secs[Math.floor(secs.length / 2)] : 0,
      },
      sales: { count: buyers.length, revenue: Math.round(revenue * 100) / 100, refunded },
      buyers: buyers.sort((a, b) => b.at.localeCompare(a.at)),
      unclear,
      sources: tally((p) => p.source || 'direct'),
      left: tally((p) => (p.paid || p.buy ? '' : p.section || 'Πρώτη οθόνη')).filter((x) => x.name),
      people: people.sort((a, b) => b.lastAt.localeCompare(a.lastAt)).slice(0, 200).map((p) => ({ ...p, key: p.key.slice(-5) })),
      daily: Object.entries(daily).sort((a, b) => b[0].localeCompare(a[0])).map(([d, v]) => ({ day: d, ...v })),
    })
  } catch (err) {
    return NextResponse.json({ success: false, error: (err as Error).message }, { status: 500 })
  }
}
