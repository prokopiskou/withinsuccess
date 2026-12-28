import { NextRequest, NextResponse } from 'next/server'
import { buyerFirstNameVocative } from '@/lib/nameFixer'
import type Stripe from 'stripe'
import crypto from 'crypto'
import { supabaseAdmin, setManyChatField, addManyChatTag } from '@/lib/manychat-utils'
import { getStripeClient } from '@/lib/stripeClient'
import { sendTikTokEvent } from '@/lib/tiktokEvents'
import { SEMINAR } from '@/lib/seminar'
import { sendReceiptEmail } from '@/lib/receiptEmail'
import { issueStripeReceipt, mydataShadow, receiptsProvider } from '@/lib/receipts'

// Oxygen + PDF + email μπορεί να πάρουν μερικά δευτερόλεπτα
export const maxDuration = 60

const stripe = getStripeClient()

const META_PIXEL_ID = '1653590555890252'

// ============================================================
// PRODUCT CONFIGURATION — Routing based on amount/metadata
// ============================================================
type ProductConfig = {
  name: string
  mailerLiteGroup: string
  syncManyChat: boolean
  manyChatField?: number
}

// Stripe Product IDs (stable — don't change with price)
const PRODUCT_ID_63DAYS = 'prod_UKYraSNGQgor0D'
const PRODUCT_ID_30DAYS = 'prod_Rxeqpm5IWwBxef'

const CONFIG_63DAYS: ProductConfig = {
  name: '63 Μέρες Ζωής',
  mailerLiteGroup: '170438323755550313',
  syncManyChat: true,
  manyChatField: 14490102,
}

const CONFIG_30DAYS: ProductConfig = {
  name: '30 Μέρες',
  mailerLiteGroup: '148420836003415194',
  syncManyChat: false,
}

// Ανοιχτή Συζήτηση 15/11 — τα group IDs μπαίνουν ως env vars στο Vercel
const CONFIG_SEMINAR_LIVE: ProductConfig = {
  name: 'Ανοιχτή Συζήτηση · Δια ζώσης',
  mailerLiteGroup: process.env.MAILERLITE_GROUP_SEMINAR_LIVE || '201385793674020414',
  syncManyChat: false,
}

const CONFIG_SEMINAR_ONLINE: ProductConfig = {
  name: 'Ανοιχτή Συζήτηση · Online',
  mailerLiteGroup: process.env.MAILERLITE_GROUP_SEMINAR_ONLINE || '201385806670071499',
  syncManyChat: false,
}

function isThirtyDaysProduct(p: ProductConfig): boolean {
  return p === CONFIG_30DAYS
}

function isSeminarConfig(p: ProductConfig): boolean {
  return p === CONFIG_SEMINAR_LIVE || p === CONFIG_SEMINAR_ONLINE
}

async function getProductConfig(
  session: Stripe.Checkout.Session,
  amount: number,
  metadata?: Record<string, string>
): Promise<ProductConfig> {
  // PRIORITY 1: Stripe Product ID via line items (most reliable, price-independent)
  try {
    const sessionFull = await stripe.checkout.sessions.retrieve(session.id, {
      expand: ['line_items.data.price'],
    })
    const lineItems = sessionFull.line_items?.data || []
    
    for (const item of lineItems) {
      const productId = typeof item.price?.product === 'string'
        ? item.price.product
        : (item.price?.product as Stripe.Product | undefined)?.id || ''
      
      if (productId === PRODUCT_ID_63DAYS) {
        console.log(`[PRODUCT] ✅ Matched 63 Μέρες Ζωής via Product ID ${productId}`)
        return CONFIG_63DAYS
      }
      if (productId === PRODUCT_ID_30DAYS) {
        console.log(`[PRODUCT] ✅ Matched 30 Μέρες via Product ID ${productId}`)
        return CONFIG_30DAYS
      }
    }
    console.warn(`[PRODUCT] No matching Product ID in line items. Found:`, 
      lineItems.map(i => typeof i.price?.product === 'string' ? i.price.product : (i.price?.product as Stripe.Product | undefined)?.id))
  } catch (err) {
    console.warn('Failed to fetch line items for product detection:', err)
  }
  
  // PRIORITY 2: metadata.product (set by our /api/stripe/create-session)
  const product = (metadata?.product || '').toLowerCase().trim()
  if (product === '63days') {
    console.log(`[PRODUCT] Matched 63 Μέρες via metadata.product`)
    return CONFIG_63DAYS
  }
  if (product === '30days') {
    console.log(`[PRODUCT] Matched 30 Μέρες via metadata.product`)
    return CONFIG_30DAYS
  }
  if (product === 'seminar_live') {
    console.log(`[PRODUCT] Matched Σεμινάριο Live via metadata.product`)
    return CONFIG_SEMINAR_LIVE
  }
  if (product === 'seminar_online') {
    console.log(`[PRODUCT] Matched Σεμινάριο Online via metadata.product`)
    return CONFIG_SEMINAR_ONLINE
  }

  // ΚΑΜΙΑ ασαφής αντιστοίχιση (π.χ. product_name που περιέχει «30»/«63»).
  // Μόνο ρητό Product ID (P1) ή metadata.product (P2) βάζει κάποιον σε ομάδα,
  // ώστε να ΜΗΝ μπαίνει γενικός κόσμος στη λίστα από random session.completed.

  // No amount-based routing. Coaching / payment-link purchases must NOT be
  // grouped as a program. If the product is not clearly 63/30 days, we return
  // an empty group so the buyer is NOT added to any MailerLite list.
  console.warn(`[PRODUCT] ⚠️ UNKNOWN product (amount: ${amount}, metadata:`, metadata, ') — NOT adding to any MailerLite group')
  return {
    name: metadata?.product_name || 'WithinSuccess',
    mailerLiteGroup: '',
    syncManyChat: false,
  }
}

