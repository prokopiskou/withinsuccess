import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'

// ============================================================
// Server-side Lead → Meta Conversions API
// Καλείται από το trackLead() ΜΟΝΟ όταν ο χρήστης έχει δώσει ρητό marketing consent.
// Dedup με το browser pixel μέσω κοινού event_id.
// ============================================================

export const dynamic = 'force-dynamic'

const META_PIXEL_ID = '1653590555890252'
const CATEGORIES = new Set(['quiz', 'seminars', '1-1', 'newsletter', 'general'])

const sha256 = (v: string) => crypto.createHash('sha256').update(v.trim().toLowerCase()).digest('hex')

export async function POST(req: NextRequest) {
  const token = process.env.META_CAPI_ACCESS_TOKEN
  if (!token) return new NextResponse(null, { status: 204 })

  const body = await req.json().catch(() => null)
  const eventId = typeof body?.eventId === 'string' ? body.eventId : ''
  const category = typeof body?.category === 'string' ? body.category : ''
  if (!/^lead_\d{10,}_[a-z0-9]{1,12}$/.test(eventId) || !CATEGORIES.has(category)) {
    return NextResponse.json({ ok: false }, { status: 400 })
  }
  const source = typeof body?.source === 'string' ? body.source.slice(0, 80) : category
  const email = typeof body?.email === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email) ? body.email : null
  const rawUrl = typeof body?.url === 'string' ? body.url : ''
  const url = rawUrl.startsWith('https://withinsuccess.gr') ? rawUrl.slice(0, 500) : 'https://withinsuccess.gr'

  const userData: Record<string, string | string[]> = {}
  if (email) {
    userData.em = [sha256(email)]
    userData.external_id = [sha256(email)]
  }
  const fbp = req.cookies.get('_fbp')?.value
  const fbc = req.cookies.get('_fbc')?.value
  if (fbp) userData.fbp = fbp
  if (fbc) userData.fbc = fbc
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
  if (ip) userData.client_ip_address = ip
  const ua = req.headers.get('user-agent')
  if (ua) userData.client_user_agent = ua

  try {
    const res = await fetch(`https://graph.facebook.com/v18.0/${META_PIXEL_ID}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_token: token,
        data: [{
          event_name: 'Lead',
          event_time: Math.floor(Date.now() / 1000),
          event_id: eventId,
          action_source: 'website',
          event_source_url: url,
          user_data: userData,
          custom_data: { content_category: category, content_name: source },
        }],
      }),
    })
    if (!res.ok) console.error(`Meta CAPI Lead error (${res.status}):`, await res.text())
  } catch (err) {
    console.error('Meta CAPI Lead failed:', err)
  }

  return NextResponse.json({ ok: true })
}
