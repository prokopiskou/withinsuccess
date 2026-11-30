import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { getStripeClient } from '@/lib/stripeClient'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const PRODUCT_ID_30DAYS = 'prod_Rxeqpm5IWwBxef'
const DEFAULT_SINCE = '2026-11-23'

/**
 * Αγοραστές των 30 Μερών από το Stripe: email + όνομα όπως γράφτηκε στην πληρωμή.
 *
 * GET ?since=YYYY-MM-DD (προεπιλογή 2026-11-23)
 *
 * Ένας ανά email (η πρώτη αγορά). Εξαιρούνται όσοι πήραν πλήρη επιστροφή χρημάτων.
 * Μόνο ανάγνωση. Προστατεύεται από το login του dashboard (src/proxy.ts → /api/dashboard/*).
 */
type Buyer = { email: string; name: string; at: string }

function productIdOf(item: Stripe.LineItem): string {
  const p = item.price?.product
  return typeof p === 'string' ? p : (p as Stripe.Product | undefined)?.id || ''
}

export async function GET(req: NextRequest) {
  try {
    const since = req.nextUrl.searchParams.get('since') || DEFAULT_SINCE
    if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) {
      return NextResponse.json({ success: false, error: 'since=YYYY-MM-DD' }, { status: 400 })
    }
    const gte = Math.floor(new Date(`${since}T00:00:00+02:00`).getTime() / 1000)

    const stripe = getStripeClient()
    const byEmail = new Map<string, Buyer & { created: number }>()
    let sessions = 0
    let refunded = 0

    for await (const s of stripe.checkout.sessions.list({
      created: { gte },
      status: 'complete',
      limit: 100,
      expand: ['data.line_items', 'data.payment_intent.latest_charge'],
    })) {
      if (s.payment_status !== 'paid') continue
      const is30 =
        (s.line_items?.data || []).some(i => productIdOf(i) === PRODUCT_ID_30DAYS) || s.metadata?.product === '30days'
      if (!is30) continue
      sessions++

      const pi = s.payment_intent as Stripe.PaymentIntent | null
      const charge = (pi?.latest_charge || null) as Stripe.Charge | null
      if (charge && (charge.amount_refunded || 0) >= (s.amount_total || 0) && (s.amount_total || 0) > 0) {
        refunded++
        continue
      }

      const email = (s.customer_details?.email || s.customer_email || '').toLowerCase().trim()
      if (!email) continue
      const prev = byEmail.get(email)
      if (!prev || s.created < prev.created) {
        byEmail.set(email, {
          email,
          name: (s.customer_details?.name || '').trim(),
          at: new Date(s.created * 1000).toISOString(),
          created: s.created,
        })
      }
    }

    const buyers: Buyer[] = [...byEmail.values()]
      .sort((a, b) => a.created - b.created)
      .map(({ email, name, at }) => ({ email, name, at }))

    return NextResponse.json({ success: true, since, paidSessions: sessions, refunded, count: buyers.length, buyers })
  } catch (err) {
    console.error('buyers-30days failed:', err)
    return NextResponse.json({ success: false, error: (err as Error).message }, { status: 500 })
  }
}
