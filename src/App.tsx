import { useState, useEffect, useLayoutEffect, useMemo, useCallback, type SetStateAction } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Sidebar } from './components/Sidebar'
import { Header } from './components/Header'
import { SentenceDisplay } from './components/SentenceDisplay'
import { IndexEditForm } from './components/IndexEditForm'
import { SentenceIndexList } from './components/SentenceIndexList'
import { ConfirmationModal } from './components/ConfirmationModal'
import { AddIndexModal } from './components/AddIndexModal'
import { NewSentenceModal } from './components/NewSentenceModal'
import { CloudSyncPanel } from './components/CloudSyncPanel'
import { getCloudSession, type CloudSession, type CloudUser } from './services/cloudSync'
import { useCloudVault } from './services/useCloudVault'
import { equalData } from './utils/cloudVault'
import { LibraryView } from './components/LibraryView'
import { SentencesView } from './components/SentencesView'
import { ReviewView } from './components/ReviewView'
import { FavoritesView } from './components/FavoritesView'
import { HistoryView } from './components/HistoryView'
import { AboutView } from './components/AboutView'
import { Toast, type ToastMessage } from './components/Toast'
import { initialSentences } from './data/mockData'
import { newCardStats, rateCard } from './utils/review'
import { cardId, isDue, isSentence, localDate, parseStats, readBackup, REVIEW_STORAGE_KEY, sentenceCardId, sentenceKey, type AnkiRating, type ReviewStats } from './utils/vault'
import type { NavItemId, SentenceData, IndexPhrase } from './types'

const STORAGE_KEY = 'sentence_vault_v1'
const THEME_KEY = 'sentence_note_theme'

function loadLocalSentences() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) {
        const seenIds = new Set<string>()
        const seenContents = new Set<string>()
        const uniqueSentences: SentenceData[] = []

        for (const item of parsed.filter(isSentence)) {
          const key = sentenceKey(item)
          if (seenContents.has(key)) continue
          seenContents.add(key)
          const id = seenIds.has(item.id) ? `sentence-${crypto.randomUUID()}` : item.id
          seenIds.add(id)
          uniqueSentences.push({ ...item, id })
        }
        return uniqueSentences
      }
    }
  } catch (e) {
    console.error('Failed to load sentences from localStorage:', e)
  }
  return initialSentences
}

function loadLocalVault() {
  let reviewStats: ReviewStats = {}
  try {
    reviewStats = parseStats(JSON.parse(localStorage.getItem(REVIEW_STORAGE_KEY) ?? '{}'))
  } catch (error) {
    console.error('Failed to load review progress:', error)
  }
  return { sentences: loadLocalSentences(), reviewStats }
}

export function App() {
  const [session, setSession] = useState<CloudSession>({ available: false, user: null })
  const [sessionVersion, setSessionVersion] = useState(0)
  const refreshSession = useCallback(() => setSessionVersion((version) => version + 1), [])

  useEffect(() => {
    if (!import.meta.env.PROD) return
    const controller = new AbortController()
    const load = async () => {
      try {
        const next = await getCloudSession(controller.signal)
        if (!controller.signal.aborted) setSession(next)
      } catch {
        // Keep the current vault usable while the network is unavailable.
      }
    }
    void load()
    window.addEventListener('online', load)
    window.addEventListener('focus', load)
    return () => {
      controller.abort()
      window.removeEventListener('online', load)
      window.removeEventListener('focus', load)
    }
  }, [sessionVersion])

  return <SentenceApp key={session.user?.id ?? 'local'} user={session.user}
    cloudAvailable={session.available} refreshSession={refreshSession} />
}

interface SentenceAppProps {
  user: CloudUser | null
  cloudAvailable: boolean
  refreshSession: () => void
}

