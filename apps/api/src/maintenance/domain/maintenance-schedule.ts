import type { CalendarIntervalUnit } from '@prisma/client'

export type MaintenanceTiming = 'NOT_DUE' | 'DUE_SOON' | 'OVERDUE' | 'MANUAL'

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

function asUtcEpoch(parts: LocalDateTime): number {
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
  const desired = asUtcEpoch(parts)
  let candidate = desired

  // Intl exposes zone conversion but not its inverse. Iterating the observed wall-clock delta
  // converges for normal instants and across ordinary offset changes without a runtime dependency.
  for (let iteration = 0; iteration < 4; iteration += 1) {
    const observed = asUtcEpoch(localParts(new Date(candidate), timeZone))
    const delta = desired - observed
    candidate += delta
    if (delta === 0) break
  }

  return new Date(candidate)
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function addCalendarInterval(
  parts: LocalDateTime,
  intervalValue: number,
  intervalUnit: CalendarIntervalUnit,
): LocalDateTime {
  if (intervalUnit === 'DAY' || intervalUnit === 'WEEK') {
    const date = new Date(asUtcEpoch(parts))
    date.setUTCDate(date.getUTCDate() + intervalValue * (intervalUnit === 'WEEK' ? 7 : 1))
    return {
      ...parts,
      day: date.getUTCDate(),
      month: date.getUTCMonth() + 1,
      year: date.getUTCFullYear(),
    }
  }

  if (intervalUnit === 'YEAR') {
    const year = parts.year + intervalValue
    return { ...parts, day: Math.min(parts.day, daysInMonth(year, parts.month)), year }
  }

  const absoluteMonth = parts.year * 12 + (parts.month - 1) + intervalValue
  const year = Math.floor(absoluteMonth / 12)
  const month = (((absoluteMonth % 12) + 12) % 12) + 1
  return { ...parts, day: Math.min(parts.day, daysInMonth(year, month)), month, year }
}

export function validateTimeZone(timeZone: string): void {
  formatterFor(timeZone).format(new Date(0))
}

export function calendarYearInTimeZone(instant: Date, timeZone: string): number {
  validateTimeZone(timeZone)
  return localParts(instant, timeZone).year
}

export function calendarMonthRange(
  instant: Date,
  timeZone: string,
): { endExclusive: Date; start: Date } {
  validateTimeZone(timeZone)
  const current = localParts(instant, timeZone)
  const startParts: LocalDateTime = {
    day: 1,
    hour: 0,
    millisecond: 0,
    minute: 0,
    month: current.month,
    second: 0,
    year: current.year,
  }
  const endParts = addCalendarInterval(startParts, 1, 'MONTH')
  return {
    endExclusive: fromLocalParts(endParts, timeZone),
    start: fromLocalParts(startParts, timeZone),
  }
}

export function calculateNextCalendarDue({
  basis,
  intervalUnit,
  intervalValue,
  timeZone,
}: {
  basis: Date
  intervalUnit: CalendarIntervalUnit
  intervalValue: number
  timeZone: string
}): Date {
  validateTimeZone(timeZone)
  return fromLocalParts(
    addCalendarInterval(localParts(basis, timeZone), intervalValue, intervalUnit),
    timeZone,
  )
}

export function calculateNextRuntimeDue(
  currentRuntimeHours: number,
  intervalHours: number,
): number {
  return Number((currentRuntimeHours + intervalHours).toFixed(2))
}

export function classifyCalendarTiming(
  nextDueAt: Date,
  leadTimeDays: number,
  now: Date,
): MaintenanceTiming {
  if (nextDueAt.getTime() <= now.getTime()) return 'OVERDUE'
  const dueSoonAt = nextDueAt.getTime() - leadTimeDays * 86_400_000
  return now.getTime() >= dueSoonAt ? 'DUE_SOON' : 'NOT_DUE'
}

export function classifyRuntimeTiming(
  currentRuntimeHours: number,
  nextDueRuntimeHours: number,
  leadHours: number,
): MaintenanceTiming {
  if (currentRuntimeHours >= nextDueRuntimeHours) return 'OVERDUE'
  return currentRuntimeHours >= nextDueRuntimeHours - leadHours ? 'DUE_SOON' : 'NOT_DUE'
}
