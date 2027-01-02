import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Cursor } from './cursor'
import { measure } from './deals/measure'
import { Game } from './game'
import { kindOf } from './games'
import { Jukebox } from './jukebox'
import { cuesOf } from './sound/cues'
import { Sounds } from './sound/player'
import './style.css'

/** From 0 up to, but never, 1. */
const chance = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32

const game = new Game({
  storage: { get: (key) => localStorage.getItem(key), set: (key, value) => localStorage.setItem(key, value) },
  nextDeal: (choice, seen) => kindOf(choice.game).pick(choice, seen, chance),
  now: () => Date.now(),
  measure,
}, false)

const jukebox = new Jukebox(chance)
const sounds = new Sounds(() => jukebox.shift)
let before = game.state
game.subscribe(() => {
  const cues = cuesOf(before, game.state)
  if (game.state.session !== before.session) sounds.stopDealing()
  before = game.state
  sounds.play(cues)
})

createRoot(document.getElementById('root')!).render(<App game={game} cursor={new Cursor(game)} jukebox={jukebox} sounds={sounds} />)
