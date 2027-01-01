import type { Card } from '../../engine/table'
import de from './de'
import en, { type Texts } from './en'
import es from './es'
import fr from './fr'
import it from './it'

export type { Texts } from './en'

export const texts = { en, de, fr, es, it }
export type Language = keyof typeof texts
export const LANGUAGES = Object.keys(texts) as Language[]
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano',
}

export const isLanguage = (x: unknown): x is Language => LANGUAGES.includes(x as Language)

/** The first of the system's languages that we have, or English. */
export const pickLanguage = (wanted: readonly string[]): Language =>
  wanted.map((tag) => tag.toLowerCase().split('-')[0]).find(isLanguage) ?? 'en'

export const say = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (hole, name: string) => String(values[name] ?? hole))

export function cardName(t: Texts, { house, value }: Pick<Card, 'house' | 'value'>): string {
  const figure = [t.figures.pilot, t.figures.navigator, t.figures.architect][value - 11]
  return say(t.card, { house: t.houses[house], value: figure ?? value })
}
