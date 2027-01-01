import { describe, expect, it } from 'vitest'
import { LANGUAGES, pickLanguage, say, texts } from '../src/app/languages'

const flat = (o: object, at = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v as object, `${at}${k}.`) : [[at + k, v as string]]))
const english = flat(texts.en)
const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort()

describe.each(LANGUAGES)('%s', (language) => {
  const own = new Map(flat(texts[language]))
  it('has every text, with the same placeholders', () => {
    expect([...own.keys()].sort()).toEqual(english.map(([k]) => k).sort())
    for (const [key, text] of english) {
      expect(own.get(key)!.trim(), key).not.toBe('')
      expect(holes(own.get(key)!), key).toEqual(holes(text))
    }
  })
  it('keeps the letters on the cards', () => {
    const { pilot, navigator, architect } = texts[language].figures
    expect([pilot[0], navigator[0], architect[0]]).toEqual(['P', 'N', 'A'])
  })
})

it('picks the first language we have, else English', () => {
  expect(pickLanguage(['pt-BR', 'es-MX', 'de'])).toBe('es')
  expect(pickLanguage(['de-AT'])).toBe('de')
  expect(pickLanguage(['ja'])).toBe('en')
  expect(pickLanguage([])).toBe('en')
})
it('fills placeholders', () => expect(say('{a} of {b}', { a: 1, b: 'x' })).toBe('1 of x'))