function SentenceApp({ user, cloudAvailable, refreshSession }: SentenceAppProps) {
  const [browserVault] = useState(() => user ? loadLocalVault() : null)

  // Theme state with localStorage persistence
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY)
      if (saved) return saved === 'dark'
      return window.matchMedia('(prefers-color-scheme: dark)').matches
    } catch {
      return false
    }
  })

  // Sync theme class to documentElement
  useEffect(() => {
    try {
      if (isDarkMode) {
        document.documentElement.classList.add('dark')
        localStorage.setItem(THEME_KEY, 'dark')
      } else {
        document.documentElement.classList.remove('dark')
        localStorage.setItem(THEME_KEY, 'light')
      }
    } catch (e) {
      console.error('Failed to sync theme:', e)
    }
  }, [isDarkMode])

  const toggleDarkMode = () => setIsDarkMode((prev) => !prev)

  // Navigation State
  const [currentNav, setCurrentNav] = useState<NavItemId>('library')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  const { vault, setVault, status, pending, cacheError, sync } = useCloudVault(user?.id, loadLocalVault, refreshSession)
  const { sentences, reviewStats } = vault

  const setSentences = useCallback((action: SetStateAction<SentenceData[]>) =>
    setVault((previous) => ({
      ...previous,
      current: { ...previous.current, sentences: typeof action === 'function' ? action(previous.current.sentences) : action },
    })), [setVault])

  const setReviewStats = useCallback((action: SetStateAction<ReviewStats>) =>
    setVault((previous) => ({
      ...previous,
      current: { ...previous.current, reviewStats: typeof action === 'function' ? action(previous.current.reviewStats) : action },
    })), [setVault])

  useLayoutEffect(() => {
    if (user) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sentences))
    } catch (error) {
      console.error('Failed to save sentences:', error)
    }
  }, [sentences, user])

  useLayoutEffect(() => {
    if (user) return
    try {
      localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(reviewStats))
    } catch (error) {
      console.error('Failed to save review progress:', error)
    }
  }, [reviewStats, user])

  const today = localDate()
  const dueCount = sentences.reduce((total, sentence) =>
    total + sentence.indexes.filter((index) => isDue(reviewStats[cardId(sentence, index)], today)).length, 0)

  const handleRateSentence = (sentence: SentenceData, rating: AnkiRating) => {
    const id = sentenceCardId(sentence)
    const now = new Date()
    setReviewStats((prev) => ({
      ...prev,
      [id]: { ...rateCard(rating, prev[id] ?? newCardStats(id), now), lastRating: rating },
    }))
  }

  const [activeSentenceId, setActiveSentenceId] = useState<string>(() => {
    return sentences[0]?.id || 'sentence-1'
  })

  // Currently active sentence
  const sentenceData =
    sentences.find((s) => s.id === activeSentenceId)

  // Active Index State within the current sentence
  const [activeIndexId, setActiveIndexId] = useState<string>(
    sentenceData?.indexes[0]?.id || ''
  )

  // Modals & Feedback State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isAddIndexModalOpen, setIsAddIndexModalOpen] = useState(false)
  const [isNewSentenceModalOpen, setIsNewSentenceModalOpen] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)

  // Selected Index object
  const activeIndex =
    sentenceData?.indexes.find((i) => i.id === activeIndexId) ||
    sentenceData?.indexes[0] ||
    null

  const showToast = (type: 'success' | 'error' | 'info', text: string) => {
    setToast({
      id: String(Date.now()),
      type,
      text,
    })
  }

  // Handle Multi-Index Update from Form
  const handleUpdateIndexes = (updatedIndexes: IndexPhrase[]) => {
    if (!sentenceData) return
    setSentences((prev) =>
      prev.map((s) => {
        if (s.id !== sentenceData.id) return s
        return {
          ...s,
          indexes: updatedIndexes,
        }
      })
    )

    showToast('success', 'Saved index changes for this sentence')
  }

  // Handle Revert/Cancel
  const handleCancelIndex = () => {
    showToast('info', 'Reverted unsaved changes')
  }

  // Handle Delete Index
  const handleConfirmDelete = () => {
    const deletingIndex = sentenceData?.indexes.find((index) => index.id === activeIndexId)
    if (!deletingIndex || !sentenceData) return
    const deletedPhrase = deletingIndex.phrase

    const remainingIndexes = sentenceData.indexes.filter(
      (idx) => idx.id !== deletingIndex.id
    )

    setSentences((prev) =>
      prev
        .map((s) => {
          if (s.id !== sentenceData.id) return s
          return {
            ...s,
            indexes: remainingIndexes,
          }
        })
    )

    setIsDeleteModalOpen(false)

    if (remainingIndexes.length > 0) {
      setActiveIndexId(remainingIndexes[0].id)
    } else {
      setActiveIndexId('')
    }

    showToast('success', `Removed "${deletedPhrase}" from sentence indexes`)
  }

  // Handle Add Multiple Indexes
  const handleAddMultiIndexes = (phrases: string[]) => {
    if (!sentenceData) return
    const newItems: IndexPhrase[] = phrases.map((phrase, idx) => ({
      id: `idx-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      phrase,
    }))

    setSentences((prev) =>
      prev.map((s) => {
        if (s.id !== sentenceData.id) return s
        return {
          ...s,
          indexes: [...s.indexes, ...newItems],
        }
      })
    )

    if (newItems.length > 0) {
      setActiveIndexId(newItems[newItems.length - 1].id)
    }

    showToast(
      'success',
      `Added ${newItems.length} index ${newItems.length === 1 ? 'phrase' : 'phrases'}`
    )
  }

  // Handle Add New Sentence
  const handleAddNewSentence = (newSentence: SentenceData) => {
    setSentences((prev) => [newSentence, ...prev])
    setActiveSentenceId(newSentence.id)
    if (newSentence.indexes.length > 0) {
      setActiveIndexId(newSentence.indexes[0].id)
    }
    setCurrentNav('library')
    showToast('success', 'Created new sentence')
  }

  // Select specific sentence index from Library or Favorites to edit
  const handleSelectIndexToEdit = (sentence: SentenceData, indexId: string) => {
    setActiveSentenceId(sentence.id)
    setActiveIndexId(indexId)
    setCurrentNav('edit-index')
  }

  // Select sentence from Library or Favorites to edit
  const handleSelectSentenceToEdit = (sentence: SentenceData) => {
    setActiveSentenceId(sentence.id)
    if (sentence.indexes.length > 0) {
      setActiveIndexId(sentence.indexes[0].id)
    }
    setCurrentNav('edit-index')
  }


  // Toggle favorite star
  const handleToggleFavorite = (sentenceId: string) => {
    setSentences((prev) =>
      prev.map((s) => {
        if (s.id !== sentenceId) return s
        const nextFav = !s.isFavorite
        showToast(
          nextFav ? 'success' : 'info',
          nextFav ? 'Added to favorites' : 'Removed from favorites'
        )
        return { ...s, isFavorite: nextFav }
      })
    )
  }

  // Delete sentence
  const handleDeleteSentence = (sentenceId: string) => {
    setSentences((prev) => prev.filter((s) => s.id !== sentenceId))
    showToast('info', 'Sentence deleted from vault')
  }

  // Update sentence
  const handleUpdateSentence = (updatedSentence: SentenceData) => {
    setSentences((prev) =>
      prev.map((s) => (s.id === updatedSentence.id ? updatedSentence : s))
    )
    showToast('success', '문장이 성공적으로 수정되었습니다.')
  }

  // Export Sentences to JSON file
  const handleExportJSON = () => {
    try {
      const cards = sentences.flatMap((sentence) => [
        sentenceCardId(sentence),
        ...sentence.indexes.map((index) => cardId(sentence, index)),
      ])
      const activeStats = Object.fromEntries(cards.filter((id) => reviewStats[id]).map((id) => [id, reviewStats[id]]))
      const backup = { version: 1, sentences, reviewStats: activeStats }
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
      const downloadAnchor = document.createElement('a')
      const fileName = `sentences-vault-${localDate()}.json`
      downloadAnchor.setAttribute('href', url)
      downloadAnchor.setAttribute('download', fileName)
      document.body.appendChild(downloadAnchor)
      downloadAnchor.click()
      downloadAnchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      showToast('success', `문장 ${sentences.length}개와 복습 기록을 백업했습니다.`)
    } catch (e) {
      console.error('Export failed:', e)
      showToast('error', 'Failed to export sentences')
    }
  }

  // Import Sentences from JSON file
  const handleImportJSON = (data: unknown, preserveCollisions = false) => {
    const backup = readBackup(data)
    if (!backup) {
      showToast('error', '지원하는 백업 파일 형식이 아닙니다.')
      return
    }

    const byId = new Map(sentences.map((sentence) => [sentence.id, sentence]))
    const byContent = new Map(sentences.map((sentence) => [sentenceKey(sentence), sentence]))
    const added: SentenceData[] = []
    const restoredStats: ReviewStats = {}
    let duplicates = 0
    let invalid = backup.invalidStats

    for (const item of backup.sentences) {
      if (!isSentence(item)) {
        invalid++
        continue
      }
      const key = sentenceKey(item)
      const sameId = byId.get(item.id)
      const sameContent = byContent.get(key)
      const existing = preserveCollisions && sameId && sentenceKey(sameId) !== key
        ? sameContent : sameId ?? sameContent
      if (existing) {
        duplicates++
        if (sentenceKey(existing) !== key) continue
      }

      const destination = existing ?? (sameId ? { ...item, id: `sentence-${crypto.randomUUID()}` } : item)
      if (!existing) {
        added.push(destination)
        byId.set(destination.id, destination)
        byContent.set(key, destination)
      }

      const restoreStats = (sourceId: string, id: string) => {
        const incoming = backup.stats[sourceId]
        if (!incoming) return
        const current = restoredStats[id] ?? reviewStats[id]
        if (current && (current.lastReviewed ?? '') >= (incoming.lastReviewed ?? '')) return
        restoredStats[id] = { ...incoming, id }
      }
      restoreStats(sentenceCardId(item), sentenceCardId(destination))

      for (const index of item.indexes) {
        const target = destination.indexes.find((candidate) =>
          candidate.phrase.trim().toLowerCase() === index.phrase.trim().toLowerCase()
          && (candidate.id === index.id || !destination.indexes.some((other) => other.id === index.id))
        )
        if (target) restoreStats(cardId(item, index), cardId(destination, target))
      }
    }

    if (added.length) setSentences((prev) => [...prev, ...added])
    if (Object.keys(restoredStats).length) setReviewStats((prev) => ({ ...prev, ...restoredStats }))
    showToast(invalid ? 'info' : 'success',
      `추가 ${added.length}개 · 중복 ${duplicates}개 · 오류 ${invalid}개 · 복습 기록 ${Object.keys(restoredStats).length}개 복원`)
  }

  const canImport = Boolean(browserVault && (Object.keys(browserVault.reviewStats).length
    || (browserVault.sentences.length && !equalData(browserVault.sentences, initialSentences))))
  const visibleNav = currentNav === 'edit-index' && !sentenceData ? 'library' : currentNav

  const indexCount = useMemo(() => {
    const map = new Map<string, boolean>()
    for (const s of sentences) {
      for (const idx of s.indexes) {
        if (idx.phrase && idx.phrase.trim()) {
          map.set(idx.phrase.trim().toLowerCase(), true)
        }
      }
    }
    return map.size
  }, [sentences])

  return (
    <div className="app-shell min-h-screen bg-[#f7f6f1] dark:bg-[#0c1412] text-[#16382c] dark:text-[#e4ede8] flex flex-col lg:flex-row antialiased selection:bg-[#dcf2e6] selection:text-[#12382c] dark:selection:bg-[#1a4435] dark:selection:text-[#cbf3e2] transition-colors duration-150">
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#133d2e] focus:text-white focus:rounded-lg focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Left Sidebar */}
      <Sidebar
        currentNav={visibleNav}
        onSelectNav={setCurrentNav}
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        sentenceCount={sentences.length}
        indexCount={indexCount}
        favoritesCount={sentences.filter((s) => s.isFavorite).length}
        isDarkMode={isDarkMode}
        onToggleDarkMode={toggleDarkMode}
      />

      {/* Main Layout Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <main
          id="main-content"
          className="app-main flex-1 p-5 sm:p-7 lg:p-10 xl:p-12 max-w-7xl w-full mx-auto"
        >
          {/* View 1: Edit an Index (Main Prototype Screen) */}
          {visibleNav === 'edit-index' && sentenceData && (
            <>
              {/* Back to Home Navigation Link */}
              <div className="flex items-center justify-between mb-4">
                <button
                  type="button"
                  onClick={() => setCurrentNav('library')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#486358] dark:text-[#8ea49a] hover:text-[#12382c] dark:hover:text-[#e4ede8] transition-colors py-1 px-2 -ml-2 rounded-lg hover:bg-[#ede9df] dark:hover:bg-[#1b2b27] group cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                  <span>Back to Library (Home)</span>
                </button>
              </div>

              {/* Page Header */}
              <Header
                onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
                onNewSentenceClick={() => setIsNewSentenceModalOpen(true)}
                isDarkMode={isDarkMode}
                onToggleDarkMode={toggleDarkMode}
              />

              {/* Main 2-Column Content Grid */}
              <div className="mt-6 sm:mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Primary Card: Sentence display & Multi-Index Edit Form */}
                <section
                  aria-labelledby="edit-index-heading"
                  className="lg:col-span-8 xl:col-span-8 bg-white dark:bg-[#14201c] rounded-2xl p-6 sm:p-8 border border-[#ece8df] dark:border-[#23352f] shadow-xs transition-colors"
                >
                  <h2 id="edit-index-heading" className="sr-only">
                    Edit Index Form
                  </h2>

                  {/* Highlighted Sentence Viewer */}
                  <SentenceDisplay
                    sentenceText={sentenceData.text}
                    indexes={sentenceData.indexes}
                    activeIndexId={activeIndexId}
                    onSelectIndex={setActiveIndexId}
                  />

                  {/* Form Content */}
                  <IndexEditForm
                    key={sentenceData.id}
                    sentenceText={sentenceData.text}
                    indexes={sentenceData.indexes}
                    activeIndexId={activeIndexId}
                    onSelectIndex={setActiveIndexId}
                    onUpdateIndexes={handleUpdateIndexes}
                    onDeleteRequest={(id) => {
                      setActiveIndexId(id)
                      setIsDeleteModalOpen(true)
                    }}
                    onCancel={handleCancelIndex}
                  />
                </section>

                {/* Secondary Right Column: Index List */}
                <div className="lg:col-span-4 xl:col-span-4">
                  <SentenceIndexList
                    indexes={sentenceData.indexes}
                    activeIndexId={activeIndexId}
                    onSelectIndex={setActiveIndexId}
                    onAddAnotherIndex={() => setIsAddIndexModalOpen(true)}
                    sentenceText={sentenceData.text}
                  />
                </div>
              </div>
            </>
          )}

          {/* View 2: Library */}
          {visibleNav === 'library' && (
            <LibraryView
              sentences={sentences}
              onSelectSentenceToEdit={handleSelectSentenceToEdit}
              onSelectIndexToEdit={handleSelectIndexToEdit}
              onToggleFavorite={handleToggleFavorite}
              onDeleteSentence={handleDeleteSentence}
              onUpdateSentence={handleUpdateSentence}
              onNavigateToAdd={() => setIsNewSentenceModalOpen(true)}
              onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
              onExportJSON={handleExportJSON}
              onImportJSON={handleImportJSON}
              dueCount={dueCount}
              onStartReview={() => setCurrentNav('review')}
              syncPanel={cloudAvailable && <CloudSyncPanel
                user={user}
                status={status}
                pending={pending}
                cacheError={cacheError}
                canImport={canImport && status === 'synced'}
                onSync={() => void sync()}
                onImport={() => handleImportJSON({ version: 1, ...browserVault }, true)}
              />}
            />
          )}

          {currentNav === 'sentences' && (
            <SentencesView
              sentences={sentences}
              reviewStats={reviewStats}
              onRate={handleRateSentence}
              onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
            />
          )}

          {/* View 3: Review Mode */}
          {currentNav === 'review' && (
            <ReviewView
              sentences={sentences}
              srsStatsMap={reviewStats}
              setSrsStatsMap={setReviewStats}
              onEditSentenceIndex={handleSelectSentenceToEdit}
              onBackToMain={() => setCurrentNav('library')}
              onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
              onNavigateToLibrary={() => setCurrentNav('library')}
            />
          )}

          {/* View 4: Favorites */}
          {currentNav === 'favorites' && (
            <FavoritesView
              sentences={sentences}
              onSelectSentenceToEdit={handleSelectSentenceToEdit}
              onSelectIndexToEdit={handleSelectIndexToEdit}
              onToggleFavorite={handleToggleFavorite}
              onDeleteSentence={handleDeleteSentence}
              onBackToMain={() => setCurrentNav('library')}
              onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
            />
          )}

          {/* View 5: History */}
          {currentNav === 'history' && (
            <HistoryView
              onBackToMain={() => setCurrentNav('library')}
              onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
            />
          )}

          {/* View 6: About SentVault */}
          {currentNav === 'about' && (
            <AboutView
              onNavigateToLibrary={() => setCurrentNav('library')}
              onNavigateToAdd={() => setIsNewSentenceModalOpen(true)}
              onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Confirmation Modal for Delete Index */}
      {visibleNav === 'edit-index' && activeIndex?.id === activeIndexId && (
        <ConfirmationModal
          isOpen={isDeleteModalOpen}
          title="Delete index?"
          message={`Are you sure you want to remove the index "${activeIndex.phrase}" from this sentence? This change applies only to this sentence.`}
          confirmLabel="Delete index"
          cancelLabel="Cancel"
          onConfirm={handleConfirmDelete}
          onCancel={() => setIsDeleteModalOpen(false)}
        />
      )}

      {/* Add Multiple Indexes Modal */}
      <AddIndexModal
        isOpen={visibleNav === 'edit-index' && isAddIndexModalOpen}
        sentenceText={sentenceData?.text ?? ''}
        existingIndexes={sentenceData?.indexes ?? []}
        onAddMulti={handleAddMultiIndexes}
        onClose={() => setIsAddIndexModalOpen(false)}
      />

      {/* New Sentence Modal */}
      <NewSentenceModal
        isOpen={isNewSentenceModalOpen}
        onAddSentence={handleAddNewSentence}
        onClose={() => setIsNewSentenceModalOpen(false)}
      />

      {/* Toast Feedback */}
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}

export default App
