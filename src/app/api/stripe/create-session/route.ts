import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { supabaseAdmin, setManyChatField } from '@/lib/manychat-utils'
import { getStripeClient } from '@/lib/stripeClient'
import { sendTikTokEvent } from '@/lib/tiktokEvents'
import { isThirtyDaysClosed, isThirtyDaysPromo, thirtyDaysPrice, THIRTY_DAYS_PROMO } from '@/lib/thirtyDays'
import { isSixtyThreeClosed, sixtyThreePrice, SIXTY_THREE_PRODUCT_ID } from '@/lib/sixtyThree'

const THIRTY_DAYS_PRODUCT_ID = 'prod_Rxeqpm5IWwBxef'
import { SEMINAR, SEMINAR_TICKETS, isSeminarTicket, isSeminarSalesClosed } from '@/lib/seminar'
import { getLiveSeatsLeft } from '@/lib/seminarSeats'

const stripe = getStripeClient()

const META_PIXEL_ID = '1653590555890252'

const META_MAX = 500

function clipMeta(v: string): string {
  return v.length > META_MAX ? v.slice(0, META_MAX) : v
}

/**
 * Στέλνει InitiateCheckout event στο Meta server-side για deduplication.
 */
async function sendMetaInitiateCheckout(params: {
  email: string | null
  amount: number
  eventId: string
  productName: string
  fbp?: string
  fbc?: string
  clientIp?: string
  clientUa?: string
  sourceUrl?: string
}) {
  if (!process.env.META_CAPI_ACCESS_TOKEN) {
    return
  }

  // em → hashed· fbp/fbc/IP/UA → plain (όπως τα θέλει το Meta)
  const userData: Record<string, string | string[]> = {}

  if (params.email) {
    const hashedEmail = crypto
      .createHash('sha256')
      .update(params.email.toLowerCase().trim())
      .digest('hex')
    userData.em = [hashedEmail]
    userData.external_id = [hashedEmail]
  }

  if (params.fbp) userData.fbp = params.fbp
  if (params.fbc) userData.fbc = params.fbc
  if (params.clientIp) userData.client_ip_address = params.clientIp
  if (params.clientUa) userData.client_user_agent = params.clientUa

  try {
    await fetch(
      `https://graph.facebook.com/v18.0/${META_PIXEL_ID}/events`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: process.env.META_CAPI_ACCESS_TOKEN,
          data: [{
            event_name: 'InitiateCheckout',
            event_time: Math.floor(Date.now() / 1000),
            event_id: params.eventId,
            action_source: 'website',
            event_source_url: params.sourceUrl || 'https://withinsuccess.gr/63days',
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
  } catch (err) {
    console.error('Meta CAPI InitiateCheckout failed:', err)
  }
}

function getPriceIdForWebProduct(product: '63days' | '30days'): string {
  if (product === '63days') {
    const id = process.env.STRIPE_PRICE_ID
    if (!id) throw new Error('Missing STRIPE_PRICE_ID')
    return id
  }
  // 30-Day Program (prod_Rxeqpm5IWwBxef) — €15 default price
  return process.env.STRIPE_PRICE_ID_30DAYS || 'price_1TJUqWKsSs6ngkjNZvRGxIg2'
}

function getCurrentAmount(): number {
  // Κλιμακωτή τιμή 63 Μέρες: ορίζεται στο src/lib/sixtyThree.ts
  return sixtyThreePrice()
}

/** Line item για 63 Μέρες: ίδιο Stripe Product (για το webhook), τιμή από την κλίμακα. */
function sixtyThreeLineItem() {
  return {
    price_data: { currency: 'eur', product: SIXTY_THREE_PRODUCT_ID, unit_amount: sixtyThreePrice() * 100 },
    quantity: 1,
  }
}

type UTMInput = {
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  utm_content?: string
  utm_term?: string
  utm_captured_at?: string
  utm_landing_path?: string
}

function metaString(v: unknown): string {
  if (v === undefined || v === null) return ''
  return String(v)
}

function normalizeUTM(utm: unknown): {
  utm_source: string
  utm_medium: string
  utm_campaign: string
  utm_content: string
  utm_term: string
  utm_captured_at: string
  utm_landing_path: string
} {
  const u = (utm && typeof utm === 'object' ? utm : {}) as UTMInput
  return {
    utm_source: metaString(u.utm_source),
    utm_medium: metaString(u.utm_medium),
    utm_campaign: metaString(u.utm_campaign),
    utm_content: metaString(u.utm_content),
    utm_term: metaString(u.utm_term),
    utm_captured_at: metaString(u.utm_captured_at),
    utm_landing_path: metaString(u.utm_landing_path),
  }
}

function webSessionMetadata(
  product: '63days' | '30days',
  utm: ReturnType<typeof normalizeUTM>
): Record<string, string> {
  return {
    product: clipMeta(product),
    utm_source: clipMeta(utm.utm_source),
    utm_medium: clipMeta(utm.utm_medium),
    utm_campaign: clipMeta(utm.utm_campaign),
    utm_content: clipMeta(utm.utm_content),
    utm_term: clipMeta(utm.utm_term),
    utm_captured_at: clipMeta(utm.utm_captured_at),
    utm_landing_path: clipMeta(utm.utm_landing_path),
  }
}

function webPaymentIntentMetadata(
  product: '63days' | '30days',
  utm: ReturnType<typeof normalizeUTM>
): Record<string, string> {
  return {
    product: clipMeta(product),
    utm_source: clipMeta(utm.utm_source),
    utm_medium: clipMeta(utm.utm_medium),
    utm_campaign: clipMeta(utm.utm_campaign),
    utm_content: clipMeta(utm.utm_content),
    utm_term: clipMeta(utm.utm_term),
  }
}

function isWebProduct(p: unknown): p is '63days' | '30days' {
  return p === '63days' || p === '30days'
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { subscriber_id, fbp, fbc, ttp, ttclid, utm: utmBody, product: productRaw, event_id, mc_id, ws_pid } = body
    // Id διαδρομής: υπάρχει μόνο αν ο επισκέπτης αποδέχτηκε cookies στατιστικών
    const wsPid = typeof ws_pid === 'string' && /^[0-9a-f]{32}$/.test(ws_pid) ? ws_pid : ''
    // ManyChat contact id από link DM (μόνο αριθμοί) → tag «αγόρασε» στο webhook
    const mcId = typeof mc_id === 'string' && /^\d{3,20}$/.test(mc_id) ? mc_id : ''
    const utm = normalizeUTM(utmBody)
    const site = process.env.NEXT_PUBLIC_SITE_URL || ''

    // Στοιχεία client για βελτίωση Event Match Quality στο Meta CAPI
    const clientIp =
      (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
      req.headers.get('x-real-ip') ||
      ''
    const clientUa = req.headers.get('user-agent') || ''

    // ===== Ανοιχτή Συζήτηση 15/11 (δια ζώσης / online) =====
    if (isSeminarTicket(productRaw)) {
      const ticket = productRaw
      if (isSeminarSalesClosed()) {
        return NextResponse.json({ error: 'closed', closed: true }, { status: 410 })
      }
      // Μέχρι 5 εισιτήρια ανά αγορά· για την αίθουσα όχι περισσότερα από όσα έχουν μείνει
      let maxQty = 5
      if (ticket === 'seminar_live') {
        try {
          const left = await getLiveSeatsLeft()
          if (left <= 0) {
            return NextResponse.json({ error: 'sold_out', soldOut: true }, { status: 410 })
          }
          maxQty = Math.min(5, left)
        } catch (err) {
          console.error('seat check failed, allowing checkout:', err)
        }
      }

      const info = SEMINAR_TICKETS[ticket]
      const isLive = ticket === 'seminar_live'
      const pagePath = `/${SEMINAR.slug}`

      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        // Μόνο κάρτα (+ Apple Pay / Google Pay αυτόματα) και PayPal.
        // Χωρίς 'link' → δεν εμφανίζεται το «αποθήκευση στοιχείων για ταχύτερη αγορά».
        payment_method_types: ['card', 'paypal'],
        // Χωρίς Link («αποθήκευση στοιχείων για ταχύτερη αγορά»): το Stripe το έδειχνε μαζί με την κάρτα
        wallet_options: { link: { display: 'never' } },
        billing_address_collection: 'auto',
        line_items: [{
          quantity: 1,
          ...(maxQty > 1 ? { adjustable_quantity: { enabled: true, minimum: 1, maximum: maxQty } } : {}),
          price_data: {
            currency: 'eur',
            unit_amount: SEMINAR.priceEur * 100,
            product_data: {
              name: info.name,
              description: `${SEMINAR.dateLabel} · ${SEMINAR.timeLabel}`,
            },
          },
        }],
        // Καθαρό checkout: καμία επιπλέον ερώτηση. Οι ερωτήσεις των online μαζεύονται με email μετά την αγορά.
        metadata: {
          ...webSessionMetadata('30days', utm),
          product: ticket,
          product_name: clipMeta(info.name),
          fbp: clipMeta(fbp || ''),
          fbc: clipMeta(fbc || ''),
          client_ip_address: clipMeta(clientIp),
          client_user_agent: clipMeta(clientUa),
          ttp: clipMeta(ttp || ''),
          ttclid: clipMeta(ttclid || ''),
        },
        payment_intent_data: {
          metadata: { ...webPaymentIntentMetadata('30days', utm), product: ticket },
        },
        success_url: `${site}${pagePath}/thank-you?session_id={CHECKOUT_SESSION_ID}&t=${isLive ? 'live' : 'online'}`,
        cancel_url: `${site}${pagePath}`,
        expires_at: Math.floor(Date.now() / 1000) + 1800,
      })

      if (event_id) {
        await sendMetaInitiateCheckout({
          email: null,
          amount: SEMINAR.priceEur,
          eventId: event_id,
          productName: info.name,
          fbp,
          fbc,
          clientIp,
          clientUa,
          sourceUrl: `https://withinsuccess.gr${pagePath}`,
        })
        await sendTikTokEvent({
          event: 'InitiateCheckout',
          eventId: event_id,
          value: SEMINAR.priceEur,
          contentId: ticket,
          contentName: info.name,
          pageUrl: `https://withinsuccess.gr${pagePath}`,
          ttclid,
          ttp,
          ip: clientIp,
          userAgent: clientUa,
        })
      }

      return NextResponse.json({ url: session.url })
    }

    // Web checkout (UTM + product) — from startCheckout() / site CTAs
    if (isWebProduct(productRaw)) {
      const product = productRaw
      // Οι εγγραφές του 30days έκλεισαν → καμία νέα πληρωμή
      if (product === '30days' && isThirtyDaysClosed()) {
        return NextResponse.json({ error: 'closed', closed: true }, { status: 410 })
      }
      // Οι εγγραφές του 63 Μέρες έκλεισαν → καμία νέα πληρωμή
      if (product === '63days' && isSixtyThreeClosed()) {
        return NextResponse.json({ error: 'closed', closed: true }, { status: 410 })
      }
      const priceId = getPriceIdForWebProduct(product)
      const successPath =
        product === '63days' ? '/63days/thank-you' : '/30days/thank-you'
      const cancelPath = product === '63days' ? '/63days' : '/30days'

      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        // Black Friday: ίδιο Stripe Product (για αναγνώριση στο webhook), άλλη τιμή.
        // Η απόφαση για την τιμή παίρνεται ΜΟΝΟ εδώ, στον server.
        line_items: [
          product === '63days'
            ? sixtyThreeLineItem()
            : product === '30days' && isThirtyDaysPromo()
              ? { price_data: { currency: 'eur', product: THIRTY_DAYS_PRODUCT_ID, unit_amount: THIRTY_DAYS_PROMO.price * 100 }, quantity: 1 }
              : { price: priceId, quantity: 1 },
        ],
        metadata: {
          ...webSessionMetadata(product, utm),
          ...(mcId ? { mc_subscriber_id: mcId } : {}),
          fbp: clipMeta(fbp || ''),
          fbc: clipMeta(fbc || ''),
          client_ip_address: clipMeta(clientIp),
          client_user_agent: clipMeta(clientUa),
          ttp: clipMeta(ttp || ''),
          ttclid: clipMeta(ttclid || ''),
        },
        payment_intent_data: {
          metadata: { ...webPaymentIntentMetadata(product, utm), ...(wsPid ? { ws_pid: wsPid } : {}) },
        },
        success_url: `${site}${successPath}?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${site}${cancelPath}`,
        expires_at: Math.floor(Date.now() / 1000) + 1800,
      })

      // CAPI InitiateCheckout — ίδιο event_id με το browser Pixel για dedup.
      // Στέλνεται μόνο όταν ο client έστειλε event_id (νέος client), αλλιώς
      // θα μετρούσε διπλά με το browser event.
      if (event_id) {
        const isThirty = product === '30days'
        await sendMetaInitiateCheckout({
          email: null, // το email δίνεται στο Stripe, δεν το έχουμε ακόμα εδώ
          amount: isThirty ? thirtyDaysPrice() : getCurrentAmount(),
          eventId: event_id,
          productName: isThirty ? '30 Μέρες' : '63 Μέρες Ζωής',
          fbp,
          fbc,
          clientIp,
          clientUa,
          sourceUrl: isThirty
            ? 'https://withinsuccess.gr/30days'
            : 'https://withinsuccess.gr/63days',
        })

        // TikTok Events API — ίδιο event_id με το browser pixel (dedup)
        await sendTikTokEvent({
          event: 'InitiateCheckout',
          eventId: event_id,
          value: isThirty ? thirtyDaysPrice() : getCurrentAmount(),
          contentId: isThirty ? '30days-program' : '63days-program',
          contentName: isThirty ? '30 Μέρες' : '63 Μέρες Ζωής',
          pageUrl: isThirty ? 'https://withinsuccess.gr/30days' : 'https://withinsuccess.gr/63days',
          ttclid,
          ttp,
          ip: clientIp,
          userAgent: clientUa,
        })
      }

      return NextResponse.json({ url: session.url })
    }

    // ManyChat agent checkout (subscriber_id required)
    if (!subscriber_id) {
      return NextResponse.json(
        { error: 'missing subscriber_id or invalid product' },
        { status: 400 }
      )
    }

    const manychatProduct = '63days' as const

    if (isSixtyThreeClosed()) {
      return NextResponse.json({ error: 'closed', closed: true }, { status: 410 })
    }

    // Πάρε το email αν υπάρχει ήδη στο Supabase (για pre-fill στο Stripe)
    const { data: conversation } = await supabaseAdmin
      .from('manychat_conversations')
      .select('email')
      .eq('subscriber_id', subscriber_id)
      .single()

    const existingEmail = conversation?.email || null

    // Δημιουργία Stripe session
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [sixtyThreeLineItem()],
      customer_email: existingEmail || undefined, // Pre-fill αν έχουμε
      metadata: {
        subscriber_id: clipMeta(String(subscriber_id)),
        source: 'manychat_agent',
        product: manychatProduct,
        fbp: clipMeta(fbp || ''),
        fbc: clipMeta(fbc || ''),
        client_ip_address: clipMeta(clientIp),
        client_user_agent: clipMeta(clientUa),
        utm_source: clipMeta(utm.utm_source),
        utm_medium: clipMeta(utm.utm_medium),
        utm_campaign: clipMeta(utm.utm_campaign),
        utm_content: clipMeta(utm.utm_content),
        utm_term: clipMeta(utm.utm_term),
        utm_captured_at: clipMeta(utm.utm_captured_at),
        utm_landing_path: clipMeta(utm.utm_landing_path),
      },
      payment_intent_data: {
        metadata: {
          product: manychatProduct,
          utm_source: clipMeta(utm.utm_source),
          utm_medium: clipMeta(utm.utm_medium),
          utm_campaign: clipMeta(utm.utm_campaign),
          utm_content: clipMeta(utm.utm_content),
          utm_term: clipMeta(utm.utm_term),
        },
      },
      success_url: `${site}/63days/thank-you?sid=${subscriber_id}`,
      cancel_url: `${site}/63days?sid=${subscriber_id}`,
      expires_at: Math.floor(Date.now() / 1000) + 1800 // 30 λεπτά
    })

    // Update Supabase (1 query αντί για 2)
    await supabaseAdmin
      .from('manychat_conversations')
      .update({
        stripe_session_id: session.id,
        checkout_started_at: new Date().toISOString(),
        status: 'checkout_started'
      })
      .eq('subscriber_id', subscriber_id)

    // Update ManyChat custom field
    await setManyChatField(subscriber_id, 14490101, 'yes')

    // Στείλε InitiateCheckout στο Meta server-side
    // (για deduplication με client-side fbq('track', 'InitiateCheckout'))
    await sendMetaInitiateCheckout({
      email: existingEmail,
      amount: getCurrentAmount(),
      eventId: session.id,
      productName: '63 Μέρες Ζωής',
      fbp,
      fbc,
      clientIp,
      clientUa,
      sourceUrl: 'https://withinsuccess.gr/63days'
    })

    return NextResponse.json({ url: session.url, sessionId: session.id })
  } catch (err) {
    console.error('Stripe session error:', err)
    const message = err instanceof Error ? err.message : 'checkout failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
