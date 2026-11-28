import { useEffect, useState } from 'react'
import { Menu } from 'lucide-react'
import type { SentenceData } from '../types'
import { newCardStats, nextIntervalDays } from '../utils/review'
import { isDue, localDate, sentenceCardId, type AnkiRating, type ReviewStats } from '../utils/vault'

const ratings = [
  { id: 'again', label: '다시', color: 'text-rose-700 dark:text-rose-300' },
  { id: 'hard', label: '어려움', color: 'text-amber-800 dark:text-amber-300' },
  { id: 'good', label: '보통', color: 'text-emerald-800 dark:text-emerald-300' },
  { id: 'easy', label: '쉬움', color: 'text-sky-800 dark:text-sky-300' },
] as const

interface SentencesViewProps {
  sentences: SentenceData[]
  reviewStats: ReviewStats
  onRate: (sentence: SentenceData, rating: AnkiRating) => void
  onOpenMobileMenu: () => void
}

export function SentencesView({ sentences, reviewStats, onRate, onOpenMobileMenu }: SentencesViewProps) {
  const [today, setToday] = useState(() => localDate())

  useEffect(() => {
    const refreshDate = () => setToday(localDate())
    const timer = window.setInterval(refreshDate, 60_000)
    window.addEventListener('focus', refreshDate)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshDate)
    }
  }, [])

  const rows = sentences.map((sentence) => {
    const id = sentenceCardId(sentence)
    const stats = reviewStats[id] ?? newCardStats(id, today)
    const deferred = (stats.lastRating === 'good' || stats.lastRating === 'easy') && !isDue(stats, today)
    return { sentence, stats, deferred }
  }).sort((a, b) => Number(a.deferred) - Number(b.deferred))

  return (
    <section className="mx-auto max-w-3xl space-y-5" aria-labelledby="sentences-heading">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 id="sentences-heading" className="text-3xl font-bold tracking-tight">Sentences</h1>
          <p className="mt-2 text-sm text-[#486358] dark:text-[#a0b5ab]">
            보통·쉬움으로 평가한 문장은 목록 아래로 이동하고, 복습일에 원래 순서로 돌아옵니다.
          </p>
        </div>
        <button type="button" onClick={onOpenMobileMenu} aria-label="Open menu"
          className="lg:hidden rounded-lg p-2 hover:bg-[#ede9df] dark:hover:bg-[#1b2b27]">
          <Menu className="size-5" />
        </button>
      </header>

      {rows.length === 0 ? (
        <p className="text-sm text-[#486358] dark:text-[#a0b5ab]">등록된 문장이 없습니다.</p>
      ) : (
        <ol className="divide-y divide-[#ece8df] rounded-2xl border border-[#ece8df] bg-white dark:divide-[#23352f] dark:border-[#23352f] dark:bg-[#14201c]">
          {rows.map(({ sentence, stats, deferred }, index) => (
            <li key={sentence.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-2 px-4 py-4 sm:px-6">
              <span className="pt-1 text-sm tabular-nums text-[#486358] dark:text-[#a0b5ab]">{index + 1}.</span>
              <div className="min-w-0 space-y-2">
                <p id={stats.id} lang="en" className="break-words font-serif text-lg leading-relaxed">{sentence.text}</p>
                {deferred && (
                  <p className="text-xs text-[#486358] dark:text-[#a0b5ab]">외움 · 다음 복습 {stats.dueDate}</p>
                )}
                <div role="group" aria-labelledby={stats.id} className="flex flex-wrap gap-1.5">
                  {ratings.map(({ id, label, color }) => (
                    <button key={id} type="button" onClick={() => onRate(sentence, id)}
                      aria-pressed={stats.lastRating === id}
                      className={`rounded-lg border border-[#dedad0] px-2 py-1.5 text-xs font-semibold hover:bg-[#f6f4ee] aria-pressed:bg-[#ede9df] dark:border-[#334d42] dark:hover:bg-[#20342f] dark:aria-pressed:bg-[#283d36] ${color}`}>
                      {label} <span lang="en">({id[0].toUpperCase() + id.slice(1)})</span>
                      {id !== 'again' && <span className="ml-1 font-normal">{nextIntervalDays(id, stats)}일</span>}
                    </button>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
