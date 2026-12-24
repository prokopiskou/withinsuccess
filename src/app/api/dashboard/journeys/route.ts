import { NextRequest, NextResponse } from 'next/server'
import { getLaunchData } from '@/lib/launchData'
import { athensDay } from '@/lib/visitor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** GET ?product=63days|30days&from=YYYY-MM-DD&to=YYYY-MM-DD (ημέρες Αθήνας) */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const re = /^\d{4}-\d{2}-\d{2}$/
    const product = sp.get('product') === '30days' ? '30days' : '63days'
    const to = re.test(sp.get('to') || '') ? sp.get('to')! : athensDay()
    const from = re.test(sp.get('from') || '') ? sp.get('from')! : athensDay(new Date(Date.now() - 6 * 864e5))
    return NextResponse.json({ success: true, ...(await getLaunchData(product, from, to)) })
  } catch (err) {
    return NextResponse.json({ success: false, error: (err as Error).message }, { status: 500 })
  }
}
