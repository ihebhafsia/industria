import { createHash } from 'node:crypto'

function hashToUint32(input: string): number {
  const hash = createHash('sha256').update(input).digest()
  return hash.readUInt32LE(0)
}

export function deterministicNoise(seed: string, key: string): number {
  let value = hashToUint32(`${seed}:${key}`)
  value += 0x6d2b79f5
  value = Math.imul(value ^ (value >>> 15), value | 1)
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
  const normalized = ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  return normalized * 2 - 1
}

export function deterministicUuid(input: string): string {
  const bytes = createHash('sha256').update(input).digest().subarray(0, 16)
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
