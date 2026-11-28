import { cardId, isSentence, readBackup, sentenceCardId, type ReviewStats } from './vault'
import type { SentenceData } from '../types'

export interface VaultSnapshot {
  sentences: SentenceData[]
  reviewStats: ReviewStats
}

export const emptyVault: VaultSnapshot = { sentences: [], reviewStats: {} }

export function parseSnapshot(value: unknown): VaultSnapshot {
  const backup = readBackup(value)
  if (!backup || Array.isArray(value) || backup.invalidStats || !backup.sentences.every(isSentence)
    || new Set(backup.sentences.map(({ id }) => id)).size !== backup.sentences.length) {
    throw new Error('Invalid vault snapshot')
  }
  return { sentences: backup.sentences, reviewStats: backup.stats }
}

export function equalData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length
      && a.every((value, index) => equalData(value, b[index]))
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false

  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = new Set([...Object.keys(left), ...Object.keys(right)])
  return [...keys].every((key) => equalData(
    Object.hasOwn(left, key) ? left[key] : undefined,
    Object.hasOwn(right, key) ? right[key] : undefined,
  ))
}

function mergeRecords<T>(base: Map<string, T>, local: Map<string, T>, remote: Map<string, T>) {
  const merged = new Map(remote)
  for (const id of new Set([...base.keys(), ...local.keys()])) {
    const before = base.get(id)
    const edited = local.get(id)
    if (equalData(before, edited)) continue

    // Deletion wins over a concurrent edit to the same record.
    if (edited === undefined || (base.has(id) && !remote.has(id))) merged.delete(id)
    else merged.set(id, edited)
  }
  return merged
}

export function mergeVault(base: VaultSnapshot, local: VaultSnapshot, remote: VaultSnapshot): VaultSnapshot {
  const byId = (snapshot: VaultSnapshot) => new Map(snapshot.sentences.map((sentence) => [sentence.id, sentence]))
  const original = byId(base)
  const pending = byId(local)
  const latest = byId(remote)
  const merged = mergeRecords(original, pending, latest)

  // Preserve the server's order and place new local sentences beside their neighbors.
  const order = [...latest.keys()].filter((id) => merged.has(id))
  local.sentences.forEach(({ id }, index) => {
    if (latest.has(id) || !merged.has(id)) return
    const previous = local.sentences.slice(0, index).findLast((sentence) => order.includes(sentence.id))
    if (previous) order.splice(order.indexOf(previous.id) + 1, 0, id)
    else order.unshift(id)
  })

  const sentences = order.map((id) => merged.get(id)!)
  const activeCards = new Set(sentences.flatMap((sentence) => [
    sentenceCardId(sentence), ...sentence.indexes.map((index) => cardId(sentence, index)),
  ]))
  const stats = (snapshot: VaultSnapshot) => new Map(Object.entries(snapshot.reviewStats))
  const reviewStats = Object.fromEntries([...mergeRecords(stats(base), stats(local), stats(remote))]
    .filter(([id]) => activeCards.has(id)))
  return { sentences, reviewStats }
}
