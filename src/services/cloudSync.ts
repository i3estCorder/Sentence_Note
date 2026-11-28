import { emptyVault, equalData, mergeVault, parseSnapshot, type VaultSnapshot } from '../utils/cloudVault'

export const signInPath = '/signin-with-chatgpt?return_to=%2F'
export const signOutPath = '/signout-with-chatgpt?return_to=%2F'

export interface CloudUser {
  id: string
  email: string
}

export interface CloudSession {
  available: boolean
  user: CloudUser | null
}

export class AccountChangedError extends Error {}

export async function getCloudSession(signal: AbortSignal): Promise<CloudSession> {
  const response = await fetch('/api/sentex/session', { signal, cache: 'no-store' })
  if (response.status === 404 || (response.ok && !response.headers.get('content-type')?.includes('application/json'))) {
    return { available: false, user: null }
  }
  if (!response.ok) throw new Error('Could not check cloud session')
  const { user } = await response.json()
  return { available: true, user }
}

export async function syncVault(
  userId: string, base: VaultSnapshot, local: VaultSnapshot, signal: AbortSignal,
): Promise<VaultSnapshot> {
  const endpoint = '/api/sentex/vault'
  const headers = { 'x-sentex-account': userId }
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(endpoint, { headers, signal, cache: 'no-store' })
    if (response.status === 401 || response.status === 403) throw new AccountChangedError()
    if (!response.ok) throw new Error('Could not read cloud vault')

    const { snapshot, revision } = await response.json()
    const remote = revision === null ? emptyVault : parseSnapshot(snapshot)
    const merged = mergeVault(base, local, remote)
    if (equalData(merged, remote)) return remote

    const result = await fetch(endpoint, {
      method: 'PUT',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ revision, snapshot: { version: 1, ...merged } }),
      signal,
    })
    if (result.ok) return merged
    if (result.status === 401 || result.status === 403) throw new AccountChangedError()
    if (result.status !== 409) throw new Error('Could not update cloud vault')
  }
  throw new Error('Vault changed while syncing')
}
