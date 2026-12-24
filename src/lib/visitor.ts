import { createHash } from 'crypto'
import type { NextRequest } from 'next/server'

/** Κοινά για τους μετρητές χωρίς cookies (/api/pv, /api/ev) και το checkout. Μόνο server. */
export const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|headless|lighthouse|pingdom|uptime|vercel/i

export function athensDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** hash(μυστικό + ημέρα + IP + browser). Αλλάζει κάθε μέρα και δεν αντιστρέφεται. */
export function visitorHash(req: NextRequest, day = athensDay()) {
  const ua = req.headers.get('user-agent') || ''
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || ''
  const secret = process.env.PV_SALT || process.env.SUPABASE_SERVICE_KEY || 'ws'
  return createHash('sha256').update(`${secret}|${day}|${ip}|${ua}`).digest('hex').slice(0, 24)
}

export function clip(v: unknown, n = 80): string {
  return typeof v === 'string' ? v.trim().slice(0, n) : ''
}

export function sourceOf(utmSource: string, referrer: string, fbclid: boolean, ttclid: boolean): string {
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
