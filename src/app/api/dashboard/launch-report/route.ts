import { NextResponse } from 'next/server'
import { buildLaunchReport } from '@/lib/launchReport'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Προεπισκόπηση της αναφοράς στον browser (δεν στέλνει email). */
export async function GET() {
  try {
    const r = await buildLaunchReport()
    return new NextResponse(`<!doctype html><meta charset="utf-8"><title>${r.subject}</title>${r.html}${r.aiError ? `<p style="font:12px Arial;color:#B00;text-align:center;">Μόνο στην προεπισκόπηση: το AI δεν απάντησε (${r.aiError.replace(/[<>&]/g, '')})</p>` : ''}`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
