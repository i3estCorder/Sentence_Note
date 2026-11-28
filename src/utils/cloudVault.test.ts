import { describe, expect, it } from 'vitest'
import { emptyVault, equalData, mergeVault, parseSnapshot, type VaultSnapshot } from './cloudVault'
import { sentenceCardId } from './vault'
import { newCardStats } from './review'

const first = { id: 'one', text: 'First sentence', indexes: [] }
const second = { id: 'two', text: 'Second sentence', indexes: [] }
const snapshot = (sentences: VaultSnapshot['sentences']): VaultSnapshot => ({ sentences, reviewStats: {} })

describe('cloud vault merge', () => {
  it('keeps independent edits from two devices', () => {
    const local = snapshot([{ ...first, translation: '첫 문장' }, second])
    const remote = snapshot([first, { ...second, isFavorite: true }])
    expect(mergeVault(snapshot([first, second]), local, remote))
      .toEqual(snapshot([local.sentences[0], remote.sentences[1]]))
  })

  it('keeps a remote deletion and drops its review record when a device edits offline', () => {
    const id = sentenceCardId(first)
    const local = { sentences: [{ ...first, notes: 'offline edit' }], reviewStats: { [id]: newCardStats(id) } }
    expect(mergeVault(snapshot([first]), local, emptyVault)).toEqual(emptyVault)
  })

  it('preserves new sentence order and restores the account on a fresh device', () => {
    const imported = snapshot([second, first])
    expect(mergeVault(emptyVault, imported, emptyVault)).toEqual(imported)
    expect(mergeVault(emptyVault, emptyVault, imported)).toEqual(imported)
  })

  it('ignores object key order and rejects corrupt snapshots', () => {
    expect(equalData({ id: 'one', text: 'one' }, { text: 'one', id: 'one' })).toBe(true)
    expect(() => parseSnapshot({ version: 1, ...snapshot([first, first]) })).toThrow()
  })
})
