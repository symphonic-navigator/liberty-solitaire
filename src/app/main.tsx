import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Game } from './game'
import { Jukebox } from './jukebox'
import './style.css'

const MOST_DEALS = 2 ** 32 - 1

const game = new Game({
  storage: { get: (key) => localStorage.getItem(key), set: (key, value) => localStorage.setItem(key, value) },
  nextDeal: () => (crypto.getRandomValues(new Uint32Array(1))[0]! % MOST_DEALS) + 1,
  now: () => Date.now(),
})

createRoot(document.getElementById('root')!).render(<App game={game} jukebox={new Jukebox()} />)
