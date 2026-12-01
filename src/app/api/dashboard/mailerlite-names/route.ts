import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const ML = 'https://connect.mailerlite.com/api'

/**
 * Διόρθωση μικρού ονόματος (πεδίο name) σε υπάρχοντες subscribers του MailerLite.
 *
 * GET  ?emails=a@x.gr,b@y.gr        → τρέχον όνομα κάθε email (καμία αλλαγή)
 * POST { updates: [{ email, name }] } → γράφει το name ('' = κενό). Μόνο σε όσους ΥΠΑΡΧΟΥΝ ήδη.
 *
 * Προστατεύεται από το login του dashboard (src/proxy.ts → /api/dashboard/*).
 */
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

async function ml(path: string, init: RequestInit = {}): Promise<Response> {
  for (let t = 0; t < 3; t++) {
    const res = await fetch(`${ML}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${process.env.MAILERLITE_API_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    })
    if (res.status !== 429) return res
    await sleep((parseInt(res.headers.get('retry-after') || '3', 10) || 3) * 1000)
  }
  return fetch(`${ML}${path}`, init)
}

type Sub = { id: string; email: string; fields?: { name?: string | null } }

async function find(email: string): Promise<Sub | null> {
  const r = await ml(`/subscribers/${encodeURIComponent(email)}`)
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`MailerLite ${r.status}`)
  return ((await r.json()).data as Sub) || null
}

export async function GET(req: NextRequest) {
  if (!process.env.MAILERLITE_API_KEY) return NextResponse.json({ error: 'Λείπει MAILERLITE_API_KEY' }, { status: 500 })
  const emails = (req.nextUrl.searchParams.get('emails') || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean).slice(0, 100)
  const out: { email: string; name: string | null; found: boolean }[] = []
  for (const email of emails) {
    const s = await find(email).catch(() => null)
    out.push({ email, name: s?.fields?.name ?? null, found: !!s })
  }
  return NextResponse.json({ subscribers: out })
}

export async function POST(req: NextRequest) {
  if (!process.env.MAILERLITE_API_KEY) return NextResponse.json({ error: 'Λείπει MAILERLITE_API_KEY' }, { status: 500 })
  const body = (await req.json().catch(() => ({}))) as { updates?: { email?: string; name?: string }[] }
  const updates = (body.updates || []).filter(u => u.email && typeof u.name === 'string').slice(0, 100)
  const done: string[] = []
  const missing: string[] = []
  const failed: string[] = []
  for (const u of updates) {
    const email = u.email!.trim().toLowerCase()
    try {
      const s = await find(email)
      if (!s) { missing.push(email); continue }
      const r = await ml(`/subscribers/${s.id}`, { method: 'PUT', body: JSON.stringify({ fields: { name: u.name!.trim() } }) })
      ;(r.ok ? done : failed).push(email)
    } catch {
      failed.push(email)
    }
    await sleep(300)
  }
  return NextResponse.json({ updated: done.length, missing, failed })
}
