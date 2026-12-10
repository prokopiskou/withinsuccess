import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/manychat-utils'
import { normalizeFirstName, everydayName } from '@/lib/nameFixer'
import { greekVocative } from '@/lib/greekName'

export const dynamic = 'force-dynamic'

/**
 * SMS υπενθύμιση 2 ώρες πριν από κάθε «Ενημερωτική» του Calendly.
 * Καλείται κάθε 5 λεπτά από Supabase pg_cron (supabase/calendly-sms.sql).
 * Ασφαλές να κληθεί από οποιονδήποτε: κάθε invitee «κλειδώνεται» στον πίνακα
 * sms_reminders πριν σταλεί, άρα κάθε SMS φεύγει μία φορά.
 *
 * Env: CALENDLY_TOKEN, BULKGATE_APP_ID, BULKGATE_APP_TOKEN
 * Προαιρετικά: CALENDLY_EVENT_NAME (default «Ενημερωτική»), SMS_SENDER (default Prokopis)
 */

const CAL = 'https://api.calendly.com'
const EVENT_NAME = (process.env.CALENDLY_EVENT_NAME || 'Ενημερωτική').toLowerCase()
const SENDER = process.env.SMS_SENDER || 'Prokopis'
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
type Ev = { uri: string; name: string; start_time: string; location?: { type?: string; location?: string | null } }
// Phone call event: το κινητό του invitee είναι στο location της συνάντησης.
function findPhone(inv: { text_reminder_number?: string | null; questions_and_answers?: QA[] }, ev?: Ev) {
  const loc = ev?.location?.type === 'outbound_call' ? normalizePhone(ev.location.location) : null
  const qa = (inv.questions_and_answers || []).find((q) =>
    /κινητ|τηλ|phone|mobile/i.test(q.question),
  )
  return loc || normalizePhone(inv.text_reminder_number) || normalizePhone(qa?.answer)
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

const isGreekName = (s: string) => /^[\p{Script=Greek}]{2,20}$/u.test(s)

// Greeklish → ελληνικά (ονομαστική). Μόνο για ελληνικά ονόματα γραμμένα με λατινικά.
async function greeklishFirstName(raw: string): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY) return ''
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 20,
      temperature: 0,
      messages: [{
        role: 'user',
        content: `Όνομα από φόρμα κράτησης: "${raw}"

Βρες το ΜΙΚΡΟ όνομα. Αν είναι ελληνικό όνομα γραμμένο με λατινικά, γράψ' το με ελληνικά, σε ονομαστική, με σωστό τόνο, πρώτο γράμμα κεφαλαίο.
Αν δεν είναι ελληνικό όνομα ή δεν είσαι σίγουρος, γράψε NONE.
Μόνο μία λέξη, χωρίς εξήγηση.

Konstantina Papadaki → Κωνσταντίνα
Lagoudakis Dimitris → Δημήτρης
petros → Πέτρος
Giorgos K. → Γιώργος
Andreas → Ανδρέας
Eleni → Ελένη
John Smith → NONE`,
      }],
    }),
  }).catch(() => null)
  if (!r || !r.ok) return ''
  const out = ((await r.json()).content?.[0]?.text || '').trim()
  if (!isGreekName(out)) return ''
  // Λογικός έλεγχος: παρόμοιο μήκος με κάποια λέξη που έγραψε.
  const ok = raw.split(/\s+/).some((w) => Math.abs(w.replace(/[^a-z]/gi, '').length - out.length) <= 3)
  return ok ? out : ''
}

async function cleanName(raw: string) {
  try {
    // Ονομαστική → καθημερινό (Νικόλαος → Νίκος) → κλητική (Νίκο)
    const n = await normalizeFirstName(raw)
    const g = isGreekName(n) ? n : await greeklishFirstName(raw)
    if (!g) return ''
    const v = greekVocative(everydayName(g))
    return isGreekName(v) ? v : ''
  } catch {
    return ''
  }
}

const mask = (p: string | null) => (p ? `***${p.slice(-3)}` : null)