// ============================================================
// NAME FIXER — κλητική με κανόνες (src/lib/greekName.ts).
// Το AI κάνει μόνο καθαρισμό (τόνοι/κεφαλαία/greeklish), όχι γραμματική.
// "ΑΛΕΞΑΝΔΡΟΣ ΝΙΚΟΛΑΟΥ" → "Αλέξανδρε", "ΘΩΜΑΗ" → "Θωμαή"
// ============================================================
async function fixName(rawName: string, email: string): Promise<string> {
  try {
    // Κάρτα + email: το email υπερισχύει· αν δεν είναι σίγουρο → '' (κενό όνομα)
    return await buyerFirstNameVocative(rawName, email)
  } catch (err) {
    console.error('fixName failed:', err)
    return ''
  }
}

// ============================================================
// META CONVERSIONS API
// ============================================================
// SHA-256 hash μιας κανονικοποιημένης τιμής (πεζά, χωρίς κενά άκρων).
function hashPII(value: string): string {
  return crypto.createHash('sha256').update(value.toLowerCase().trim()).digest('hex')
}

async function sendMetaPurchaseEvent(params: {
  email: string | null | undefined
  phone?: string | null
  firstName?: string | null
  lastName?: string | null
  city?: string | null
  state?: string | null
  zip?: string | null
  country?: string | null
  amount: number
  productName: string
  eventSourceUrl?: string
  eventId?: string
  fbp?: string | null
  fbc?: string | null
  clientIpAddress?: string | null
  clientUserAgent?: string | null
}) {
  if (!process.env.META_CAPI_ACCESS_TOKEN) {
    console.log('Meta CAPI token missing, skipping server-side event')
    return
  }

  // em/ph/fn/ln/ct/st/zp/country/external_id → hashed arrays
  // fbp/fbc/client_ip_address/client_user_agent → plain (χωρίς hash)
  const userData: Record<string, string[] | string> = {}

  if (params.email) {
    userData.em = [hashPII(params.email)]
    userData.external_id = [hashPII(params.email)]
  }
  if (params.phone) {
    const cleanPhone = params.phone.replace(/[^\d]/g, '')
    if (cleanPhone) userData.ph = [crypto.createHash('sha256').update(cleanPhone).digest('hex')]
  }
  if (params.firstName) userData.fn = [hashPII(params.firstName)]
  if (params.lastName) userData.ln = [hashPII(params.lastName)]
  if (params.city) userData.ct = [hashPII(params.city.replace(/\s+/g, ''))]
  if (params.state) userData.st = [hashPII(params.state.replace(/\s+/g, ''))]
  if (params.zip) userData.zp = [hashPII(params.zip.replace(/\s+/g, ''))]
  if (params.country) userData.country = [hashPII(params.country)]

  if (params.fbp) userData.fbp = params.fbp
  if (params.fbc) userData.fbc = params.fbc
  if (params.clientIpAddress) userData.client_ip_address = params.clientIpAddress
  if (params.clientUserAgent) userData.client_user_agent = params.clientUserAgent

  try {
    const res = await fetch(
      `https://graph.facebook.com/v18.0/${META_PIXEL_ID}/events`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: process.env.META_CAPI_ACCESS_TOKEN,
          data: [{
            event_name: 'Purchase',
            event_time: Math.floor(Date.now() / 1000),
            event_id: params.eventId,
            action_source: 'website',
            event_source_url: params.eventSourceUrl || 'https://withinsuccess.gr',
            user_data: userData,
            custom_data: {
              currency: 'EUR',
              value: params.amount,
              content_name: params.productName,
              content_type: 'product'
            }
          }]
        })
      }
    )
    
    if (!res.ok) {
      const errorText = await res.text()
      console.error(`Meta CAPI error (${res.status}):`, errorText)
    } else {
      console.log(`Meta Purchase event sent: €${params.amount} (${params.productName})`)
    }
  } catch (err) {
    console.error('Meta CAPI fetch failed:', err)
  }
}

