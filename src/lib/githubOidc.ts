import { createPublicKey, verify, type JsonWebKey } from 'crypto'

const ISSUER = 'https://token.actions.githubusercontent.com'
type Jwk = JsonWebKey & { kid?: string }

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))

/**
 * Ελέγχει ότι το αίτημα έρχεται από συγκεκριμένο GitHub workflow, στο main του δικού μας repo.
 * Το token το υπογράφει το GitHub και λήγει σε λίγα λεπτά: δεν υπάρχει κωδικός να φυλάξουμε.
 */
export async function verifyGithubWorkflow(
  token: string,
  expected: { audience: string; repository: string; workflow: string },
  loadKeys: () => Promise<Jwk[]> = async () => {
    const r = await fetch(`${ISSUER}/.well-known/jwks`, { cache: 'no-store' })
    if (!r.ok) throw new Error(`jwks ${r.status}`)
    return (await r.json()).keys
  }
): Promise<boolean> {
  try {
    const [h, p, s, extra] = token.split('.')
    if (!h || !p || !s || extra !== undefined) return false
    const header = decode(h)
    if (header.alg !== 'RS256') return false

    const c = decode(p)
    const now = Math.floor(Date.now() / 1000)
    if (c.iss !== ISSUER || c.aud !== expected.audience) return false
    if (c.repository !== expected.repository) return false
    if (c.workflow_ref !== `${expected.repository}/.github/workflows/${expected.workflow}@refs/heads/main`) return false
    if (typeof c.exp !== 'number' || c.exp < now) return false
    if (typeof c.nbf === 'number' && c.nbf > now + 60) return false

    const jwk = (await loadKeys()).find((k) => k.kid === header.kid)
    if (!jwk) return false
    const key = createPublicKey({ key: jwk, format: 'jwk' })
    return verify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'))
  } catch (err) {
    console.error('[github-oidc]', (err as Error).message)
    return false
  }
}
