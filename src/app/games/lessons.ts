import type { Card, House, Move, Table } from '../../engine/table'
import type { Lesson } from './kind'

/** Cards as in "sun 8, star 7", lowest first. One with a "-" before it lies face down. */
function cardsOf(text: string, next: () => number): Card[] {
  if (!text) return []
  return text.split(', ').map((name) => {
    const [, hidden, house, value] = /^(-?)(\w+) (\d+)$/.exec(name)!
    return { id: next(), house: house as House, value: Number(value), faceUp: !hidden }
  })
}

const moveOf = (text: string): Move => {
  const [from, to, count = '1'] = text.split(' ')
  return { from: from!, to: to!, count: Number(count) }
}

/** `columns`: from left to right. `moves`: as in "column1 column2 3", the number of cards last. */
export function lesson(piles: readonly string[], columns: readonly string[], others: Readonly<Record<string, string>>, ...moves: string[]): Lesson {
  let id = 0
  const next = () => id++
  const table: Table = Object.fromEntries(piles.map((pile) => {
    const column = /^column(\d+)$/.exec(pile)
    return [pile, cardsOf((column ? columns[Number(column[1]) - 1] : others[pile]) ?? '', next)]
  }))
  return { table, moves: moves.map(moveOf) }
}

/** So many cards of one house going down from a value, as text. */
export const down = (house: House, from: number, to: number) =>
  Array.from({ length: from - to + 1 }, (_, i) => `${house} ${from - i}`).join(', ')
