import { NextRequest, NextResponse } from 'next/server'
import { LAUNCH, sendLaunchReport } from '@/lib/launchReport'
import { athensDay } from '@/lib/visitor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Cron κάθε 2 μέρες στις 10:00 (χειμερινή ώρα). Στέλνει την αναφορά όσο τρέχει το launch. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (athensDay() > LAUNCH.until) return NextResponse.json({ skipped: 'launch ended' })
  try {
    const r = await sendLaunchReport()
    return NextResponse.json({ sent: true, subject: r.subject, metaError: r.metaError || null, usedAi: r.usedAi })
  } catch (err) {
    console.error('[launch-report]', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
