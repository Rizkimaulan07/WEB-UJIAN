import { useEffect, useRef } from 'react'
import type { ViolationType } from '@/types'

export interface DetectedViolation {
  type: ViolationType
  label: string
}

interface AntiCheatOptions {
  active: boolean
  onViolation: (violation: DetectedViolation) => void
  onBlockedAction?: (message: string) => void
}

export function useAntiCheat({
  active,
  onViolation,
  onBlockedAction,
}: AntiCheatOptions) {
  const callbacks = useRef({ onViolation, onBlockedAction })

  useEffect(() => {
    callbacks.current = { onViolation, onBlockedAction }
  })

  useEffect(() => {
    if (!active) return

    let disposed = false
    let attached = false
    let lastFocusViolation = 0
    let lastBlockedNotice = 0
    let resizeTimer: number | null = null
    let initialSize = { width: window.innerWidth, height: window.innerHeight }

    const notifyBlocked = (message: string) => {
      const now = Date.now()
      if (now - lastBlockedNotice < 1200) return
      lastBlockedNotice = now
      callbacks.current.onBlockedAction?.(message)
    }

    const fire = (type: ViolationType, label: string) => {
      if (disposed) return

      if (type === 'visibility' || type === 'blur' || type === 'fullscreen') {
        const now = Date.now()
        // Satu kejadian fokus sering memicu beberapa event sekaligus.
        if (now - lastFocusViolation < 1800) return
        lastFocusViolation = now
      }

      callbacks.current.onViolation({ type, label })
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        fire('visibility', 'Berpindah tab atau meminimalkan jendela ujian')
      }
    }

    const handleBlur = () => {
      fire('blur', 'Jendela ujian kehilangan fokus')
    }

    const handleFullscreen = () => {
      if (!document.fullscreenElement) {
        fire('fullscreen', 'Keluar dari mode layar penuh')
      } else {
        initialSize = { width: window.innerWidth, height: window.innerHeight }
      }
    }

    const handleContextMenu = (event: Event) => {
      event.preventDefault()
      notifyBlocked('Klik kanan dinonaktifkan selama ujian.')
    }

    const handleCopy = (event: Event) => {
      event.preventDefault()
      notifyBlocked('Menyalin teks tidak diizinkan selama ujian.')
    }

    const handleCut = (event: Event) => {
      event.preventDefault()
      notifyBlocked('Memotong teks tidak diizinkan selama ujian.')
    }

    const handlePaste = (event: Event) => {
      event.preventDefault()
      notifyBlocked('Menempel teks tidak diizinkan selama ujian.')
    }

    const handleKeydown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      const modifier = event.ctrlKey || event.metaKey
      const isDevTools =
        event.key === 'F12' ||
        (modifier && event.shiftKey && ['i', 'j', 'c'].includes(key)) ||
        (modifier && ['u', 'p', 's'].includes(key))
      const isPrintScreen = event.key === 'PrintScreen'

      if (isDevTools || isPrintScreen) {
        event.preventDefault()
        event.stopPropagation()
        fire(
          'shortcut',
          isPrintScreen
            ? 'Percobaan mengambil tangkapan layar'
            : 'Percobaan membuka alat pengembang atau mencetak halaman',
        )
        notifyBlocked('Pintasan tersebut dinonaktifkan selama ujian.')
      }
    }

    const handleResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        if (!document.fullscreenElement) return
        const widthChange =
          Math.abs(window.innerWidth - initialSize.width) / initialSize.width
        const heightChange =
          Math.abs(window.innerHeight - initialSize.height) / initialSize.height

        if (widthChange > 0.3 || heightChange > 0.3) {
          fire('resize', 'Ukuran jendela ujian berubah secara drastis')
        }
      }, 800)
    }

    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches

    const attach = () => {
      if (disposed) return
      document.addEventListener('visibilitychange', handleVisibility)
      window.addEventListener('blur', handleBlur)
      document.addEventListener('fullscreenchange', handleFullscreen)
      document.addEventListener('contextmenu', handleContextMenu)
      document.addEventListener('copy', handleCopy)
      document.addEventListener('cut', handleCut)
      document.addEventListener('paste', handlePaste)
      window.addEventListener('keydown', handleKeydown, true)
      if (!isCoarsePointer) window.addEventListener('resize', handleResize)
      initialSize = { width: window.innerWidth, height: window.innerHeight }
      attached = true
    }

    // Beri jeda singkat agar event fokus dari transisi layar penuh tidak
    // langsung dihitung sebagai pelanggaran.
    const attachTimer = window.setTimeout(attach, 500)

    return () => {
      disposed = true
      window.clearTimeout(attachTimer)
      if (resizeTimer !== null) window.clearTimeout(resizeTimer)
      if (!attached) return
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('blur', handleBlur)
      document.removeEventListener('fullscreenchange', handleFullscreen)
      document.removeEventListener('contextmenu', handleContextMenu)
      document.removeEventListener('copy', handleCopy)
      document.removeEventListener('cut', handleCut)
      document.removeEventListener('paste', handlePaste)
      window.removeEventListener('keydown', handleKeydown, true)
      if (!isCoarsePointer) window.removeEventListener('resize', handleResize)
    }
  }, [active])
}
