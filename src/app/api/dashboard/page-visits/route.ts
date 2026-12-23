import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/manychat-utils'
import { getStripeClient } from '@/lib/stripeClient'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Επισκέψεις (μετρητής χωρίς cookies) + πωλήσεις Stripe για 30 Μέρες και 63 Μέρες.
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD (ημέρες Αθήνας, και οι δύο μέσα)
 */
type Product = '30days' | '63days'
const productOfPage = (page: string): Product | null =>
  page.startsWith('/30days') ? '30days' : page.startsWith('/63days') ? '63days' : null

function productOfCharge(amountCents: number, meta: Record<string, string>): Product | null {
  if (meta.product === '30days' || meta.product === '63days') return meta.product
  const eur = amountCents / 100
  if (eur === 9 || eur === 15) return '30days'
  if (eur >= 65 && eur <= 119) return '63days'
  return null
}

function athensDay(d: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** Μεσάνυχτα Αθήνας → timestamp (χειμερινή/θερινή ώρα σωστά) */
function athensMidnight(day: string): number {
  for (const off of ['+02:00', '+03:00']) {
    const t = Date.parse(`${day}T00:00:00${off}`)
    if (athensDay(new Date(t)) === day && athensDay(new Date(t - 1)) !== day) return t
  }
  return Date.parse(`${day}T00:00:00+02:00`)
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const re = /^\d{4}-\d{2}-\d{2}$/
    const to = re.test(sp.get('to') || '') ? sp.get('to')! : athensDay(new Date())
    const from = re.test(sp.get('from') || '') ? sp.get('from')! : athensDay(new Date(Date.now() - 29 * 864e5))

    // 1) Επισκέψεις
    const rows: { day: string; page: string; source: string; views: number }[] = []
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabaseAdmin
        .from('page_visits')
        .select('day,page,source,views')
        .like('page', '/%') // όχι οι γραμμές του cookie banner (consent:…)
        .gte('day', from)
        .lte('day', to)
        .range(offset, offset + 999)
      if (error) throw new Error(error.message)
      rows.push(...(data || []))
      if (!data || data.length < 1000) break
    }

    const blank = () => ({ visitors: 0, views: 0, sales: 0, revenue: 0, sources: {} as Record<string, number>, pages: {} as Record<string, number>, daily: {} as Record<string, { visitors: number; sales: number; revenue: number }> })
    const out: Record<Product, ReturnType<typeof blank>> = { '30days': blank(), '63days': blank() }
    const dayOf = (p: Product, d: string) => (out[p].daily[d] ||= { visitors: 0, sales: 0, revenue: 0 })

    for (const r of rows) {
      const p = productOfPage(r.page)
      if (!p) continue
      const o = out[p]
      o.visitors++
      o.views += r.views || 1
      o.sources[r.source] = (o.sources[r.source] || 0) + 1
      o.pages[r.page] = (o.pages[r.page] || 0) + 1
      dayOf(p, r.day).visitors++
    }

    // 2) Πωλήσεις (Stripe, μικτά, χωρίς επιστροφές)
    const stripe = getStripeClient()
    const gte = Math.floor(athensMidnight(from) / 1000)
    const lt = Math.floor((athensMidnight(to) + 26 * 3600e3) / 1000) // ως το τέλος της ημέρας `to`
    for await (const c of stripe.charges.list({ created: { gte, lt }, limit: 100 })) {
      if (c.status !== 'succeeded' || c.refunded) continue
      const d = athensDay(new Date(c.created * 1000))
      if (d < from || d > to) continue
      const p = productOfCharge(c.amount, (c.metadata || {}) as Record<string, string>)
      if (!p) continue
      const eur = (c.amount - (c.amount_refunded || 0)) / 100
      out[p].sales++
      out[p].revenue += eur
      dayOf(p, d).sales++
      dayOf(p, d).revenue += eur
    }

    const products = (Object.keys(out) as Product[]).map((p) => {
      const o = out[p]
      return {
        product: p,
        visitors: o.visitors,
        views: o.views,
        sales: o.sales,
        revenue: Math.round(o.revenue * 100) / 100,
        conversionRate: o.visitors ? Math.round((o.sales / o.visitors) * 10000) / 100 : 0,
        revenuePer1000: o.visitors ? Math.round((o.revenue / o.visitors) * 1000) : 0,
        sources: Object.entries(o.sources).sort((a, b) => b[1] - a[1]).map(([source, visitors]) => ({ source, visitors })),
        pages: Object.entries(o.pages).sort((a, b) => b[1] - a[1]).map(([page, visitors]) => ({ page, visitors })),
        daily: Object.entries(o.daily).sort((a, b) => a[0].localeCompare(b[0])).map(([day, v]) => ({ day, ...v, revenue: Math.round(v.revenue * 100) / 100 })),
      }
    })

    return NextResponse.json({ success: true, from, to, products })
  } catch (err) {
    return NextResponse.json({ success: false, error: (err as Error).message }, { status: 500 })
  }
}
