/** A day by its date, as in "2027-01-02". It has no time and no time zone. */
export type Day = string

/** The day this game was born. */
export const FIRST_DAY: Day = '2027-01-01'
const LENGTH = 24 * 60 * 60 * 1000

const two = (n: number) => String(n).padStart(2, '0')
/** What the clock of this device says. */
export const dayOf = (date: Date): Day => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`

/** At noon in Greenwich, only for counting and for showing with that time zone. */
export const dateOf = (day: Day) => new Date(`${day}T12:00:00Z`)
const fromDate = (date: Date): Day => date.toISOString().slice(0, 10)

export function isDay(x: unknown): x is Day {
  if (typeof x !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(x)) return false
  const date = dateOf(x)
  return !Number.isNaN(date.getTime()) && fromDate(date) === x
}

/** How many days after the first. */
export const indexOf = (day: Day) => Math.round((dateOf(day).getTime() - dateOf(FIRST_DAY).getTime()) / LENGTH)
/** Every past day stays open, and days to come are still closed. */
export const isOpen = (day: Day, today: Day) => isDay(day) && day >= FIRST_DAY && day <= today

/** As in "2027-01". */
export type Month = string
export const monthOf = (day: Day): Month => day.slice(0, 7)
export function monthAfter(month: Month, by: number): Month {
  const date = dateOf(`${month}-01`)
  date.setUTCMonth(date.getUTCMonth() + by)
  return monthOf(fromDate(date))
}

/** The days of a month in weeks that begin on Monday. Null where a week reaches into another month. */
export function weeksOf(month: Month): (Day | null)[][] {
  const date = dateOf(`${month}-01`)
  const days: (Day | null)[] = Array.from({ length: (date.getUTCDay() + 6) % 7 }, () => null)
  for (; monthOf(fromDate(date)) === month; date.setUTCDate(date.getUTCDate() + 1)) days.push(fromDate(date))
  while (days.length % 7) days.push(null)
  return Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7))
}
