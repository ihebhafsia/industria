import type { InspectionFrequencyUnit } from '@prisma/client'

export type InspectionDeadlineCategory = 'SAFE' | 'WARNING' | 'DUE_SOON' | 'OVERDUE'

interface LocalDateTime {
  day: number
  hour: number
  millisecond: number
  minute: number
  month: number
  second: number
  year: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const existing = formatters.get(timeZone)
  if (existing) return existing
  const formatter = new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    month: '2-digit',
    second: '2-digit',
    timeZone,
    year: 'numeric',
  })
  formatters.set(timeZone, formatter)
  return formatter
}

function localParts(instant: Date, timeZone: string): LocalDateTime {
  const values = Object.fromEntries(
    formatterFor(timeZone)
      .formatToParts(instant)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  )
  return {
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    millisecond: instant.getUTCMilliseconds(),
    minute: values.minute ?? 0,
    month: values.month ?? 1,
    second: values.second ?? 0,
    year: values.year ?? 1970,
  }
}

function utcEpoch(parts: LocalDateTime): number {
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    parts.millisecond,
  )
}

function fromLocalParts(parts: LocalDateTime, timeZone: string): Date {
  const desired = utcEpoch(parts)
  let candidate = desired
  for (let iteration = 0; iteration < 4; iteration += 1) {
    const observed = utcEpoch(localParts(new Date(candidate), timeZone))
    const delta = desired - observed
    candidate += delta
    if (delta === 0) break
  }
  return new Date(candidate)
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function validateInspectionTimeZone(timeZone: string): void {
  formatterFor(timeZone).format(new Date(0))
}

export function calculateNextInspectionDue({
  basis,
  frequencyUnit,
  frequencyValue,
  timeZone,
}: {
  basis: Date
  frequencyUnit: InspectionFrequencyUnit
  frequencyValue: number
  timeZone: string
}): Date {
  validateInspectionTimeZone(timeZone)
  const parts = localParts(basis, timeZone)
  if (frequencyUnit === 'DAY') {
    const date = new Date(utcEpoch(parts))
    date.setUTCDate(date.getUTCDate() + frequencyValue)
    return fromLocalParts(
      {
        ...parts,
        day: date.getUTCDate(),
        month: date.getUTCMonth() + 1,
        year: date.getUTCFullYear(),
      },
      timeZone,
    )
  }

  const monthDelta = frequencyUnit === 'YEAR' ? frequencyValue * 12 : frequencyValue
  const absoluteMonth = parts.year * 12 + parts.month - 1 + monthDelta
  const year = Math.floor(absoluteMonth / 12)
  const month = (absoluteMonth % 12) + 1
  return fromLocalParts(
    { ...parts, day: Math.min(parts.day, daysInMonth(year, month)), month, year },
    timeZone,
  )
}

export function inspectionDaysRemaining(dueAt: Date, now: Date, timeZone: string): number {
  validateInspectionTimeZone(timeZone)
  const due = localParts(dueAt, timeZone)
  const current = localParts(now, timeZone)
  const dueDate = Date.UTC(due.year, due.month - 1, due.day)
  const currentDate = Date.UTC(current.year, current.month - 1, current.day)
  return Math.round((dueDate - currentDate) / 86_400_000)
}

export function deriveInspectionDeadline({
  dueAt,
  dueSoonDays,
  now,
  timeZone,
  warningDays,
}: {
  dueAt: Date
  dueSoonDays: number
  now: Date
  timeZone: string
  warningDays: number
}): { category: InspectionDeadlineCategory; daysRemaining: number } {
  const daysRemaining = inspectionDaysRemaining(dueAt, now, timeZone)
  const category =
    daysRemaining < 0
      ? 'OVERDUE'
      : daysRemaining <= dueSoonDays
        ? 'DUE_SOON'
        : daysRemaining <= warningDays
          ? 'WARNING'
          : 'SAFE'
  return { category, daysRemaining }
}
