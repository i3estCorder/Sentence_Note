import { localDate, type AnkiCardStats, type AnkiRating } from './vault'

export function nextIntervalDays(rating: AnkiRating, stats: AnkiCardStats) {
  switch (rating) {
    case 'again':
      return 0
    case 'hard':
      return stats.reps === 0 ? 1 : Math.max(1, Math.round(stats.interval * 1.2))
    case 'good':
      if (stats.reps === 0) return 1
      if (stats.reps === 1) return 3
      return Math.max(1, Math.round(stats.interval * stats.easeFactor))
    case 'easy':
      return stats.reps === 0 ? 4 : Math.max(1, Math.round(stats.interval * stats.easeFactor * 1.3))
  }
}

export function newCardStats(id: string, today = localDate()): AnkiCardStats {
  return { id, reps: 0, interval: 0, easeFactor: 2.5, dueDate: today, state: 'new', lapses: 0 }
}

export function rateCard(rating: AnkiRating, stats: AnkiCardStats, now = new Date()): AnkiCardStats {
  const interval = nextIntervalDays(rating, stats)
  const due = new Date(now)
  due.setDate(due.getDate() + interval)
  const easeAdjustment = { again: -0.2, hard: -0.15, good: 0, easy: 0.15 }[rating]
  const missed = rating === 'again'

  return {
    id: stats.id,
    reps: missed ? 0 : stats.reps + 1,
    interval,
    easeFactor: rating === 'good' ? stats.easeFactor : Math.max(1.3, Number((stats.easeFactor + easeAdjustment).toFixed(2))),
    dueDate: localDate(due),
    state: missed ? 'learning' : 'review',
    lapses: stats.lapses + Number(missed),
    lastReviewed: localDate(now),
  }
}
