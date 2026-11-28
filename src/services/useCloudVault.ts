import { useCallback, useEffect, useRef, useState } from 'react'
import { emptyVault, equalData, mergeVault, parseSnapshot, type VaultSnapshot } from '../utils/cloudVault'
import { AccountChangedError, syncVault } from './cloudSync'

interface CachedVault {
  current: VaultSnapshot
  base: VaultSnapshot
}

export function useCloudVault(userId: string | undefined, loadLocalVault: () => VaultSnapshot, refreshSession: () => void) {
  const cacheKey = userId ? `sentex_cloud_v1:${userId}` : null
  const [vault, setVault] = useState<CachedVault>(() => {
    if (!cacheKey) return { current: loadLocalVault(), base: emptyVault }
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey) ?? 'null')
      if (saved) return { current: parseSnapshot(saved.current), base: parseSnapshot(saved.base) }
    } catch (error) {
      console.error('Failed to load account vault:', error)
    }
    return { current: emptyVault, base: emptyVault }
  })
  const [status, setStatus] = useState<'connecting' | 'syncing' | 'synced' | 'error'>('connecting')
  const [cacheError, setCacheError] = useState(false)
  const latest = useRef(vault)
  const request = useRef<AbortController | null>(null)
  const pending = Boolean(userId) && !equalData(vault.current, vault.base)

  useEffect(() => {
    latest.current = vault
    if (!cacheKey) return
    let failed = false
    try {
      localStorage.setItem(cacheKey, JSON.stringify({
        current: { version: 1, ...vault.current },
        base: { version: 1, ...vault.base },
      }))
    } catch {
      failed = true
    }
    queueMicrotask(() => setCacheError(failed))
  }, [cacheKey, vault])

  const sync = useCallback(async () => {
    if (!userId || request.current) return
    const controller = new AbortController()
    request.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 15_000)
    const before = latest.current
    setStatus('syncing')
    try {
      const synced = await syncVault(userId, before.base, before.current, controller.signal)
      if (request.current !== controller) return
      setVault((current) => {
        const merged = mergeVault(before.current, current.current, synced)
        return {
          base: synced,
          current: equalData(merged, current.current) ? current.current : merged,
        }
      })
      setStatus('synced')
    } catch (error) {
      if (request.current !== controller) return
      setStatus('error')
      if (error instanceof AccountChangedError) refreshSession()
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) request.current = null
    }
  }, [refreshSession, userId])

  useEffect(() => {
    if (!userId) return
    const refresh = () => {
      if (document.visibilityState !== 'hidden') void sync()
    }
    const timer = window.setInterval(refresh, 10_000)
    window.addEventListener('online', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    // Defer the initial request so React's development remount does not start it twice.
    const initial = window.setTimeout(refresh, 0)
    return () => {
      request.current?.abort()
      request.current = null
      window.clearTimeout(initial)
      window.clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [sync, userId])

  useEffect(() => {
    if (!pending) return
    const timer = window.setTimeout(() => void sync(), 500)
    return () => window.clearTimeout(timer)
  }, [pending, sync, vault])

  return { vault: vault.current, setVault, status, pending, cacheError, sync }
}
