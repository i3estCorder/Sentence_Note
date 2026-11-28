export interface IndexPhrase {
  id: string
  phrase: string
  meaning?: string
}

export interface SentenceData {
  id: string
  text: string
  translation?: string
  notes?: string
  indexes: IndexPhrase[]
  isFavorite?: boolean
}

export type NavItemId = 'library' | 'sentences' | 'review' | 'favorites' | 'edit-index' | 'history' | 'about'

export interface NavItem {
  id: NavItemId
  label: string
  icon: string
  href?: string
}
