import { useEffect, useState } from 'react'
import { isFullscreen } from '@/lib/fullscreen'

type BatteryEvent = 'levelchange' | 'chargingchange'

interface BatteryStatus {
  level: number
  charging: boolean
  addEventListener: (type: BatteryEvent, listener: () => void) => void
  removeEventListener: (type: BatteryEvent, listener: () => void) => void
}

function getBatteryManager() {
  if (typeof navigator === 'undefined') return undefined
  return (
    navigator as unknown as {
      getBattery?: () => Promise<BatteryStatus>
    }
  ).getBattery
}

/**
 * Status perangkat yang benar-benar bisa dibaca browser.
 *
 * Catatan: `online` hanya menunjukkan ada/tidaknya jaringan pada perangkat,
 * bukan status server ujian. Pemeriksaan server tetap perlu backend.
 */
export function useDeviceReadiness() {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [fullscreen, setFullscreen] = useState(() => isFullscreen())
  const [batteryLevel, setBatteryLevel] = useState<number | null>(null)
  const [batteryCharging, setBatteryCharging] = useState(false)
  const [batterySupported, setBatterySupported] = useState(
    () => typeof navigator !== 'undefined' && Boolean(getBatteryManager()),
  )

  useEffect(() => {
    const handleOnline = () => setOnline(true)
    const handleOffline = () => setOnline(false)
    const handleFullscreen = () => setFullscreen(isFullscreen())

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('fullscreenchange', handleFullscreen)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('fullscreenchange', handleFullscreen)
    }
  }, [])

  useEffect(() => {
    const getBattery = getBatteryManager()
    if (!getBattery) return

    let cancelled = false
    let manager: BatteryStatus | undefined

    const update = () => {
      if (!manager || cancelled) return
      setBatteryLevel(manager.level)
      setBatteryCharging(manager.charging)
    }

    void getBattery
      .call(navigator)
      .then((battery) => {
        if (cancelled) return
        manager = battery
        setBatterySupported(true)
        update()
        manager.addEventListener('levelchange', update)
        manager.addEventListener('chargingchange', update)
      })
      .catch(() => {
        if (!cancelled) setBatterySupported(false)
      })

    return () => {
      cancelled = true
      if (manager) {
        manager.removeEventListener('levelchange', update)
        manager.removeEventListener('chargingchange', update)
      }
    }
  }, [])

  return {
    online,
    fullscreen,
    batteryLevel,
    batteryCharging,
    batterySupported,
  }
}
