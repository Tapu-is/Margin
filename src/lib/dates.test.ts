import { describe, expect, it } from 'vitest'
import {
  addDays,
  daysBetween,
  daysUntil,
  dueLabel,
  formatDate,
  isISODate,
  parseISODate,
  startOfWeekISO,
  toISODate,
  todayISO,
} from './dates'

describe('dates', () => {
  it('formats local dates without UTC drift', () => {
    expect(toISODate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
    expect(toISODate(new Date(2026, 11, 31, 0, 15))).toBe('2026-12-31')
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('parses ISO dates at local noon', () => {
    const parsed = parseISODate('2026-02-28')
    expect(parsed.getFullYear()).toBe(2026)
    expect(parsed.getMonth()).toBe(1)
    expect(parsed.getDate()).toBe(28)
    expect(parsed.getHours()).toBe(12)
  })

  it('validates ISO dates strictly', () => {
    expect(isISODate('2026-02-28')).toBe(true)
    expect(isISODate('2026-02-30')).toBe(false)
    expect(isISODate('28-02-2026')).toBe(false)
    expect(isISODate('')).toBe(false)
  })

  it('adds days across month, year and leap boundaries', () => {
    expect(addDays('2026-01-30', 3)).toBe('2026-02-02')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('not-a-date', 2)).toBe('not-a-date')
  })

  it('counts calendar days between dates', () => {
    expect(daysBetween('2026-03-01', '2026-03-08')).toBe(7)
    expect(daysBetween('2026-03-08', '2026-03-01')).toBe(-7)
    expect(daysBetween('2026-03-01', '2026-03-01')).toBe(0)
    expect(daysUntil('2026-03-11', '2026-03-01')).toBe(10)
  })

  it('finds the Monday that starts the week', () => {
    // 2026-03-01 is a Sunday, 2026-03-02 a Monday, 2026-03-04 a Wednesday.
    expect(startOfWeekISO('2026-03-01')).toBe('2026-02-23')
    expect(startOfWeekISO('2026-03-02')).toBe('2026-03-02')
    expect(startOfWeekISO('2026-03-04')).toBe('2026-03-02')
    expect(startOfWeekISO('2026-03-08')).toBe('2026-03-02')
  })

  it('describes due dates relative to today', () => {
    const today = '2026-03-10'
    expect(dueLabel(undefined, today)).toBe('Not scheduled')
    expect(dueLabel('2026-03-07', today)).toBe('Overdue by 3 days')
    expect(dueLabel('2026-03-09', today)).toBe('Overdue by 1 day')
    expect(dueLabel('2026-03-10', today)).toBe('Due today')
    expect(dueLabel('2026-03-11', today)).toBe('Due tomorrow')
    expect(dueLabel('2026-03-17', today)).toBe('Due in 7 days')
  })

  it('formats display dates and tolerates bad input', () => {
    expect(formatDate('2026-03-04', 'short')).toBe('4 Mar')
    expect(formatDate('2026-03-04', 'medium')).toContain('2026')
    expect(formatDate('bad')).toBe('—')
  })
})
