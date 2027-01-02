import type { GameId, Kind } from './kind'
import { freecellKind } from './freecell'
import { klondikeKind } from './klondike'
import { pyramidKind } from './pyramid'
import { spiderKind } from './spider'
import { tripeaksKind } from './tripeaks'

export const KINDS: readonly Kind[] = [klondikeKind, freecellKind, spiderKind, pyramidKind, tripeaksKind]
export const isGame = (x: unknown): x is GameId => KINDS.some((kind) => kind.id === x)
export const kindOf = (id: GameId): Kind => KINDS.find((kind) => kind.id === id)!
