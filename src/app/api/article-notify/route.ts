import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { verifyGithubWorkflow } from '@/lib/githubOidc'

export const dynamic = 'force-dynamic'

const TO = 'withinsuccess@gmail.com'
const REPO = 'prokopiskou/withinsuccess'

const esc = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Το καλεί το auto-article.yml μόλις ανοίξει νέο άρθρο για έγκριση. */
export async function POST(req: NextRequest) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
  const ok = await verifyGithubWorkflow(token, {
    audience: 'withinsuccess-article-notify',
    repository: REPO,
    workflow: 'auto-article.yml',
  })
  if (!ok) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const a = await req.json().catch(() => null)
  if (!a?.title || !a?.content) return NextResponse.json({ error: 'missing article' }, { status: 400 })

  const pr = String(a.prUrl || '').startsWith(`https://github.com/${REPO}/pull/`)
    ? String(a.prUrl)
    : `https://github.com/${REPO}/pulls`
  const button = `<p style="margin:24px 0"><a href="${pr}" style="background:#111;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none">Έγκριση ή διόρθωση</a></p>`

  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: 'WithinSuccess Άρθρα <hello@withinsuccess.gr>',
    to: TO,
    subject: `Νέο άρθρο για έγκριση: ${String(a.title).replace(/\s+/g, ' ')}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#111;line-height:1.6">
<p>Βγήκε νέο άρθρο. Δεν έχει δημοσιευτεί ακόμα. Για να ανέβει, πάτα το κουμπί και μετά <strong>Merge</strong>.</p>
${button}<hr style="border:0;border-top:1px solid #ddd">
<h1 style="font-size:26px;line-height:1.3">${esc(a.title)}</h1>
<p style="color:#666">${esc(a.excerpt)}</p>
${String(a.content)}
<hr style="border:0;border-top:1px solid #ddd">${button}</div>`,
  })
  if (error) {
    console.error('[article-notify]', error)
    return NextResponse.json({ error: error.message }, { status: 502 })
  }
  return NextResponse.json({ sent: true })
}
