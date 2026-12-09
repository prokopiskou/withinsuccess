import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { getStripeClient } from '@/lib/stripeClient'
import { getGA4Client, getPropertyPath } from '@/lib/ga4Client'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Μετατροπή ανά landing page για ένα πρόγραμμα.
 * GET ?product=63days|30days&from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * Πωλήσεις: Stripe checkout sessions (metadata.utm_landing_path = η σελίδα όπου μπήκε πρώτη φορά).
 * Επισκέψεις: GA4, περίοδοι σύνδεσης ανά landing page (μόνο όσοι δέχτηκαν cookies → σχετική σύγκριση).
 * Μόνο ανάγνωση. Προστατεύεται από το login του dashboard.
 */
const PRODUCT_IDS: Record<string, string> = { '63days': 'prod_UKYraSNGQgor0D', '30days': 'prod_Rxeqpm5IWwBxef' }

function productIdOf(item: Stripe.LineItem): string {
  const p = item.price?.product
  return typeof p === 'string' ? p : (p as Stripe.Product | undefined)?.id || ''
}

const clean = (p: string) => (p || '').split('?')[0].replace(/\/+$/, '') || '/'

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const product = sp.get('product') === '30days' ? '30days' : '63days'
    const re = /^\d{4}-\d{2}-\d{2}$/
    const from = re.test(sp.get('from') || '') ? sp.get('from')! : '2026-04-01'
    const to = re.test(sp.get('to') || '') ? sp.get('to')! : '2026-05-20'
    const gte = Math.floor(Date.parse(`${from}T00:00:00+03:00`) / 1000)
    const lte = Math.floor(Date.parse(`${to}T23:59:59+03:00`) / 1000)

    // 1) Πωλήσεις ανά landing
    const stripe = getStripeClient()
    const sales: Record<string, { sales: number; revenue: number; sources: Record<string, number> }> = {}
    let total = 0
    for await (const s of stripe.checkout.sessions.list({ created: { gte, lte }, status: 'complete', limit: 100, expand: ['data.line_items'] })) {
      if (s.payment_status !== 'paid') continue
      const is = (s.line_items?.data || []).some(i => productIdOf(i) === PRODUCT_IDS[product]) || s.metadata?.product === product
      if (!is) continue
      const md = s.metadata || {}
      const path = md.utm_landing_path ? clean(md.utm_landing_path) : md.source === 'manychat_agent' ? '(manychat link)' : '(άγνωστο)'
      const src = md.utm_source || (md.source === 'manychat_agent' ? 'manychat' : '(χωρίς utm)')
      const row = (sales[path] ||= { sales: 0, revenue: 0, sources: {} })
      row.sales++
      row.revenue += (s.amount_total || 0) / 100
      row.sources[src] = (row.sources[src] || 0) + 1
      total++
    }

    // 2) Επισκέψεις ανά landing (GA4)
    const visits: Record<string, number> = {}
    try {
      const ga = getGA4Client()
      const r = await ga.properties.runReport({
        property: getPropertyPath(),
        requestBody: {
          dateRanges: [{ startDate: from, endDate: to }],
          dimensions: [{ name: 'landingPage' }],
          metrics: [{ name: 'sessions' }],
          dimensionFilter: { filter: { fieldName: 'landingPage', stringFilter: { matchType: 'BEGINS_WITH', value: `/${product}` } } },
          limit: '100',
        },
      })
      for (const row of r.data.rows || []) {
        const p = clean(row.dimensionValues?.[0]?.value || '')
        visits[p] = (visits[p] || 0) + parseInt(row.metricValues?.[0]?.value || '0', 10)
      }
    } catch (e) {
      console.error('landing-conversions GA4 failed:', e)
    }

    const paths = Array.from(new Set([...Object.keys(sales), ...Object.keys(visits)]))
    const rows = paths.map(p => {
      const s = sales[p] || { sales: 0, revenue: 0, sources: {} }
      const v = visits[p] || 0
      return {
        landing: p,
        gaSessions: v,
        sales: s.sales,
        revenue: Math.round(s.revenue * 100) / 100,
        salesPer100Sessions: v ? Math.round((s.sales / v) * 10000) / 100 : null,
        sources: s.sources,
      }
    }).sort((a, b) => b.sales - a.sales || b.gaSessions - a.gaSessions)

    return NextResponse.json({ success: true, product, from, to, totalSales: total, rows })
  } catch (err) {
    return NextResponse.json({ success: false, error: (err as Error).message }, { status: 500 })
  }
}
