import { parseSnapshot } from '../src/utils/cloudVault'
import assets from './assets'

interface Statement {
  bind(...values: string[]): Statement
  first<T>(): Promise<T | null>
  run(): Promise<{ meta: { changes: number } }>
}

interface Environment {
  DB: { prepare(query: string): Statement }
}

const maxSnapshotBytes = 2_000_000
const jsonHeaders = { 'Cache-Control': 'no-store' }

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: jsonHeaders })
}

async function handleVault(request: Request, db: Environment['DB'], userId: string) {
  // Dispatch authenticates the request. The client header only detects account switches in another tab.
  if (!userId) return json({ error: 'Sign-in required' }, 401)
  if (request.headers.get('x-sentex-account') !== userId) return json({ error: 'Account changed' }, 403)

  if (request.method === 'GET') {
    const row = await db.prepare('SELECT revision, snapshot FROM sentex_vaults WHERE user_id = ?')
      .bind(userId).first<{ revision: string, snapshot: string }>()
    return json({ revision: row?.revision ?? null, snapshot: row ? JSON.parse(row.snapshot) : null })
  }

  if (request.method !== 'PUT') return json({ error: 'Method not allowed' }, 405)
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'Invalid origin' }, 403)
  if (request.headers.get('content-type') !== 'application/json') return json({ error: 'JSON required' }, 415)
  if (Number(request.headers.get('content-length')) > maxSnapshotBytes) return json({ error: 'Vault too large' }, 413)

  let currentRevision: string | null
  let snapshot: string
  try {
    const body = await request.arrayBuffer()
    if (body.byteLength > maxSnapshotBytes) return json({ error: 'Vault too large' }, 413)
    const value = JSON.parse(new TextDecoder().decode(body))
    currentRevision = value.revision
    if (currentRevision !== null && typeof currentRevision !== 'string') throw new Error('Invalid revision')
    snapshot = JSON.stringify({ version: 1, ...parseSnapshot(value.snapshot) })
  } catch {
    return json({ error: 'Invalid vault' }, 400)
  }

  const revision = crypto.randomUUID()
  const statement = currentRevision === null
    ? db.prepare('INSERT INTO sentex_vaults (user_id, revision, snapshot) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING')
      .bind(userId, revision, snapshot)
    : db.prepare('UPDATE sentex_vaults SET revision = ?, snapshot = ? WHERE user_id = ? AND revision = ?')
      .bind(revision, snapshot, userId, currentRevision)
  const { meta } = await statement.run()
  return meta.changes === 1 ? json({ revision }) : json({ error: 'Vault changed' }, 409)
}

export default {
  async fetch(request: Request, env: Environment) {
    const path = new URL(request.url).pathname
    const userId = request.headers.get('oai-authenticated-user-id')
    if (path === '/api/sentex/session' && request.method === 'GET') {
      const email = request.headers.get('oai-authenticated-user-email') ?? ''
      return json({ user: userId ? { id: userId, email } : null })
    }
    if (path === '/api/sentex/vault') return handleVault(request, env.DB, userId ?? '')

    const asset = assets.get(path === '/' ? '/index.html' : path)
    if (!asset || (request.method !== 'GET' && request.method !== 'HEAD')) return new Response('Not found', { status: 404 })
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(asset.body), (byte) => byte.charCodeAt(0)), {
      headers: {
        'Content-Type': asset.type,
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      },
    })
  },
}
