import { describe, expect, it } from 'vitest'
import { Controllers, type Pad } from '../src/app/controllers'

const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)'
const SONY = '054c-0ce6-DualSense Wireless Controller'
const pad = (index: number, id = XBOX, down: number[] = [], axes = [0, 0], mapping = 'standard'): Pad => ({
  index, id, mapping, connected: true, axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })),
})
/** Feeds frames, 20 ms apart, and collects what comes out. */
function feed(controllers: Controllers, frames: (Pad | null)[][], from = 0) {
  return frames.flatMap((pads, i) => controllers.read(pads, from + i * 20))
}
const ready = (...pads: Pad[]) => {
  const controllers = new Controllers()
  controllers.read(pads, -20)
  return controllers
}

describe('controllers', () => {
  it('turn each button into its command, once per press', () => {
    const wanted = [[0, 'press'], [1, 'back'], [2, 'draw'], [3, 'hint'], [4, 'undo'], [5, 'redo'], [9, 'menu'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']] as const
    for (const [button, command] of wanted)
      expect(feed(ready(pad(0)), [[pad(0, XBOX, [button])], [pad(0, XBOX, [button])], [pad(0)]])).toEqual([command])
  })
  it('are found behind empty places and behind a ghost at index 0', () => {
    const ghost = pad(0, 'Keychron Link', [], [0, 0], '')
    const controllers = ready(ghost, pad(2, SONY))
    expect(feed(controllers, [[ghost, null, pad(2, SONY, [0])]])).toEqual(['press'])
    expect(controllers.symbols).toBe('playstation')
  })
  it('ignore a button that was down from the start, until it was let go', () => {
    const controllers = new Controllers()
    expect(feed(controllers, [[pad(0, XBOX, [0, 15])], [pad(0, XBOX, [0, 15])]])).toEqual([])
    expect(feed(controllers, [[pad(0)], [pad(0, XBOX, [0])]], 40)).toEqual(['press'])
  })
  it('ignore a stick that hangs at its end from the start', () => {
    const ghost = () => pad(0, 'ghost', [], [-1, -1], '')
    expect(feed(new Controllers(), Array.from({ length: 50 }, () => [ghost()]))).toEqual([])
  })
  it('take the stick from half its way on, by its stronger direction', () => {
    expect(feed(ready(pad(0)), [[pad(0, XBOX, [], [0.4, 0.3])]])).toEqual([])
    expect(feed(ready(pad(0)), [[pad(0, XBOX, [], [0.7, -0.5])]])).toEqual(['right'])
    expect(feed(ready(pad(0)), [[pad(0, XBOX, [], [0.5, -0.9])]])).toEqual(['up'])
  })
  it('do not stutter when the stick trembles at the threshold', () => {
    const frames = [0.6, 0.48, 0.55, 0.46, 0.6].map((x) => [pad(0, XBOX, [], [x, 0])])
    expect(feed(ready(pad(0)), frames)).toEqual(['right'])
  })
  it('do not jump to and fro on the diagonal', () => {
    const frames = [[0.7, 0.65], [0.66, 0.7], [0.7, 0.66]].map((axes) => [pad(0, XBOX, [], axes)])
    expect(feed(ready(pad(0)), frames)).toEqual(['right'])
  })
  it('listen to the stick of a standard controller rather than to another', () => {
    const odd = (x: number) => pad(0, 'odd', [], [x, 0], '')
    expect(feed(ready(odd(0), pad(1)), [[odd(1), pad(1)]])).toEqual([])
    expect(feed(ready(odd(0)), [[odd(1)]])).toEqual(['right'])
  })
  it('repeat a held direction, but no button', () => {
    const second = Array.from({ length: 50 }, () => [pad(0, XBOX, [0, 15])])
    const commands = feed(ready(pad(0)), second)
    expect(commands.filter((c) => c === 'press')).toHaveLength(1)
    const steps = commands.filter((c) => c === 'right').length
    expect(steps).toBeGreaterThan(4)
    expect(steps).toBeLessThan(9)
  })
  it('catch up with one step, not many, after the page was asleep', () => {
    const controllers = ready(pad(0))
    feed(controllers, [[pad(0, XBOX, [15])]])
    expect(controllers.read([pad(0, XBOX, [15])], 60_000)).toEqual(['right'])
  })
  it('finish only after View was held for half a second', () => {
    const hold = (frames: number) => Array.from({ length: frames }, () => [pad(0, XBOX, [8])])
    expect(feed(ready(pad(0)), [...hold(10), [pad(0)]])).toEqual(['holdFinish', 'letGo'])
    expect(feed(ready(pad(0)), hold(60))).toEqual(['holdFinish', 'finish'])
  })
  it('merge: two that press the same button press it once', () => {
    expect(feed(ready(pad(0), pad(1)), [[pad(0, XBOX, [0]), pad(1, XBOX, [0])]])).toEqual(['press'])
  })
  it('let go of everything when unplugged', () => {
    const controllers = ready(pad(0))
    expect(feed(controllers, [[pad(0, XBOX, [8])], [null], [null]])).toEqual(['holdFinish', 'letGo'])
    expect(controllers.symbols).toBeNull()
  })
  it('say "other" for a button without a command, which still skips the launch', () => {
    expect(feed(ready(pad(0)), [[pad(0, XBOX, [7])]])).toEqual(['other'])
  })
})

describe('symbols', () => {
  it('prefer a standard controller until one is used, then follow it', () => {
    const ghost = (down: number[] = []) => pad(0, 'Keychron Link', down, [0, 0], '')
    const controllers = ready(ghost(), pad(1, SONY))
    expect(controllers.symbols).toBe('playstation')
    controllers.read([ghost(), pad(1, SONY), pad(2, XBOX)], 0)
    controllers.read([ghost(), pad(1, SONY), pad(2, XBOX, [1])], 20)
    expect(controllers.symbols).toBe('xbox')
  })
  it.each([
    [SONY, 'playstation'], ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'playstation'], ['Sony Interactive Entertainment DualSense', 'playstation'],
    ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'nintendo'], ['057e-2009-Nintendo Switch Pro Controller', 'nintendo'],
    [XBOX, 'xbox'], ['8BitDo something', 'xbox'], ['1234-054c-odd product number', 'xbox'],
  ])('%s: %s', (id, symbols) => expect(ready(pad(0, id)).symbols).toBe(symbols))
})
