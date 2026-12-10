import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/manychat-utils'

export const dynamic = 'force-dynamic'

/**
 * SMS υπενθύμιση 2 ώρες πριν από κάθε «Ενημερωτική» του Calendly.
 * Καλείται κάθε 5 λεπτά από Supabase pg_cron (supabase/calendly-sms.sql).
 * Ασφαλές να κληθεί από οποιονδήποτε: κάθε invitee «κλειδώνεται» στον πίνακα
 * sms_reminders πριν σταλεί, άρα κάθε SMS φεύγει μία φορά.
 *
 * Env: CALENDLY_TOKEN, BULKGATE_APP_ID, BULKGATE_APP_TOKEN
 * Προαιρετικά: CALENDLY_EVENT_NAME (default «Ενημερωτική»), SMS_SENDER (default WSuccess)
 */

const CAL = 'https://api.calendly.com'
const EVENT_NAME = (process.env.CALENDLY_EVENT_NAME || 'Ενημερωτική').toLowerCase()
const SENDER = process.env.SMS_SENDER || 'WSuccess'
const LEAD_MIN = 120 // στέλνουμε όταν απέχει ≤ 2 ώρες
const MIN_MIN = 15 // αν κλείστηκε τελευταία στιγμή (< 15'), δεν στέλνουμε

function smsText(firstName: string, time: string) {
  const name = firstName ? ` ${firstName}` : ''
  return `Γεια σου${name}. Τα λέμε σήμερα στις ${time}. Προκόπης, WithinSuccess`
}

async function cal(path: string) {
  const r = await fetch(path.startsWith('http') ? path : CAL + path, {
    headers: { Authorization: `Bearer ${process.env.CALENDLY_TOKEN}` },
    cache: 'no-store',
  })
  if (!r.ok) throw new Error(`Calendly ${r.status}: ${await r.text()}`)
  return r.json()
}

function normalizePhone(raw?: string | null): string | null {
  if (!raw) return null
  let d = raw.replace(/[^\d+]/g, '')
  if (d.startsWith('+')) d = d.slice(1)
  if (d.startsWith('00')) d = d.slice(2)
  if (/^69\d{8}$/.test(d)) d = '30' + d
  return /^\d{10,15}$/.test(d) ? d : null
}

type QA = { question: string; answer: string }
function findPhone(inv: { text_reminder_number?: string | null; questions_and_answers?: QA[] }) {
  const qa = (inv.questions_and_answers || []).find((q) =>
    /κινητ|τηλ|phone|mobile/i.test(q.question),
  )
  return normalizePhone(inv.text_reminder_number) || normalizePhone(qa?.answer)
}

function athensTime(iso: string) {
  return new Intl.DateTimeFormat('el-GR', {
    timeZone: 'Europe/Athens',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

async function sendSms(number: string, text: string) {
  const r = await fetch('https://portal.bulkgate.com/api/2.0/advanced/transactional', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      application_id: process.env.BULKGATE_APP_ID,
      application_token: process.env.BULKGATE_APP_TOKEN,
      number,
      text,
      country: 'gr',
      duplicates_check: 'on',
      tag: 'calendly-reminder',
      channel: { sms: { sender_id: 'gText', sender_id_value: SENDER, unicode: true } },
    }),
  })
  const body = await r.json().catch(() => ({}))
  if (!r.ok || body?.error) throw new Error(`BulkGate ${r.status}: ${JSON.stringify(body)}`)
  return body
}

export async function GET() {
  if (!process.env.CALENDLY_TOKEN || !process.env.BULKGATE_APP_ID || !process.env.BULKGATE_APP_TOKEN) {
    return NextResponse.json({ ok: false, error: 'missing env' }, { status: 500 })
  }

  const now = Date.now()
  const me = await cal('/users/me')
  const userUri: string = me.resource.uri

  const qs = new URLSearchParams({
    user: userUri,
    status: 'active',
    min_start_time: new Date(now + MIN_MIN * 60_000).toISOString(),
    max_start_time: new Date(now + LEAD_MIN * 60_000).toISOString(),
    count: '100',
  })
  const events = (await cal(`/scheduled_events?${qs}`)).collection as {
    uri: string
    name: string
    start_time: string
  }[]

  const results: Record<string, unknown>[] = []

  for (const ev of events.filter((e) => e.name.toLowerCase().includes(EVENT_NAME))) {
    const invitees = (await cal(`${ev.uri}/invitees?status=active&count=100`)).collection

    for (const inv of invitees) {
      const phone = findPhone(inv)

      // Κλείδωμα: αν υπάρχει ήδη γραμμή για αυτόν τον invitee, το προσπερνάμε.
      const { data: locked, error: lockErr } = await supabaseAdmin
        .from('sms_reminders')
        .insert({
          invitee_uri: inv.uri,
          event_uri: ev.uri,
          event_start: ev.start_time,
          name: inv.name,
          phone,
          status: phone ? 'sending' : 'no_phone',
        })
        .select('id')
        .maybeSingle()

      if (lockErr) {
        if (lockErr.code === '23505') continue // ήδη σταλμένο
        results.push({ invitee: inv.uri, error: lockErr.message })
        continue
      }
      if (!phone || !locked) {
        results.push({ invitee: inv.uri, status: 'no_phone' })
        continue
      }

      const first = (inv.first_name || String(inv.name || '').split(' ')[0] || '').trim()
      const text = smsText(first, athensTime(ev.start_time))

      try {
        await sendSms(phone, text)
        await supabaseAdmin
          .from('sms_reminders')
          .update({ status: 'sent', text, sent_at: new Date().toISOString() })
          .eq('id', locked.id)
        results.push({ invitee: inv.uri, status: 'sent' })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        await supabaseAdmin.from('sms_reminders').update({ status: 'error', error: msg }).eq('id', locked.id)
        results.push({ invitee: inv.uri, status: 'error', error: msg })
      }
    }
  }

  return NextResponse.json({ ok: true, checked: events.length, results })
}
