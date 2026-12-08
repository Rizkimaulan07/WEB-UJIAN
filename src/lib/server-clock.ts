let offsetMs = 0

/** Selisih jam server terhadap jam perangkat, diperbarui dari respons API. */
export function noteServerTime(serverTime: number) {
  if (!Number.isFinite(serverTime)) return
  offsetMs = serverTime - Date.now()
}

export function serverNow() {
  return Date.now() + offsetMs
}

export function serverOffset() {
  return offsetMs
}
