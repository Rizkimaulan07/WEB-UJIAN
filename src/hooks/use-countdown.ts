import { useEffect, useState } from 'react'
import { serverNow } from '@/lib/server-clock'

export function useCountdown(deadline: number) {
  const [now, setNow] = useState(() => serverNow())

  useEffect(() => {
    const interval = window.setInterval(() => setNow(serverNow()), 1000)
    return () => window.clearInterval(interval)
  }, [deadline])

  return Math.max(0, Math.ceil((deadline - now) / 1000))
}