// ============================================================
// OXYGEN INVOICING
// ============================================================
// Κατεβάζει το PDF της ΑΠΥ (μέχρι 3 προσπάθειες, γιατί μπορεί να αργεί λίγο μετά την έκδοση)
async function fetchOxygenPdf(baseUrl: string, key: string, invoiceId: string): Promise<Buffer | null> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(`${baseUrl}/invoices/${invoiceId}/pdf?template=a4`, {
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/pdf' },
      })
      const type = r.headers.get('content-type') || ''
      if (r.ok && type.includes('pdf')) return Buffer.from(await r.arrayBuffer())
      console.warn(`[Oxygen] PDF attempt ${attempt} (${r.status}, ${type})`)
    } catch (err) {
      console.warn(`[Oxygen] PDF attempt ${attempt} error:`, err)
    }
    await new Promise(res => setTimeout(res, 2000))
  }
  return null
}

async function createOxygenInvoice(customerName: string, customerEmail: string, amount: number, productName: string, quantity = 1, paidWithPaypal = false, sendEmail = true): Promise<boolean> {
  const OXYGEN_API_KEY = process.env.OXYGEN_API_KEY
  if (!OXYGEN_API_KEY) {
    console.warn('[Oxygen] OXYGEN_API_KEY λείπει — δεν εκδόθηκε παραστατικό')
    return false
  }
  // Δεν αφήνουμε ποτέ το Oxygen να ρίξει το webhook (MailerLite/Meta έχουν ήδη γίνει)
  try {
    const baseUrl = 'https://api.oxygen.gr/v1'
    const headers = {
      'Authorization': `Bearer ${OXYGEN_API_KEY}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    }

    const contactRes = await fetch(`${baseUrl}/contacts`, {
      method: 'POST',
      headers,
      // Ιδιώτης πελάτης: type 1, με όνομα και επώνυμο (υποχρεωτικά για type 1)
      body: JSON.stringify((() => {
        const parts = customerName.trim().split(/\s+/).filter(Boolean)
        return {
          type: 1,
          is_client: true,
          is_supplier: false,
          country: 'GR',
          name: parts[0] || 'Πελάτης',
          surname: parts.slice(1).join(' ') || '-',
          ...(customerEmail ? { email: customerEmail } : {}),
        }
      })()),
    })
    const contact = await contactRes.json().catch(() => null)
    const contactId = contact?.data?.id || contact?.id
    if (!contactRes.ok || !contactId) {
      console.error(`[Oxygen] Contact failed (${contactRes.status}):`, JSON.stringify(contact).slice(0, 800))
      return false
    }

    // ΑΠΥ (Απόδειξη Παροχής Υπηρεσιών) σε ιδιώτη, εξοφλημένη, με διαβίβαση στο myDATA.
    // Τα IDs του λογαριασμού μπαίνουν ως env vars στο Vercel (δες /api/dashboard/oxygen-setup).
    // IDs του λογαριασμού Oxygen (από /api/dashboard/oxygen-setup). Δεν είναι μυστικά.
    const paymentMethodId = paidWithPaypal
      ? '0eeec0c3-c9a9-4623-9d34-bc844ad55781' // PayPal
      : '9b38257d-a4fa-4e12-9923-aa440bdbe93e' // Κάρτα μέσω POS / e-POS
    const taxId = process.env.OXYGEN_TAX_ID || '331db5c0-d118-11f0-8710-fa163eb3df25' // 0% · άνευ ΦΠΑ (εξαίρεση 7)
    const sequenceId = process.env.OXYGEN_SEQUENCE_ID_APY || '33212260-d118-11f0-8710-fa163eb3df25' // ΑΠΥ σειρά TAM

    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Athens' }) // YYYY-MM-DD
    const total = Math.round(amount) / 100
    const unit = Math.round((total / quantity) * 100) / 100
    const invoiceRes = await fetch(`${baseUrl}/invoices`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        contact_id: contactId,
        document_type: 'rs',
        mydata_document_type: '11.2',
        issue_date: today,
        language: 'gr',
        payment_method_id: paymentMethodId,
        ...(sequenceId ? { numbering_sequence_id: sequenceId } : {}),
        is_paid: true,
        items: [
          {
            description: productName,
            quantity,
            unit_net_value: unit,
            net_amount_pre_discount: total,
            net_amount: total,
            vat_amount: 0,
            tax_id: taxId,
            mydata_classification_category: 'category1_3',
            mydata_classification_type: 'E3_561_003',
          }
        ],
      }),
    })
    const invoice = await invoiceRes.json().catch(() => null)
    if (!invoiceRes.ok) {
      console.error(`[Oxygen] ΑΠΥ failed (${invoiceRes.status}):`, JSON.stringify(invoice).slice(0, 1200))
      return false
    }
    const inv = invoice?.data || invoice
    console.log(`[Oxygen] ΑΠΥ ${inv?.number ?? ''} created (${inv?.id}) · myDATA mark: ${inv?.mydata?.mark ?? 'pending'}`)

    if (!sendEmail) {
      console.log(`[Oxygen] ΑΠΥ ${inv?.number ?? ''}: συνδρομή, δεν στέλνεται email απόδειξης`)
    } else if (customerEmail && inv?.id) {
      await sendReceiptEmail({
        to: customerEmail,
        number: inv?.number ? `${inv?.numbering_sequence ?? ''} ${inv.number}`.trim() : '',
        pdf: await fetchOxygenPdf(baseUrl, OXYGEN_API_KEY, inv.id),
        viewUrl: inv?.iview_url || '',
      })
    }
    return true
  } catch (err) {
    console.error('[Oxygen] Unexpected error:', err)
    return false
  }
}

// ============================================================
// ΣΥΝΔΡΟΜΕΣ (συνεδρίες σε δόσεις): ΧΩΡΙΣ αυτόματη απόδειξη.
// Οι αποδείξεις για τις συνεδρίες κόβονται χειροκίνητα.
// Για να ξαναγίνουν αυτόματες: true.
// ============================================================
const AUTO_RECEIPTS_FOR_SUBSCRIPTIONS = false

// ============================================================
// ΠΑΥΣΗ ΑΥΤΟΜΑΤΩΝ ΑΠΟΔΕΙΞΕΩΝ ΜΟΝΟ ΓΙΑ ΤΟ 63 (εντολή Προκόπη, 28/12/2026)
// true  → οι αγορές του 63 ΔΕΝ κόβουν απόδειξη αυτόματα. Γράφονται στο Stripe
//         (metadata receipt_status=deferred) και φαίνονται στο /api/dashboard/receipts-pending.
// false → κόβονται αυτόματα όπως πριν. Τα υπόλοιπα προϊόντα δεν επηρεάζονται.
// ============================================================
const RECEIPTS_PAUSED_63DAYS = true

type DeferTarget = { kind: 'payment_intent' | 'invoice'; id: string }

/** Καταγράφει μια αγορά χωρίς απόδειξη πάνω στο ίδιο το αντικείμενο του Stripe. Ποτέ δεν ρίχνει το webhook. */
async function deferReceipt(target: DeferTarget | null, p: {
  customerName: string
  customerEmail: string
  amountCents: number
  product: string
  quantity: number
  paypal: boolean
  externalRef: string
}): Promise<boolean> {
  const metadata: Record<string, string> = {
    receipt_status: 'deferred',
    receipt_deferred_at: new Date().toISOString(),
    receipt_name: (p.customerName || '').slice(0, 450),
    receipt_email: (p.customerEmail || '').slice(0, 450),
    receipt_product: (p.product || '').slice(0, 450),
    receipt_qty: String(p.quantity || 1),
    receipt_amount_cents: String(p.amountCents || 0),
    receipt_paypal: p.paypal ? '1' : '0',
    receipt_ref: p.externalRef.slice(0, 450),
  }
  if (!target) {
    console.error(`[Receipts] ΠΑΥΣΗ: αγορά χωρίς PaymentIntent/Invoice, ΔΕΝ καταγράφηκε στο Stripe: ${JSON.stringify(metadata)}`)
    return false
  }
  try {
    if (target.kind === 'payment_intent') await stripe.paymentIntents.update(target.id, { metadata })
    else await stripe.invoices.update(target.id, { metadata })
    console.log(`[Receipts] ΠΑΥΣΗ: καταγράφηκε για μεταγενέστερη έκδοση · ${target.kind} ${target.id} · €${(p.amountCents || 0) / 100} · ${p.product}`)
    return true
  } catch (err) {
    console.error(`[Receipts] ΠΑΥΣΗ: αποτυχία καταγραφής ${target.kind} ${target.id}: ${JSON.stringify(metadata)}`, err)
    return false
  }
}

// ============================================================
// ΑΠΟΔΕΙΞΗ ΑΓΟΡΑΣ — Oxygen ή απευθείας myDATA (διακόπτης RECEIPTS_PROVIDER, βλ. src/lib/receipts.ts)
// ============================================================
async function issuePurchaseReceipt(p: {
  customerName: string
  customerEmail: string
  amountCents: number
  product: string
  quantity: number
  paypal: boolean
  externalRef: string
  /** false = κόβεται η απόδειξη αλλά ΔΕΝ στέλνεται email στον πελάτη */
  sendEmail?: boolean
}): Promise<boolean> {
  if (receiptsProvider() === 'mydata') {
    console.log(`[Receipts] myDATA · ${p.externalRef}`)
    return issueStripeReceipt(p)
  }
  const ok = await createOxygenInvoice(p.customerName, p.customerEmail, p.amountCents, p.product, p.quantity, p.paypal, p.sendEmail !== false)
  // Παράλληλη δοκιμή στο dev myDATA (μόνο με MYDATA_SHADOW=1) — δεν επηρεάζει ποτέ την αγορά
  if (mydataShadow()) await issueStripeReceipt({ ...p, shadow: true }).catch(err => console.warn('[myDATA shadow]', err))
  return ok
}

// ============================================================
// MAILERLITE
// ============================================================
async function addToMailerLite(email: string, firstName: string, lastName: string, groupId: string) {
  if (!groupId) {
    console.log(`[MailerLite] No group for this product — skipping ${email}`)
    return
  }
  try {
    const mlRes = await fetch('https://connect.mailerlite.com/api/subscribers', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.MAILERLITE_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email,
        // Κενό όνομα (δεν ήταν σίγουρο) → δεν στέλνουμε το πεδίο, ώστε τα emails να δείχνουν το default
        fields: firstName ? { name: firstName, last_name: lastName } : { last_name: lastName },
        groups: [groupId],
        status: 'active',
        // Αγοραστής που είχε κάνει παλιότερα unsubscribe: χωρίς αυτό μένει unsubscribed
        // και δεν παίρνει ποτέ τα emails του προγράμματος που πλήρωσε.
        resubscribe: true,
      })
    })
    
    if (!mlRes.ok) {
      console.error(`MailerLite error (${mlRes.status}):`, await mlRes.text())
    } else {
      console.log(`MailerLite: ${email} (${firstName}) added to group ${groupId}`)
    }
  } catch (err) {
    console.error('MailerLite fetch failed:', err)
  }
}

// ============================================================
// WASHIO — κοινός λογαριασμός Stripe
// Οι συνδρομές πλυσιμάτων του Washio (Checkout mode=subscription) στέλνουν κι εδώ
// checkout.session.completed / invoice.paid. Δεν είναι αγορές WithinSuccess → αγνοούνται
// (όχι Meta/TikTok Purchase, όχι MailerLite, όχι απόδειξη). Πάντα 200 → καμία επανάληψη.
// ============================================================
function isWashioMeta(m?: Record<string, string> | Stripe.Metadata | null) {
  return !!m && (m.app === 'washio' || m.kind === 'pack_sub')
}

// ============================================================
// MAIN WEBHOOK HANDLER
// ============================================================
export async function POST(req: NextRequest) {
  const body = await req.text()
  const sig = req.headers.get('stripe-signature')!

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (err) {
    console.error('Stripe signature failed:', err)
    return NextResponse.json({ error: 'invalid signature' }, { status: 400 })
  }

  if ((event.type === 'checkout.session.completed' || event.type === 'checkout.session.expired')
    && isWashioMeta((event.data.object as Stripe.Checkout.Session).metadata)) {
    console.log(`[Washio] ${event.type} αγνοήθηκε: ${(event.data.object as Stripe.Checkout.Session).id}`)
    return NextResponse.json({ received: true, processed: 'washio_ignored' })
  }

  // ===================================================================
  // CHECKOUT COMPLETED — Successful payment
  // ===================================================================
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session
    const subscriberId = session.metadata?.subscriber_id
    const email = session.customer_email || session.customer_details?.email || null
    const phone = session.customer_details?.phone || null
    const amount = (session.amount_total || 0) / 100
    const rawFullName = session.customer_details?.name || ''
    const nameBits = rawFullName.trim().split(/\s+/).filter(Boolean)
    const capiFirstName = nameBits[0] || ''
    const capiLastName = nameBits.slice(1).join(' ')
    const addr = session.customer_details?.address
    const meta = (session.metadata || {}) as Record<string, string>

    // Determine which product was purchased
    const product = await getProductConfig(session, amount, session.metadata as Record<string, string>)
    console.log(`Purchase: €${amount} → ${product.name} (group ${product.mailerLiteGroup})`)

    // Οι αγορές του Within Path (metadata.program) στέλνονται στο Meta/TikTok από το δικό του webhook.
    // Αν τις στέλναμε κι εδώ, κάθε αγορά θα μετρούσε διπλά στο pixel.
    const ownedByWithinPath = Boolean(meta.program)

    // 1. Send Purchase event to Meta CAPI (πλήρες user_data για υψηλό Event Match Quality)
    if (!ownedByWithinPath) await sendMetaPurchaseEvent({
      email,
      phone,
      firstName: capiFirstName,
      lastName: capiLastName,
      city: addr?.city,
      state: addr?.state,
      zip: addr?.postal_code,
      country: addr?.country,
      amount,
      productName: product.name,
      eventId: session.id,
      fbp: meta.fbp || null,
      fbc: meta.fbc || null,
      clientIpAddress: meta.client_ip_address || null,
      clientUserAgent: meta.client_user_agent || null,
      eventSourceUrl: isSeminarConfig(product)
        ? 'https://withinsuccess.gr/anoixti-syzitisi'
        : product.name === '30 Μέρες'
          ? 'https://withinsuccess.gr/30days'
          : 'https://withinsuccess.gr/63days'
    })

    // 1b. TikTok Events API — Purchase (event_id = session.id, ίδιο με το browser)
    const isThirtyDays = product.name === '30 Μέρες'
    if (!ownedByWithinPath) await sendTikTokEvent({
      event: 'Purchase',
      eventId: session.id,
      value: amount,
      contentId: isThirtyDays
        ? '30days-program'
        : product.name === '63 Μέρες Ζωής'
          ? '63days-program'
          : isSeminarConfig(product) ? (meta.product || 'seminar') : 'other',
      contentName: product.name,
      pageUrl: isSeminarConfig(product)
        ? 'https://withinsuccess.gr/anoixti-syzitisi'
        : isThirtyDays ? 'https://withinsuccess.gr/30days' : 'https://withinsuccess.gr/63days',
      email,
      phone,
      ttclid: meta.ttclid || null,
      ttp: meta.ttp || null,
      ip: meta.client_ip_address || null,
      userAgent: meta.client_user_agent || null,
    })

    // 2. Update Supabase + ManyChat (only for products that use ManyChat)
    if (subscriberId && product.syncManyChat) {
      await supabaseAdmin
        .from('manychat_conversations')
        .update({
          payment_completed_at: new Date().toISOString(),
          status: 'paid'
        })
        .eq('subscriber_id', subscriberId)
      
      if (product.manyChatField) {
        await setManyChatField(subscriberId, product.manyChatField, 'yes')
      }
    }

    // 2b. Αγορά που ήρθε από DM του ManyChat (?mc=ID) → tag, ώστε να σταματήσουν τα μηνύματα πώλησης
    const mcSubscriber = meta.mc_subscriber_id
    if (mcSubscriber && /^\d{3,20}$/.test(mcSubscriber)) {
      const tag = isThirtyDaysProduct(product) ? (process.env.MANYCHAT_TAG_30DAYS || 'bought_30days') : null
      if (tag) {
        const ok = await addManyChatTag(mcSubscriber, tag)
        console.log(`[ManyChat] tag ${tag} → ${mcSubscriber}: ${ok ? 'OK' : 'ΑΠΕΤΥΧΕ'}`)
      }
    }

    // 3. Fix name to vocative case + add to MailerLite (correct group)
    if (email) {
      const fixedFirstName = await fixName(rawFullName, email)
      const nameParts = rawFullName.trim().split(/\s+/)
      const lastName = nameParts.slice(1).join(' ') || ''
      
      await addToMailerLite(email, fixedFirstName, lastName, product.mailerLiteGroup)
    }

    // 4. Create Oxygen invoice (use raw full name for legal/tax purposes)
    const customerEmail = session.customer_email || session.customer_details?.email || ''
    let paidWithPaypal = false
    const piId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
    try {
      if (piId) {
        const pi = await stripe.paymentIntents.retrieve(piId, { expand: ['latest_charge'] })
        const charge = pi.latest_charge as Stripe.Charge | null
        paidWithPaypal = charge?.payment_method_details?.type === 'paypal'
      }
    } catch (err) {
      console.warn('[Oxygen] Δεν βρέθηκε τρόπος πληρωμής, χρησιμοποιείται κάρτα:', err)
    }
    if (session.mode === 'subscription' && !AUTO_RECEIPTS_FOR_SUBSCRIPTIONS) {
      console.log(`[Receipts] Συνδρομή (συνεδρίες) — χωρίς αυτόματη απόδειξη: ${session.id}`)
    } else if (RECEIPTS_PAUSED_63DAYS && product === CONFIG_63DAYS) {
      await deferReceipt(piId ? { kind: 'payment_intent', id: piId } : null, {
        customerName: rawFullName.trim(),
        customerEmail,
        amountCents: session.amount_total || 0,
        product: session.metadata?.product_name || product.name,
        quantity: 1,
        paypal: paidWithPaypal,
        externalRef: `stripe_cs_${session.id}`,
      })
    } else await issuePurchaseReceipt({
      customerName: rawFullName.trim(),
      customerEmail,
      amountCents: session.amount_total || 0,
      product: session.metadata?.product_name || product.name,
      // Εισιτήρια Συζήτησης: η ποσότητα βγαίνει από το ποσό (15€ το εισιτήριο)
      quantity: isSeminarConfig(product)
        ? Math.max(1, Math.round((session.amount_total || 0) / (SEMINAR.priceEur * 100)))
        : 1,
      paypal: paidWithPaypal,
      externalRef: `stripe_cs_${session.id}`,
      // Συνδρομές (π.χ. συνεδρίες): η απόδειξη κόβεται κανονικά, αλλά δεν στέλνεται email στον πελάτη
      sendEmail: session.mode !== 'subscription',
    })

    return NextResponse.json({ 
      received: true, 
      processed: 'purchase',
      product: product.name 
    })
  }

  // ===================================================================
  // INVOICE PAID — δόσεις Within Path & ανανεώσεις συνδρομών
  // Η 1η πληρωμή βγάζει απόδειξη από το checkout.session.completed παραπάνω.
  // Εδώ βγαίνει απόδειξη για κάθε ΕΠΟΜΕΝΗ χρέωση που γίνεται με Stripe invoice.
  // Το Washio δεν δημιουργεί Stripe invoices (χρεώνει με σκέτα PaymentIntents),
  // άρα οι πληρωμές του δεν περνάνε ποτέ από εδώ.
  // ===================================================================
  if (event.type === 'invoice.paid') {
    const eventInvoice = event.data.object as Stripe.Invoice
    const invId = eventInvoice.id
    if (!invId) {
      return NextResponse.json({ received: true, processed: 'invoice_skipped_no_id' })
    }
    // Το webhook endpoint στέλνει τα events με παλιά έκδοση API (2020-03-02), όπου το
    // τιμολόγιο έχει άλλη μορφή. Το ξαναδιαβάζουμε από το API για να έχει τη σημερινή.
    let inv: Stripe.Invoice
    try {
      inv = await stripe.invoices.retrieve(invId)
    } catch (err) {
      console.error('[Oxygen] Δεν διαβάστηκε το τιμολόγιο από το Stripe:', invId, err)
      // 500 → το Stripe θα ξαναστείλει το event
      return NextResponse.json({ error: 'invoice retrieve failed' }, { status: 500 })
    }
    // Χρέωση συνδρομής Washio → όχι δική μας.
    {
      const subMeta = (inv.parent?.subscription_details as { metadata?: Stripe.Metadata | null } | null | undefined)?.metadata
      const lineMeta = inv.lines?.data?.[0]?.metadata
      if (isWashioMeta(subMeta) || isWashioMeta(lineMeta) || isWashioMeta(inv.metadata)) {
        console.log(`[Washio] invoice.paid αγνοήθηκε: ${invId}`)
        return NextResponse.json({ received: true, processed: 'washio_ignored' })
      }
    }
    if ((inv.amount_paid || 0) <= 0) {
      return NextResponse.json({ received: true, processed: 'invoice_skipped_zero' })
    }
    // Αν το Stripe ξαναστείλει το ίδιο event, δεν κόβουμε δεύτερη απόδειξη
    if (inv.metadata?.oxygen_receipt === 'issued') {
      return NextResponse.json({ received: true, processed: 'invoice_already_issued' })
    }

    // Χρεώσεις συνδρομών (συνεδρίες σε δόσεις): χωρίς αυτόματη απόδειξη
    {
      const subRef = inv.parent?.subscription_details?.subscription
      const legacyRef = (eventInvoice as unknown as { subscription?: string | { id: string } | null }).subscription
      const isSubscriptionInvoice = Boolean(subRef || legacyRef) || (inv.billing_reason || '').startsWith('subscription')
      if (isSubscriptionInvoice && !AUTO_RECEIPTS_FOR_SUBSCRIPTIONS) {
        console.log(`[Receipts] Χρέωση συνδρομής (συνεδρίες) — χωρίς αυτόματη απόδειξη: ${invId}`)
        return NextResponse.json({ received: true, processed: 'invoice_subscription_no_receipt' })
      }
    }

    // 1ο τιμολόγιο συνδρομής που ξεκίνησε από Checkout: η απόδειξη κόπηκε ήδη εκεί
    if (inv.billing_reason === 'subscription_create') {
      const sub = inv.parent?.subscription_details?.subscription
      const legacySub = (eventInvoice as unknown as { subscription?: string | { id: string } | null }).subscription
      const subId = (typeof sub === 'string' ? sub : sub?.id) || (typeof legacySub === 'string' ? legacySub : legacySub?.id)
      if (!subId) {
        // Χωρίς συνδρομή δεν μπορούμε να αποκλείσουμε διπλή απόδειξη → δεν κόβουμε, το γράφουμε στα logs
        console.error('[Oxygen] 1ο τιμολόγιο συνδρομής χωρίς subscription id — ΔΕΝ εκδόθηκε απόδειξη:', invId)
        return NextResponse.json({ received: true, processed: 'invoice_skipped_unknown_subscription' })
      }
      if (subId) {
        try {
          const sessions = await stripe.checkout.sessions.list({ subscription: subId, limit: 1 })
          if (sessions.data.length > 0) {
            return NextResponse.json({ received: true, processed: 'invoice_covered_by_checkout' })
          }
        } catch (err) {
          // Αν δεν ξέρουμε, δεν ρισκάρουμε διπλή απόδειξη: 500 → το Stripe θα ξαναδοκιμάσει
          console.error('[Oxygen] Έλεγχος checkout για συνδρομή απέτυχε:', err)
          return NextResponse.json({ error: 'checkout lookup failed' }, { status: 500 })
        }
      }
    }

    let invoicePaypal = false
    try {
      const pays = await stripe.invoicePayments.list({
        invoice: invId,
        limit: 1,
        expand: ['data.payment.payment_intent.latest_charge'],
      })
      const pi = pays.data[0]?.payment?.payment_intent
      if (pi && typeof pi !== 'string') {
        const charge = pi.latest_charge as Stripe.Charge | string | null
        invoicePaypal = !!charge && typeof charge !== 'string' && charge.payment_method_details?.type === 'paypal'
      }
    } catch (err) {
      console.warn('[Oxygen] Δεν βρέθηκε τρόπος πληρωμής τιμολογίου, χρησιμοποιείται κάρτα:', err)
    }

    const line = inv.lines?.data?.[0]?.description || ''
    const issued = await issuePurchaseReceipt({
      customerName: (inv.customer_name || '').trim(),
      customerEmail: inv.customer_email || '',
      amountCents: inv.amount_paid,
      product: line || 'WithinSuccess',
      quantity: 1,
      paypal: invoicePaypal,
      externalRef: `stripe_in_${invId}`,
      // Χρεώσεις συνδρομής: η απόδειξη κόβεται κανονικά, αλλά δεν στέλνεται email στον πελάτη
      sendEmail: false,
    })
    if (issued) {
      try {
        await stripe.invoices.update(invId, { metadata: { ...(inv.metadata || {}), oxygen_receipt: 'issued' } })
      } catch (err) {
        console.warn('[Oxygen] Δεν σημειώθηκε το τιμολόγιο ως εκδομένο:', err)
      }
    }
    console.log(`Invoice paid: €${inv.amount_paid / 100} (${inv.billing_reason}) → απόδειξη ${issued ? 'OK' : 'ΑΠΕΤΥΧΕ'}`)
    return NextResponse.json({ received: true, processed: 'invoice_paid', receipt: issued })
  }

  // ===================================================================
  // CHECKOUT EXPIRED — Abandoned cart
  // ===================================================================
  if (event.type === 'checkout.session.expired') {
    const session = event.data.object as Stripe.Checkout.Session
    const subscriberId = session.metadata?.subscriber_id
    const email = session.customer_email || session.customer_details?.email

    if (subscriberId) {
      await supabaseAdmin
        .from('manychat_conversations')
        .update({
          status: 'checkout_abandoned'
        })
        .eq('subscriber_id', subscriberId)
    }

    console.log(`Checkout expired: ${subscriberId || 'unknown'} (email: ${email || 'none'})`)
    return NextResponse.json({ received: true, processed: 'expired' })
  }

  return NextResponse.json({ received: true })
}