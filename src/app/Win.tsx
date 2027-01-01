import type { Game, GameState } from './game'
import { say, type Texts } from './languages'
import { pointsFor } from './record'

interface Props { game: Game; state: GameState; t: Texts; language: string }

export function Win({ game, state, t, language }: Props) {
  return (
    <div className="fixed inset-0 z-2500 grid place-items-center">
      <div className="framed px-12 py-9 text-center" role="alertdialog" aria-label={t.wonTitle}>
        <h2 className="font-title text-5xl text-gold">{t.wonTitle}</h2>
        <p className="mt-3">{t.wonText}</p>
        <p className="my-4 font-title text-3xl text-gold">+{say(t.points, { points: pointsFor(state.draw).toLocaleString(language) })}</p>
        <button className="button chosen" autoFocus onClick={() => game.newDeal()}>{t.newGame}</button>
      </div>
    </div>
  )
}
