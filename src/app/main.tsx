import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Cursor } from './cursor'
import { pickDeal } from './deals'
import { Game } from './game'
import { Jukebox } from './jukebox'
import './style.css'

/** From 0 up to, but never, 1. */
const chance = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32

const game = new Game({
  storage: { get: (key) => localStorage.getItem(key), set: (key, value) => localStorage.setItem(key, value) },
  nextDeal: (choice, seen) => pickDeal(choice, seen, chance),
  now: () => Date.now(),
}, false)

createRoot(document.getElementById('root')!).render(<App game={game} cursor={new Cursor(game)} jukebox={new Jukebox()} />)
