export function toISODate(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function todayISO(): string {
  return toISODate()
}

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return new Date(Number.NaN)
  return new Date(year, month - 1, day, 12, 0, 0, 0)
}

export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = parseISODate(value)
  return !Number.isNaN(date.getTime()) && toISODate(date) === value
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso)
  if (Number.isNaN(date.getTime())) return iso
  date.setDate(date.getDate() + days)
  return toISODate(date)
}

/** Whole calendar days from `from` to `to`; positive means `to` is later. */
export function daysBetween(from: string, to: string): number {
  const a = parseISODate(from)
  const b = parseISODate(to)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0
  return Math.round((b.getTime() - a.getTime()) / 86_400_000)
}

/** ISO date for the Monday of the week containing `iso`. */
export function startOfWeekISO(iso: string = todayISO()): string {
  const date = parseISODate(iso)
  if (Number.isNaN(date.getTime())) return iso
  const day = date.getDay() // 0 = Sunday
  const offset = day === 0 ? -6 : 1 - day
  date.setDate(date.getDate() + offset)
  return toISODate(date)
}

const dateFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const dateYearFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const weekdayFormatter = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const longDateFormatter = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export function formatDate(iso: string, style: 'short' | 'medium' | 'long' | 'weekday' = 'medium'): string {
  const date = parseISODate(iso)
  if (Number.isNaN(date.getTime())) return '—'
  if (style === 'short') return dateFormatter.format(date)
  if (style === 'long') return longDateFormatter.format(date)
  if (style === 'weekday') return weekdayFormatter.format(date)
  return dateYearFormatter.format(date)
}

export function todayLong(): string {
  return longDateFormatter.format(new Date())
}

export function dueLabel(dueISO: string | undefined, today: string = todayISO()): string {
  if (!dueISO) return 'Not scheduled'
  const diff = daysBetween(today, dueISO)
  if (diff < -1) return `Overdue by ${Math.abs(diff)} days`
  if (diff === -1) return 'Overdue by 1 day'
  if (diff === 0) return 'Due today'
  if (diff === 1) return 'Due tomorrow'
  return `Due in ${diff} days`
}

export function daysUntil(targetISO: string, today: string = todayISO()): number {
  return daysBetween(today, targetISO)
}
