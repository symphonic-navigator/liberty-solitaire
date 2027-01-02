import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = resolve(import.meta.dirname, '../src')
const allowed: Record<string, string[]> = {
  engine: ['engine'],
  'rules/klondike': ['engine', 'rules/klondike'],
  'art/art-deco': ['art/art-deco'],
  'rules/freecell': ['engine', 'rules/freecell'],
  'rules/spider': ['engine', 'rules/spider'],
  'rules/pyramid': ['engine', 'rules/pyramid'],
  'rules/tripeaks': ['engine', 'rules/tripeaks'],
  solver: ['engine', 'rules/klondike', 'rules/freecell', 'rules/spider', 'rules/pyramid', 'rules/tripeaks', 'solver'],
}
const partOf = (file: string) => Object.keys(allowed).find((part) => file.startsWith(part + '/')) ?? 'app'

describe('parts only know what they may know', () => {
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))
  it.each(files.filter((f) => partOf(f) !== 'app'))('%s', (file) => {
    const text = readFileSync(join(src, file), 'utf8')
    for (const [, target] of text.matchAll(/from '([^']+)'/g)) {
      expect(target, 'no packages outside the app').toMatch(/^\./)
      expect(allowed[partOf(file)]).toContain(partOf(relative(src, resolve(src, file, '..', target!))))
    }
  })
  it('the engine never mentions Klondike', () => {
    for (const f of files.filter((f) => f.startsWith('engine/')))
      expect(readFileSync(join(src, f), 'utf8')).not.toMatch(/klondike|stock|waste|foundation/i)
  })
})
