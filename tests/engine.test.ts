import { describe, expect, it } from 'vitest'
import { randomSource, shuffle } from '../src/engine/random'
import { begin, canRedo, canUndo, play, redo, undo } from '../src/engine/session'
import { applySteps, invertSteps, type Step, type Table } from '../src/engine/table'

const card = (id: number, faceUp = false) => ({ id, house: 'sun' as const, value: id + 1, faceUp })
const table: Table = { a: [card(0), card(1), card(2), card(3)], b: [card(4, true)] }

describe('random', () => {
  it('means the same order forever', () => {
    const order = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], randomSource(12345))
    expect(order).toMatchInlineSnapshot(`
      [
        3,
        1,
        5,
        8,
        7,
        0,
        4,
        2,
        6,
        9,
      ]
    `)
  })
  it('keeps every item and differs between seeds', () => {
    const items = Array.from({ length: 52 }, (_, i) => i)
    const one = shuffle(items, randomSource(1))
    expect([...one].sort((a, b) => a - b)).toEqual(items)
    expect(one).not.toEqual(shuffle(items, randomSource(2)))
  })
  it('spreads evenly', () => {
    const hits = [0, 0, 0, 0]
    for (let seed = 1; seed <= 4000; seed++) hits[shuffle([0, 1, 2, 3], randomSource(seed)).indexOf(0)]!++
    for (const h of hits) expect(Math.abs(h - 1000)).toBeLessThan(120)
  })
})

describe('steps', () => {
  const cases: [string, Step[]][] = [
    ['move a run', [{ kind: 'move', from: 'a', to: 'b', count: 2 }]],
    ['move reversed and turned up', [{ kind: 'move', from: 'a', to: 'b', count: 3, reverse: true, turn: 'up' }]],
    ['move then turn', [{ kind: 'move', from: 'a', to: 'b', count: 1 }, { kind: 'turn', pile: 'a', face: 'up' }]],
  ]
  it.each(cases)('%s and back', (_, steps) => {
    const after = applySteps(table, steps)
    expect(after).not.toEqual(table)
    expect(applySteps(after, invertSteps(steps))).toEqual(table)
  })
  it('keeps the order of a run, or reverses it', () => {
    const ids = (t: Table) => t.b!.map((c) => c.id)
    expect(ids(applySteps(table, [{ kind: 'move', from: 'a', to: 'b', count: 2 }]))).toEqual([4, 2, 3])
    expect(ids(applySteps(table, [{ kind: 'move', from: 'a', to: 'b', count: 2, reverse: true }]))).toEqual([4, 3, 2])
  })
  it('refuses to take more than there is', () => {
    expect(() => applySteps(table, [{ kind: 'move', from: 'b', to: 'a', count: 2 }])).toThrow()
  })
})

describe('session', () => {
  const move = { from: 'a', to: 'b', count: 1 }
  const steps: Step[] = [{ kind: 'move', ...move }]
  it('undoes and redoes back to the same table', () => {
    const start = begin(table)
    const once = play(start, move, steps)
    const twice = play(once, move, steps)
    expect(undo(undo(twice)).table).toEqual(table)
    expect(redo(redo(undo(undo(twice)))).table).toEqual(twice.table)
    expect([canUndo(start), canRedo(start), canUndo(once), canRedo(undo(once))]).toEqual([false, false, true, true])
  })
  it('forgets the redo after a new move', () => {
    const s = play(undo(play(begin(table), move, steps)), move, steps)
    expect(canRedo(s)).toBe(false)
  })
  it('ignores undo and redo with nothing to do', () => {
    const start = begin(table)
    expect(undo(start)).toBe(start)
    expect(redo(start)).toBe(start)
  })
})
