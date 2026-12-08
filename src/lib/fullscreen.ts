export function isFullscreenSupported() {
  if (typeof document === 'undefined') return false
  return Boolean(document.documentElement.requestFullscreen)
}

export function isFullscreen() {
  if (typeof document === 'undefined') return false
  return Boolean(document.fullscreenElement)
}

export async function enterFullscreen() {
  if (!isFullscreenSupported()) {
    throw new Error('Browser ini tidak mendukung mode layar penuh.')
  }

  if (!document.fullscreenElement) {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
  }
}

export async function exitFullscreen() {
  if (typeof document !== 'undefined' && document.fullscreenElement) {
    try {
      await document.exitFullscreen()
    } catch {
      // Beberapa browser menolak keluar dari layar penuh tanpa gestur.
    }
  }
}

export function fullscreenErrorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message
  return 'Mode layar penuh gagal diaktifkan. Coba lagi atau gunakan Chrome terbaru.'
}