export async function GET(req: Request) {
  const missing = ['CALENDLY_TOKEN', 'BULKGATE_APP_ID', 'BULKGATE_APP_TOKEN'].filter((k) => !process.env[k])
  if (missing.length) {
    return NextResponse.json({ ok: false, error: 'missing env', missing }, { status: 500 })
  }

  const params = new URL(req.url).searchParams
  const now = Date.now()

  // ?test=1 → στέλνει ένα δείγμα SMS ΜΟΝΟ στο SMS_TEST_NUMBER (όνομα «kwstas», ώρα σε 2 ώρες).
  if (params.get('test')) {
    const to = normalizePhone(process.env.SMS_TEST_NUMBER)
    if (!to) return NextResponse.json({ ok: false, error: 'SMS_TEST_NUMBER λείπει' }, { status: 400 })
    const name = await cleanName(params.get('name') || 'kwstas')
    const text = smsText(name, athensTime(new Date(now + LEAD_MIN * 60_000).toISOString()))
    try {
      const r = await sendSms(to, text)
      return NextResponse.json({ ok: true, to: mask(to), sender: SENDER, text, chars: text.length, bulkgate: r?.data ?? r })
    } catch (e) {
      return NextResponse.json({ ok: false, text, error: e instanceof Error ? e.message : String(e) }, { status: 500 })
    }
  }

  const me = await cal('/users/me')
  const userUri: string = me.resource.uri

  // ?check=1 → δεν στέλνει τίποτα. Δείχνει τις Ενημερωτικές των επόμενων 14 ημερών,
  // αν βρέθηκε κινητό και ποιο SMS θα έφευγε (κινητά κρυμμένα).
  if (params.get('check')) {
    const q = new URLSearchParams({
      user: userUri,
      status: 'active',
      min_start_time: new Date(now).toISOString(),
      max_start_time: new Date(now + 14 * 86_400_000).toISOString(),
      count: '100',
      sort: 'start_time:asc',
    })
    const all = (await cal(`/scheduled_events?${q}`)).collection as Ev[]
    const out = []
    for (const ev of all) {
      const match = ev.name.toLowerCase().includes(EVENT_NAME)
      if (!match) {
        out.push({ event: ev.name, start: ev.start_time, matches: false })
        continue
      }
      const invs = (await cal(`${ev.uri}/invitees?status=active&count=100`)).collection
      for (const inv of invs) {
        const phone = findPhone(inv, ev)
        const text = smsText(await cleanName(String(inv.name || '')), athensTime(ev.start_time))
        out.push({ event: ev.name, start: ev.start_time, matches: true, phone: mask(phone), text })
      }
    }
    // Διάγνωση AI ονομάτων: δοκιμάζει «kwstas» και την κλήση στο Anthropic.
    let ai_status: string = process.env.ANTHROPIC_API_KEY ? 'key_present' : 'ANTHROPIC_API_KEY λείπει'
    if (process.env.ANTHROPIC_API_KEY) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-haiku-4-5-20251001',
          max_tokens: 5,
          messages: [{ role: 'user', content: 'ok' }],
        }),
      }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }) as Response)
      ai_status = r.ok ? 'ok' : `error ${r.status}: ${(await r.text()).slice(0, 200)}`
    }
    const name_test = { kwstas: await cleanName('kwstas'), Konstantina: await cleanName('Konstantina Papadaki'), Dimitris: await cleanName('Lagoudakis Dimitris'), John: await cleanName('John Smith'), Nikolaos: await cleanName('Nikolaos Papadopoulos'), Georgios: await cleanName('ΓΕΩΡΓΙΟΣ') }
    return NextResponse.json({ ok: true, calendly_user: me.resource.name, event_filter: EVENT_NAME, ai_status, name_test, upcoming: out })
  }

  const qs = new URLSearchParams({
    user: userUri,
    status: 'active',
    min_start_time: new Date(now + MIN_MIN * 60_000).toISOString(),
    max_start_time: new Date(now + LEAD_MIN * 60_000).toISOString(),
    count: '100',
  })
  const events = (await cal(`/scheduled_events?${qs}`)).collection as Ev[]

  const results: Record<string, unknown>[] = []

  for (const ev of events.filter((e) => e.name.toLowerCase().includes(EVENT_NAME))) {
    const invitees = (await cal(`${ev.uri}/invitees?status=active&count=100`)).collection

    for (const inv of invitees) {
      const phone = findPhone(inv, ev)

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

      // Ίδιος καθαρισμός με τα emails: greeklish/κεφαλαία/τόνοι → Κώστα (κλητική).
      // Αν δεν βγει καθαρό ελληνικό όνομα, φεύγει χωρίς όνομα.
      const first = await cleanName(String(inv.name || inv.first_name || ''))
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
