import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/manychat-utils'
import { BOTS, athensDay, clip, visitorHash } from '@/lib/visitor'

export const dynamic = 'force-dynamic'

/**
 * Μετρητής του cookie banner. Γράφεται στον page_visits ως «consent:<ενέργεια>:<σελίδα>».
 * Δεν γράφει τίποτα στη συσκευή, δεν κρατάει IP. (Οι επισκέψεις μετριούνται στο /api/ev.)
 */
const CONSENT_ACTIONS = ['shown', 'accept', 'reject', 'partial']
const CONSENT_PAGE = /^\/[a-z0-9\-/]{0,50}$/

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get('user-agent') || ''
    if (!ua || BOTS.test(ua)) return new NextResponse(null, { status: 204 })

    const body = await req.json().catch(() => ({}))
    if (!CONSENT_ACTIONS.includes(body.consent)) return new NextResponse(null, { status: 204 })
    const path = clip(body.page, 60).toLowerCase().replace(/\/+$/, '') || '/'
    const day = athensDay()

    await supabaseAdmin.rpc('page_visit_hit', {
      p_day: day,
      p_page: `consent:${body.consent}:${CONSENT_PAGE.test(path) ? path : '/other'}`,
      p_visitor: visitorHash(req, day),
      p_source: 'direct',
      p_medium: null,
      p_campaign: null,
    })
  } catch (err) {
    console.error('pv failed:', err)
  }
  return new NextResponse(null, { status: 204 })
}
