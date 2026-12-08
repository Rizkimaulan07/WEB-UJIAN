import {
  createHash,
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'

export function createId(prefix = 'id') {
  return `${prefix}_${randomBytes(12).toString('hex')}`
}

export function createSessionToken() {
  return randomBytes(32).toString('hex')
}

export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = scryptSync(password, salt, 64).toString('hex')
  return { salt, hash }
}

export function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false
  const actual = Buffer.from(scryptSync(password, salt, 64).toString('hex'), 'hex')
  const expected = Buffer.from(expectedHash, 'hex')
  if (actual.length !== expected.length) return false
  return timingSafeEqual(actual, expected)
}

export function hashPin(pin, salt = randomBytes(16).toString('hex')) {
  return hashPassword(pin, salt)
}

export function verifyPin(pin, salt, expectedHash) {
  return verifyPassword(pin, salt, expectedHash)
}

export function hashFingerprint(value) {
  return createHash('sha256').update(value).digest('hex')
}

export function parseCookies(header = '') {
  const cookies = {}
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    const key = part.slice(0, index).trim()
    if (!key) continue
    cookies[key] = decodeURIComponent(part.slice(index + 1).trim())
  }
  return cookies
}

export function createRateLimiter({ limit, windowMs }) {
  const hits = new Map()
  let lastCleanup = Date.now()

  return function isAllowed(key) {
    const now = Date.now()
    if (now - lastCleanup > windowMs) {
      for (const [entryKey, timestamps] of hits) {
        const recent = timestamps.filter((time) => now - time < windowMs)
        if (recent.length === 0) hits.delete(entryKey)
        else hits.set(entryKey, recent)
      }
      lastCleanup = now
    }

    const timestamps = (hits.get(key) ?? []).filter((time) => now - time < windowMs)
    if (timestamps.length >= limit) {
      hits.set(key, timestamps)
      return false
    }

    timestamps.push(now)
    hits.set(key, timestamps)
    return true
  }
}

export function randomItemIndex(length) {
  if (length <= 1) return 0
  return randomInt(length)
}

export function shuffle(values) {
  const result = [...values]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomItemIndex(index + 1)
    const temporary = result[index]
    result[index] = result[swapIndex]
    result[swapIndex] = temporary
  }
  return result
}

export function constantTimeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left))
  const rightBuffer = Buffer.from(String(right))
  if (leftBuffer.length !== rightBuffer.length) {
    // Tetap jalankan perbandingan agar waktu respons tidak membocorkan panjang.
    timingSafeEqual(leftBuffer, Buffer.alloc(leftBuffer.length))
    return false
  }
  return timingSafeEqual(leftBuffer, rightBuffer)
}
