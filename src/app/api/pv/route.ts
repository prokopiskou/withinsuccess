import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { supabaseAdmin } from '@/lib/manychat-utils'

export const dynamic = 'force-dynamic'

/**
 * Μετρητής επισκέψεων χωρίς cookies (30 Μέρες, 63 Μέρες).
 * Δεν γράφει τίποτα στη συσκευή. Δεν κρατάει IP.
 * Επισκέπτης = hash(μυστικό + ημέρα + IP + browser), αλλάζει κάθε μέρα.
 */
const PAGES = /^\/(30days(-tt)?|63days(-[a-z]+)?(\/[a-z]+)?)$/
const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|headless|lighthouse|pingdom|uptime|vercel/i

function athensDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

function clip(v: unknown, n = 80): string {
  return typeof v === 'string' ? v.trim().slice(0, n) : ''
}

function sourceOf(utmSource: string, referrer: string, fbclid: boolean, ttclid: boolean): string {
  if (utmSource) return utmSource.toLowerCase()
  let host = ''
  try { host = referrer ? new URL(referrer).hostname.replace(/^www\./, '') : '' } catch {}
  if (host.endsWith('withinsuccess.gr')) return 'internal'
  if (host.includes('instagram')) return 'instagram'
  if (host.includes('facebook') || host === 'fb.com' || host.endsWith('.fb.com')) return 'facebook'
  if (host.includes('tiktok')) return 'tiktok'
  if (host.includes('google')) return 'google'
  if (host.includes('youtube')) return 'youtube'
  if (fbclid) return 'meta'
  if (ttclid) return 'tiktok'
  if (host) return host
  return 'direct'
}

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get('user-agent') || ''
    if (!ua || BOTS.test(ua)) return new NextResponse(null, { status: 204 })

    const body = await req.json().catch(() => ({}))
    const page = clip(body.page, 60).toLowerCase().replace(/\/+$/, '')
    if (!PAGES.test(page)) return new NextResponse(null, { status: 204 })

    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || ''
    const day = athensDay()
    const secret = process.env.PV_SALT || process.env.SUPABASE_SERVICE_KEY || 'ws'
    const visitor = createHash('sha256').update(`${secret}|${day}|${ip}|${ua}`).digest('hex').slice(0, 24)

    const source = sourceOf(clip(body.utm_source), clip(body.ref, 300), !!body.fbclid, !!body.ttclid)

    await supabaseAdmin.rpc('page_visit_hit', {
      p_day: day,
      p_page: page,
      p_visitor: visitor,
      p_source: source,
      p_medium: clip(body.utm_medium) || null,
      p_campaign: clip(body.utm_campaign, 120) || null,
    })
  } catch (err) {
    console.error('pv failed:', err)
  }
  return new NextResponse(null, { status: 204 })
}
