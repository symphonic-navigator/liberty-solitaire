import { useState, type ComponentType } from 'react'
import type { DealCode } from '../codes'
import { Dialog } from '../Dialog'
import type { Game, GameState } from '../game'
import type { GameId } from '../games/kind'
import type { Shown } from '../Key'
import type { Texts } from '../languages'
import type { Sounds } from '../sound/player'
import { Comfort } from './Comfort'
import { DealNumber } from './DealNumber'
import { KeepProgress } from './KeepProgress'
import { Main } from './Main'
import { SoundAndLanguage } from './SoundAndLanguage'
import { Statistics } from './Statistics'

export interface PageProps {
  game: Game
  state: GameState
  t: Texts
  sounds: Sounds
  language: string
  number: (n: number) => string
  symbols: Shown
  /** Plays one certain deal. */
  onPlay: (code: DealCode) => void
  /** Closes the whole menu. */
  onClose: () => void
  /** All pages behind the first one. */
  pages: readonly { readonly id: PageId; readonly title: string }[]
  /** The page that was open before. */
  from: PageId | null
}

/** The pages behind the menu, in the order of their buttons. Another one is one more line here. */
const PAGES = {
  statistics: { title: (t: Texts) => t.statistics, Page: Statistics, wide: true },
  comfort: { title: (t: Texts) => t.comfort, Page: Comfort },
  deal: { title: (t: Texts) => t.dealByNumber, Page: DealNumber },
  sound: { title: (t: Texts) => t.soundAndLanguage, Page: SoundAndLanguage },
  progress: { title: (t: Texts) => t.progress, Page: KeepProgress },
} satisfies Record<string, { title: (t: Texts) => string; Page: ComponentType<PageProps>; wide?: boolean }>
export type PageId = keyof typeof PAGES

interface Props extends Omit<PageProps, 'pages' | 'from'> {
  /** Level and odds of the running game, where the table has no room for them. */
  about?: string
  onNew: () => void
  onCalendar: () => void
  onChoose: (game: GameId) => void
}

export function Menu({ about, onNew, onCalendar, onChoose, ...rest }: Props) {
  const [page, setPage] = useState<PageId | null>(null)
  const [from, setFrom] = useState<PageId | null>(null)
  const { t, onClose } = rest
  const props: PageProps = { ...rest, from, pages: (Object.keys(PAGES) as PageId[]).map((id) => ({ id, title: PAGES[id].title(t) })) }
  const open = (next: PageId | null) => { setFrom(page); setPage(next) }

  // Each page is a dialog of its own, so that the focus goes into it.
  if (!page) return <Dialog key="main" title={t.menu} onClose={onClose}>{about && <p className="mb-4 text-gold">{about}</p>}<Main {...props} onPage={open} onNew={onNew} onCalendar={onCalendar} onChoose={onChoose} /></Dialog>
  const { title, Page }: { title: (t: Texts) => string; Page: ComponentType<PageProps> } = PAGES[page]
  return (
    <Dialog key={page} title={title(t)} onClose={() => open(null)} wide={'wide' in PAGES[page]}>
      <Page {...props} />
      <button className="button mt-6 w-full" onClick={() => open(null)}>{t.back}</button>
    </Dialog>
  )
}
