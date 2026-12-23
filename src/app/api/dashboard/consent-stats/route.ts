import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/manychat-utils'

export const dynamic = 'force-dynamic'

/**
 * Αποδοχή cookies ανά σελίδα (από το /api/pv, γραμμές «consent:<ενέργεια>:<σελίδα>»).
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD (ημέρες Αθήνας)
 */
type Counts = { shown: number; accept: number; reject: number; partial: number }
const blank = (): Counts => ({ shown: 0, accept: 0, reject: 0, partial: 0 })

function withRates(page: string, c: Counts) {
  const none = Math.max(0, c.shown - c.accept - c.reject - c.partial)
  const pct = (n: number) => (c.shown ? Math.round((n / c.shown) * 1000) / 10 : 0)
  return { page, ...c, none, acceptPct: pct(c.accept), rejectPct: pct(c.reject), partialPct: pct(c.partial), nonePct: pct(none) }
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const re = /^\d{4}-\d{2}-\d{2}$/
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens' }).format(new Date())
    const to = re.test(sp.get('to') || '') ? sp.get('to')! : today
    const from = re.test(sp.get('from') || '') ? sp.get('from')! : '2026-12-23'

    const pages: Record<string, Counts> = {}
    const total = blank()
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabaseAdmin
        .from('page_visits')
        .select('id,page')
        .like('page', 'consent:%')
        .gte('day', from)
        .lte('day', to)
        .order('id')
        .range(offset, offset + 999)
      if (error) throw new Error(error.message)
      for (const r of data || []) {
        const [, action, path] = String(r.page).split(':')
        if (!(action in total)) continue
        const k = action as keyof Counts
        ;(pages[path] ||= blank())[k]++
        total[k]++
      }
      if (!data || data.length < 1000) break
    }

    return NextResponse.json({
      success: true,
      from,
      to,
      total: withRates('Όλες', total),
      pages: Object.entries(pages).map(([p, c]) => withRates(p, c)).sort((a, b) => b.shown - a.shown),
    })
  } catch (err) {
    return NextResponse.json({ success: false, error: (err as Error).message }, { status: 500 })
  }
}
