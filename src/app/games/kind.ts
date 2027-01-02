import type { House, Move, Step, Table } from '../../engine/table'
import type { Choice, Dealt, Level } from '../deals/list'

export const GAME_IDS = ['klondike', 'freecell', 'spider', 'pyramid', 'tripeaks'] as const
export type GameId = (typeof GAME_IDS)[number]

/** Where the piles lie. Everything above the columns is the upper row. */
export interface Board {
  /** How many cards fit side by side. */
  readonly across: number
  readonly columns: readonly string[]
  /** Where the towers stand when the game is won. */
  readonly homes: readonly string[]
  /** The place of each pile in the upper row, counted in cards from the left. */
  readonly upper: Readonly<Record<string, number>>
  /** The same for a left-handed player: the towers on the left, all else on the right. */
  readonly upperLeftHanded: Readonly<Record<string, number>>
  /** The cards of the stock stick out to the left, because it lies at the right edge. */
  readonly stockToLeft?: boolean
  /** The pile whose last cards lie fanned out: three, if nothing else is said. */
  readonly fanned?: string
  readonly fans?: number
  /**
   * Columns that lie at places of their own, as in a pyramid. `x`: counted in cards from the left. `steps`: rows that lie half
   * covered above it. `below`: whole rows above it. Later ones lie on top.
   */
  readonly seats?: Readonly<Record<string, { readonly x: number; readonly steps: number; readonly below?: number }>>
  readonly seatsLeftHanded?: Board['seats']
  /** Where the towers lift off after a win, if that isn't from `homes`. */
  readonly pads?: readonly string[]
  /** Cards cleared together stand up as one tower and lift off. */
  readonly liftsOff?: boolean
  /** The numbers of Pilot, Navigator and Architect stand on their cards, because they count. */
  readonly numbers?: boolean
  /** So many cards of the stock are dealt at once, and it shows how many times that can still be done. */
  readonly stockBy?: number
}

const mirrored = new WeakMap<Board, Board>()
/** The board as this player wants it. */
export function handed(board: Board, leftHanded: boolean): Board {
  if (!leftHanded) return board
  let other = mirrored.get(board)
  if (!other) mirrored.set(board, (other = { ...board, upper: board.upperLeftHanded, seats: board.seatsLeftHanded ?? board.seats, stockToLeft: true }))
  return other
}

export type Answer = 'yes' | 'no' | 'unknown'
export type Win = { readonly answer: 'yes'; readonly moves: readonly Move[] } | { readonly answer: 'no' | 'unknown' }
type Search<Result> = Generator<void, Result>

/** One small table of a tutorial. Only its moves can be made, one after the other. What it says is with the languages. */
export interface Lesson {
  readonly table: Table
  readonly moves: readonly Move[]
}

/** All that the app has to know of one game. A mode is what the player can choose, such as how many cards are drawn. */
export interface Kind {
  readonly id: GameId
  /** The same in every language. */
  readonly name: string
  /** Of the rules: raised when old saves would play out differently. */
  readonly version: number
  readonly board: Board
  /** The first is for new players. */
  readonly modes: readonly number[]
  /** Whether deals that can't be won are mixed in. */
  readonly risky: boolean
  /** Cards are cleared away, not built up. Then a click chooses a card, and does at once what leaves no choice. */
  readonly clears?: boolean

  deal(deal: number, mode: number): Table
  steps(table: Table, move: Move, mode: number): Step[] | null
  legalMoves(table: Table, mode: number): Move[]
  isWon(table: Table): boolean
  /** How much is done of a part of the way, which challenges ask for. What the number stands for is up to the game. */
  part(table: Table, n: number): { readonly done: number; readonly all: number }
  /** Whether a player can take these many cards from the top in the hand. Whether they may land is for the rules. */
  canTake(table: Table, pile: string, count: number): boolean
  /** The one thing a click on the stock can mean. */
  stockMove(table: Table, mode: number): Move | null
  /** How often the stock can still be turned over. Without this, always. */
  turnsLeft?(table: Table): number
  /** What a double click means. */
  quickMove(table: Table, pile: string, count: number, mode: number): Move | null
  /** The order in which places are offered to a card: lower first, and the nearest of the same rank. */
  rank(table: Table, move: Move): number
  /** The rest of the game, when no decision is left in it. */
  finish(table: Table, mode: number): Move[] | null
  /** Only brings up other cards, so that a way through the game goes on after it. */
  isPass(move: Move): boolean
  /** The towers that lift off after a win, from left to right. */
  towers(table: Table): readonly House[]

  /** The best move by rules of thumb, at once. `played`: the moves so far. */
  suggest(table: Table, mode: number, played: readonly Move[]): Move | null
  /** When nothing is suggested: a way on, as moves. */
  searchWay(table: Table, mode: number, limit: number): Search<readonly Move[] | null>
  /** What is left to advise when there is no such way. */
  otherwise(table: Table, mode: number): Move | null
  /** "no" means that the game is lost. */
  searchWayOn(table: Table, mode: number, limit: number): Search<{ readonly answer: Answer }>
  searchWin(table: Table, mode: number, limit: number): Search<Win>

  /** How many times the points of a level a win brings. */
  factor(mode: number): number
  pick(choice: Choice, seen: ReadonlySet<number>, chance: () => number): Dealt
  /** One deal in so many can't be won. Null if every deal can be. */
  oddsOf(mode: number, level: Level): number | null
  verdictOf(deal: number, mode: number): 'yes' | 'no' | null
  levelOf(deal: number, mode: number): Level
  /** What a deal of each mode is called when it is passed on, before the dash. Never change one: links would mean other deals. */
  readonly codes: Readonly<Record<number, string>>
  readonly lessons: readonly Lesson[]
}
