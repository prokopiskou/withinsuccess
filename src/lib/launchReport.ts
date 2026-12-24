import Anthropic from '@anthropic-ai/sdk'
import { Resend } from 'resend'
import { getLaunchData, type LaunchProduct } from '@/lib/launchData'
import { fetchMetaInsights } from '@/lib/metaAdsClient'
import { sixtyThreeTiersText } from '@/lib/sixtyThree'
import { athensDay } from '@/lib/visitor'

// ============================================================
// ΑΝΑΦΟΡΑ LAUNCH: φεύγει μόνη της με email κάθε 2 μέρες (vercel.json → /api/launch-report).
// Για νέο launch: άλλαξε ΜΟΝΟ αυτό το κομμάτι. Μετά το `until` σταματάει μόνη της.
// ============================================================
export const LAUNCH = {
  name: '63 Μέρες Ζωής',
  product: '63days' as LaunchProduct,
  campaignId: '120254285830740522',
  until: '2027-01-13',
  maxCostPerSale: 40,
}

type MetaRow = { ad_id?: string; ad_name?: string; adset_name?: string; campaign_id?: string; spend?: string; reach?: string; frequency?: string }
type Launch = Awaited<ReturnType<typeof getLaunchData>>
type Period = {
  from: string
  to: string
  people: number | null
  price: number | null
  buy: number | null
  sales: number
  revenue: number
  salesAds: number
  salesEmail: number
  salesOther: number
  spend: number | null
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
const short = (day: string) => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`
const isAd = (ad: string) => /^\d{12,}$/.test(ad)
const isEmail = (s: string) => ['newsletter', 'mailerlite', 'email'].includes(s)
const eur = (n: number, d = 0) => n.toLocaleString('el-GR', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' €'
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

async function metaRows(since: string, until: string): Promise<MetaRow[]> {
  const r = await fetchMetaInsights<{ data: MetaRow[] }>({
    level: 'ad', since, until,
    fields: ['ad_id', 'ad_name', 'adset_name', 'campaign_id', 'spend', 'reach', 'frequency'],
  })
  return (r.data || []).filter((x) => x.campaign_id === LAUNCH.campaignId)
}

function period(d: Launch, meta: MetaRow[] | null): Period {
  // Επισκέπτες μόνο αν η μέτρηση κάλυπτε ολόκληρη την περίοδο
  const full = !!d.trackingDay && d.from > d.trackingDay
  const ads = d.buyers.filter((b) => !isEmail(b.source) && isAd(b.ad)).length
  const email = d.buyers.filter((b) => isEmail(b.source)).length
  return {
    from: d.from, to: d.to,
    people: full ? d.funnel.people : null,
    price: full ? d.funnel.price : null,
    buy: full ? d.funnel.buy : null,
    sales: d.sales.count,
    revenue: d.sales.revenue,
    salesAds: ads,
    salesEmail: email,
    salesOther: d.sales.count - ads - email,
    spend: meta ? Math.round(meta.reduce((t, r) => t + Number(r.spend || 0), 0) * 100) / 100 : null,
  }
}

/** Κανόνες που ισχύουν πάντα, και αν δεν απαντήσει το AI. */
function ruleAdvice(now: Period, adsets: { name: string; frequency: number }[]): string[] {
  const out: string[] = []
  if (now.spend !== null && now.spend >= LAUNCH.maxCostPerSale) {
    const cost = now.salesAds ? now.spend / now.salesAds : null
    if (cost === null) out.push(`Οι διαφημίσεις ξόδεψαν ${eur(now.spend)} χωρίς αγορά. Χαμήλωσε το budget ή κράτα το ως έχει μόνο αν έρχεται λήξη τιμής.`)
    else if (cost > LAUNCH.maxCostPerSale) out.push(`Κάθε αγορά από διαφήμιση κόστισε ${eur(cost)}, πάνω από το όριο των ${eur(LAUNCH.maxCostPerSale)}. Μην ανεβάσεις budget.`)
    else out.push(`Κάθε αγορά από διαφήμιση κόστισε ${eur(cost)}, μέσα στο όριο. Μπορείς να ανεβάσεις το budget έως 20%.`)
  }
  for (const a of adsets) if (a.frequency > 5) out.push(`Στο «${a.name}» ο καθένας είδε τις διαφημίσεις πάνω από ${Math.floor(a.frequency)} φορές. Σταμάτα το για λίγες μέρες.`)
  if (!out.length) out.push('Δεν χρειάζεται αλλαγή αυτή τη στιγμή.')
  return out
}

type Advice = { summary: string; advice: string[]; error?: undefined } | { error: string }

/** Δοκιμάζει τα μοντέλα με τη σειρά. Αν αποτύχουν όλα, η αναφορά φεύγει με τους απλούς κανόνες. */
async function aiAdvice(facts: unknown): Promise<Advice> {
  if (!process.env.ANTHROPIC_API_KEY) return { error: 'λείπει το ANTHROPIC_API_KEY' }
  const models = [process.env.LAUNCH_REPORT_MODEL, 'claude-sonnet-5-5', 'claude-sonnet-4-5'].filter((m): m is string => !!m)
  let error = ''
  for (const model of models) {
    const r = await askModel(model, facts)
    if (r.error === undefined) return r
    error = `${model}: ${r.error}`
    console.error('[launch-report] AI', error)
  }
  return { error }
}

async function askModel(model: string, facts: unknown): Promise<Advice> {
  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 20_000, maxRetries: 0 })
    const r = await client.messages.create({
      model,
      max_tokens: 3000,
      system: `Γράφεις τη σύντομη αναφορά launch για τον Προκόπη (WithinSuccess). Απλά ελληνικά, χωρίς ορολογία, χωρίς emoji, χωρίς παύλες.
Κανόνες:
- Χρησιμοποίησε ΜΟΝΟ τους αριθμούς που σου δίνονται. Μην υπολογίσεις ή μαντέψεις άλλους. null = δεν το ξέρουμε, πες το.
- Με λίγες αγορές (κάτω από 10) η διαφορά μπορεί να είναι τυχαία. Πες το όταν ισχύει.
- salesAds = αγορές που ήρθαν με κλικ από διαφήμιση. Μόνο αυτές διαιρούνται με τα έξοδα.
- Όριο κόστους ανά αγορά από διαφήμιση: ${LAUNCH.maxCostPerSale} €.
- Το πολύ μία αλλαγή στις διαφημίσεις, γιατί κάθε αλλαγή τις ξαναβάζει σε φάση εκμάθησης.
- Αν δεν χρειάζεται αλλαγή, πες το.
- Κοίτα πώς μοιράζονται τα έξοδα ανά διαφήμιση και πες αν το Meta δίνει τα λεφτά σε διαφημίσεις που δεν πουλάνε.
- Τιμές προγράμματος: ${sixtyThreeTiersText()}. Στις λήξεις τιμής το email πουλάει περισσότερο από τις διαφημίσεις (20/12: 9 από τις 13 αγορές).
Απάντησε ΜΟΝΟ με JSON: {"summary": "1-2 προτάσεις: πάμε καλύτερα, ίδια ή χειρότερα και γιατί", "advice": ["έως 3 προτάσεις: τι να κάνει και γιατί"]}`,
      messages: [{ role: 'user', content: JSON.stringify(facts) }],
    })
    const text = r.content.map((c) => (c.type === 'text' ? c.text : '')).join('')
    const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    if (typeof j.summary !== 'string' || !Array.isArray(j.advice)) return { error: 'απάντηση χωρίς summary/advice' }
    return { summary: j.summary, advice: j.advice.filter((x: unknown) => typeof x === 'string').slice(0, 3) }
  } catch (err) {
    return { error: (err as Error).message.slice(0, 200) }
  }
}

export async function buildLaunchReport(today = athensDay()) {
  const to = addDays(today, -1)
  const from = addDays(today, -2)
  const pTo = addDays(today, -3)
  const pFrom = addDays(today, -4)

  const [d, p] = await Promise.all([getLaunchData(LAUNCH.product, from, to), getLaunchData(LAUNCH.product, pFrom, pTo)])
  let meta: MetaRow[] | null = null
  let metaPrev: MetaRow[] | null = null
  let metaError = ''
  try {
    ;[meta, metaPrev] = await Promise.all([metaRows(from, to), metaRows(pFrom, pTo)])
  } catch (err) {
    metaError = (err as Error).message.includes('190') ? 'το κλειδί πρόσβασης του Meta έχει λήξει' : 'το Meta δεν απάντησε'
    console.error('[launch-report] Meta:', (err as Error).message.slice(0, 300))
  }

  const now = period(d, meta)
  const prev = period(p, metaPrev)

  const salesByAd: Record<string, number> = {}
  for (const b of d.buyers) if (!isEmail(b.source) && isAd(b.ad)) salesByAd[b.ad] = (salesByAd[b.ad] || 0) + 1
  const ads = (meta || [])
    .map((r) => ({ name: r.ad_name || r.ad_id || '', adset: r.adset_name || '', spend: Number(r.spend || 0), sales: salesByAd[r.ad_id || ''] || 0, frequency: Number(r.frequency || 0) }))
    .filter((r) => r.spend >= 0.5)
    .sort((a, b) => b.spend - a.spend)
  // Συχνότητα συνόλου: προσέγγιση από κάτω (άθροισμα εμφανίσεων δεν υπάρχει εδώ), άρα μόνο η μέγιστη ανά διαφήμιση
  const adsets = Object.values(ads.reduce<Record<string, { name: string; frequency: number }>>((t, a) => {
    const x = (t[a.adset] ||= { name: a.adset, frequency: 0 })
    x.frequency = Math.max(x.frequency, a.frequency)
    return t
  }, {}))

  const left = now.people === null ? [] : d.left.slice(0, 5).map((x) => ({ section: x.name, people: x.people }))
  // Στο AI δεν στέλνονται ονόματα ή email αγοραστών
  const aiResult = await aiAdvice({ today, last2days: now, previous2days: prev, ads, left, metaError: metaError || null })
  const ai = aiResult.error === undefined ? aiResult : null
  const advice = ai?.advice.length ? ai.advice : ruleAdvice(now, adsets)

  const cost = (x: Period) => (x.spend === null ? '—' : x.salesAds ? eur(x.spend / x.salesAds) : x.spend ? 'καμία αγορά' : '—')
  const num = (n: number | null) => (n === null ? '—' : String(n))
  // Κάθε βήμα με το ποσοστό του προηγούμενου βήματος
  const step = (n: number | null, prevStep: number | null) =>
    n === null ? '—' : prevStep ? `${n} (${(Math.round((n / prevStep) * 1000) / 10).toLocaleString('el-GR')}%)` : String(n)
  const rows: [string, string, string][] = [
    ['Μπήκαν στη σελίδα', num(now.people), num(prev.people)],
    ['Είδαν την τιμή', step(now.price, now.people), step(prev.price, prev.people)],
    ['Πάτησαν αγορά', step(now.buy, now.price), step(prev.buy, prev.price)],
    ['Αγόρασαν', step(now.sales, now.buy), step(prev.sales, prev.buy)],
    ['Έσοδα', eur(now.revenue), eur(prev.revenue)],
    ['Έξοδα διαφημίσεων', now.spend === null ? '—' : eur(now.spend), prev.spend === null ? '—' : eur(prev.spend)],
    ['Αγορές από διαφημίσεις', String(now.salesAds), String(prev.salesAds)],
    ['Κόστος ανά αγορά από διαφήμιση', cost(now), cost(prev)],
    ['Αγορές από email', String(now.salesEmail), String(prev.salesEmail)],
    ['Αγορές από posts, bio, DM, άγνωστο', String(now.salesOther), String(prev.salesOther)],
  ]

  const td = 'padding:8px 6px;border-top:1px solid #EEE;font-size:14px;'
  const h2 = (t: string) => `<h2 style="font-size:16px;margin:28px 0 8px;">${t}</h2>`
  const summary = ai?.summary || `${now.sales} ${now.sales === 1 ? 'αγορά' : 'αγορές'} στις ${short(from)} και ${short(to)}, έναντι ${prev.sales} τις δύο προηγούμενες μέρες.`
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0D0D0D;line-height:1.6;">
<p style="color:#8A6D2F;font-size:12px;letter-spacing:1px;margin:0;">${esc(LAUNCH.name)}</p>
<h1 style="font-size:22px;margin:4px 0 12px;">Αναφορά ${short(from)} και ${short(to)}</h1>
<p style="font-size:16px;">${esc(summary)}</p>
${metaError ? `<p style="background:#FFF7E6;padding:10px 12px;font-size:14px;">Λείπουν τα έξοδα των διαφημίσεων: ${esc(metaError)}.</p>` : ''}
${h2('Τι να κάνεις')}<ol style="padding-left:20px;font-size:15px;">${advice.map((a) => `<li style="margin-bottom:8px;">${esc(a)}</li>`).join('')}</ol>
${h2('Τα νούμερα')}<table style="width:100%;border-collapse:collapse;"><tr><td style="${td}"></td><td style="${td}"><b>${short(from)}-${short(to)}</b></td><td style="${td}color:#777;">${short(pFrom)}-${short(pTo)}</td></tr>${rows.map(([a, b, c]) => `<tr><td style="${td}">${a}</td><td style="${td}"><b>${b}</b></td><td style="${td}color:#777;">${c}</td></tr>`).join('')}</table>
<p style="font-size:12px;color:#777;">Το ποσοστό δίπλα στον αριθμό είναι πόσοι πέρασαν από το προηγούμενο βήμα.</p>
${ads.length ? h2('Ανά διαφήμιση') + `<table style="width:100%;border-collapse:collapse;"><tr style="color:#777;"><td style="${td}">Διαφήμιση</td><td style="${td}">Έξοδα</td><td style="${td}">Αγορές</td></tr>${ads.map((a) => `<tr><td style="${td}">${esc(a.name)}</td><td style="${td}">${eur(a.spend)}</td><td style="${td}">${a.sales}</td></tr>`).join('')}</table>` : ''}
${left.length ? h2('Πού σταματάνε στη σελίδα') + `<ul style="padding-left:20px;font-size:14px;">${left.map((l) => `<li>${esc(l.section)}: ${l.people}</li>`).join('')}</ul>` : ''}
<p style="font-size:12px;color:#777;margin-top:28px;">Οι αγορές έρχονται από το Stripe. Μια αγορά μετράει στο τελευταίο link που πάτησε ο πελάτης πριν αγοράσει. <a href="https://withinsuccess.gr/dashboard/visits" style="color:#8A6D2F;">Δες τα αναλυτικά</a></p>
</div>`

  return { subject: `${LAUNCH.name}: ${now.sales} ${now.sales === 1 ? 'αγορά' : 'αγορές'} (${short(from)}-${short(to)})`, html, now, prev, ads, metaError, usedAi: !!ai, aiError: aiResult.error || '' }
}

export async function sendLaunchReport() {
  const r = await buildLaunchReport()
  if (!process.env.RESEND_API_KEY) throw new Error('Λείπει το RESEND_API_KEY')
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: 'WithinSuccess Αναφορές <hello@withinsuccess.gr>',
    to: process.env.LAUNCH_REPORT_TO || 'hello@withinsuccess.gr',
    subject: r.subject,
    html: r.html,
  })
  if (error) throw new Error(error.message)
  return r
}
