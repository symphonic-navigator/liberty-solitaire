import type { GameId, Kind } from './kind'
import { klondikeKind } from './klondike'

export const KINDS: readonly Kind[] = [klondikeKind]
export const isGame = (x: unknown): x is GameId => KINDS.some((kind) => kind.id === x)
export const kindOf = (id: GameId): Kind => KINDS.find((kind) => kind.id === id)!
