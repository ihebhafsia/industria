import type { EnergyInterval } from '@industria/types'

export type EnergyBucketKind = 'QUARTER_HOUR' | 'HOUR' | 'DAY' | 'MONTH'

interface LocalParts {
  day: number
  hour: number
  minute: number
  month: number
  second: number
  year: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(timezone: string): Intl.DateTimeFormat {
  const existing = formatters.get(timezone)
  if (existing) return existing
  const created = new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    month: '2-digit',
    second: '2-digit',
    timeZone: timezone,
    year: 'numeric',
  })
  formatters.set(timezone, created)
  return created
}

export function zonedParts(at: Date, timezone: string): LocalParts {
  const values = Object.fromEntries(
    formatter(timezone)
      .formatToParts(at)
      .filter(({ type }) => type !== 'literal')
      .map(({ type, value }) => [type, Number(value)]),
  )
  return {
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    month: values.month ?? 1,
    second: values.second ?? 0,
    year: values.year ?? 1970,
  }
}

export function zonedDateTimeToUtc(parts: LocalParts, timezone: string): Date {
  const target = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  )
  let candidate = target
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const observed = zonedParts(new Date(candidate), timezone)
    const observedValue = Date.UTC(
      observed.year,
      observed.month - 1,
      observed.day,
      observed.hour,
      observed.minute,
      observed.second,
    )
    const difference = target - observedValue
    if (difference === 0) break
    candidate += difference
  }
  return new Date(candidate)
}

function shiftLocalDate(parts: LocalParts, days: number): LocalParts {
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days))
  return {
    day: shifted.getUTCDate(),
    hour: parts.hour,
    minute: parts.minute,
    month: shifted.getUTCMonth() + 1,
    second: parts.second,
    year: shifted.getUTCFullYear(),
  }
}

export function energyBucketBounds(
  at: Date,
  bucket: EnergyBucketKind,
  timezone: string,
): { end: Date; start: Date } {
  if (bucket === 'QUARTER_HOUR') {
    const start = new Date(at)
    start.setUTCSeconds(0, 0)
    start.setUTCMinutes(Math.floor(start.getUTCMinutes() / 15) * 15)
    return { end: new Date(start.getTime() + 15 * 60_000), start }
  }
  if (bucket === 'HOUR') {
    const start = new Date(at)
    start.setUTCMinutes(0, 0, 0)
    return { end: new Date(start.getTime() + 60 * 60_000), start }
  }

  const local = zonedParts(at, timezone)
  if (bucket === 'DAY') {
    const startParts = { ...local, hour: 0, minute: 0, second: 0 }
    return {
      end: zonedDateTimeToUtc(shiftLocalDate(startParts, 1), timezone),
      start: zonedDateTimeToUtc(startParts, timezone),
    }
  }
  const startParts = { ...local, day: 1, hour: 0, minute: 0, second: 0 }
  const nextMonth = new Date(Date.UTC(startParts.year, startParts.month, 1))
  return {
    end: zonedDateTimeToUtc(
      {
        day: 1,
        hour: 0,
        minute: 0,
        month: nextMonth.getUTCMonth() + 1,
        second: 0,
        year: nextMonth.getUTCFullYear(),
      },
      timezone,
    ),
    start: zonedDateTimeToUtc(startParts, timezone),
  }
}

export function intervalToBucket(interval: EnergyInterval): EnergyBucketKind {
  if (interval === '15m') return 'QUARTER_HOUR'
  if (interval === 'hour') return 'HOUR'
  if (interval === 'day') return 'DAY'
  return 'MONTH'
}

export function previousComparableDays(
  at: Date,
  timezone: string,
  count: number,
): { end: Date; start: Date }[] {
  const local = zonedParts(at, timezone)
  const startParts = { ...local, hour: 0, minute: 0, second: 0 }
  return Array.from({ length: count }, (_, index) => {
    const comparable = zonedDateTimeToUtc(shiftLocalDate(startParts, -7 * (index + 1)), timezone)
    return energyBucketBounds(comparable, 'DAY', timezone)
  })
}
