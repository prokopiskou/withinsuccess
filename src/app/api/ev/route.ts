import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/manychat-utils'
import { BOTS, athensDay, clip, sourceOf, visitorHash } from '@/lib/visitor'

export const dynamic = 'force-dynamic'

/** Διαδρομή επισκέπτη (από components/Journey.tsx). Μία γραμμή ανά άνθρωπο, μέρα και σελίδα. */
const PAGES = /^\/(30days(-tt)?|63days(-[a-z]+)?)(\/thank-you)?$/

const int = (v: unknown, max: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0
}

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get('user-agent') || ''
    if (!ua || BOTS.test(ua)) return new NextResponse(null, { status: 204 })

    const b = await req.json().catch(() => ({}))
    const page = clip(b.page, 60).toLowerCase().replace(/\/+$/, '')
    if (!PAGES.test(page)) return new NextResponse(null, { status: 204 })

    const day = athensDay()
    const { error } = await supabaseAdmin.rpc('journey_hit', {
      j: {
        day,
        page,
        visitor: visitorHash(req, day),
        pid: /^[0-9a-f]{32}$/.test(clip(b.pid, 40)) ? b.pid : null,
        views: b.view === true ? 1 : 0,
        seconds: int(b.seconds, 120),
        scroll: int(b.scroll, 100),
        section: clip(b.section, 60) || null,
        section_no: int(b.section_no, 60),
        source: sourceOf(clip(b.utm_source), clip(b.ref, 300), b.fbclid === true, b.ttclid === true),
        medium: clip(b.utm_medium) || null,
        campaign: clip(b.utm_campaign, 120) || null,
        content: clip(b.utm_content, 120) || null,
        device: /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'κινητό' : 'υπολογιστής',
        country: clip(req.headers.get('x-vercel-ip-country'), 2) || null,
        price: b.price === true,
        hero: b.hero === true,
        buy: b.buy === true,
        paid: b.paid === true && page.endsWith('/thank-you'),
      },
    })
    if (error) console.error('ev failed:', error.message)
  } catch (err) {
    console.error('ev failed:', err)
  }
  return new NextResponse(null, { status: 204 })
}
