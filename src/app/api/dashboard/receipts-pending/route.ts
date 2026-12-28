import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { getStripeClient } from '@/lib/stripeClient'

export const dynamic = 'force-dynamic'

/**
 * Αγορές του 63 ΧΩΡΙΣ απόδειξη (παύση αυτόματης έκδοσης από 28/12/2026).
 * Το webhook γράφει metadata receipt_status=deferred σε κάθε PaymentIntent / Invoice.
 *
 *   GET /api/dashboard/receipts-pending            → JSON λίστα + σύνολα
 *   GET /api/dashboard/receipts-pending?format=csv → CSV για τον λογιστή / την έκδοση
 */
type Row = {
  date: string
  name: string
  email: string
  product: string
  quantity: number
  amount: number
  paypal: boolean
  stripe_object: string
  stripe_id: string
  ref: string
}

const QUERY = "metadata['receipt_status']:'deferred'"

function toRow(kind: 'payment_intent' | 'invoice', id: string, created: number, m: Stripe.Metadata | null | undefined): Row {
  const md = m || {}
  return {
    date: new Date((created || 0) * 1000).toLocaleString('sv-SE', { timeZone: 'Europe/Athens' }),
    name: md.receipt_name || '',
    email: md.receipt_email || '',
    product: md.receipt_product || '',
    quantity: Number(md.receipt_qty || 1),
    amount: Number(md.receipt_amount_cents || 0) / 100,
    paypal: md.receipt_paypal === '1',
    stripe_object: kind,
    stripe_id: id,
    ref: md.receipt_ref || '',
  }
}

async function collect(): Promise<Row[]> {
  const stripe = getStripeClient()
  const rows: Row[] = []
  for await (const pi of stripe.paymentIntents.search({ query: QUERY, limit: 100 })) {
    if (pi.status !== 'succeeded') continue
    rows.push(toRow('payment_intent', pi.id, pi.created, pi.metadata))
  }
  for await (const inv of stripe.invoices.search({ query: QUERY, limit: 100 })) {
    if (inv.status !== 'paid') continue
    rows.push(toRow('invoice', inv.id || '', inv.created, inv.metadata))
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date))
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '')
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function GET(req: NextRequest) {
  try {
    const rows = await collect()
    const total = Math.round(rows.reduce((t, r) => t + r.amount, 0) * 100) / 100

    if (req.nextUrl.searchParams.get('format') === 'csv') {
      const head = ['Ημερομηνία', 'Όνομα', 'Email', 'Προϊόν', 'Ποσότητα', 'Ποσό €', 'PayPal', 'Stripe', 'Stripe ID', 'Αναφορά']
      const body = rows.map(r => [r.date, r.name, r.email, r.product, r.quantity, r.amount.toFixed(2), r.paypal ? 'ναι' : 'όχι', r.stripe_object, r.stripe_id, r.ref].map(csvCell).join(';'))
      const csv = '\uFEFF' + [head.join(';'), ...body].join('\n')
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="apodeixeis-ekkremeis-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      })
    }

    return NextResponse.json({ count: rows.length, total, rows })
  } catch (err) {
    console.error('[receipts-pending]', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
