import type { GameId, Kind } from './kind'
import { freecellKind } from './freecell'
import { klondikeKind } from './klondike'
import { spiderKind } from './spider'

export const KINDS: readonly Kind[] = [klondikeKind, freecellKind, spiderKind]
export const isGame = (x: unknown): x is GameId => KINDS.some((kind) => kind.id === x)
export const kindOf = (id: GameId): Kind => KINDS.find((kind) => kind.id === id)!
