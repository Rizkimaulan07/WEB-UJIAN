import {
  BatteryCharging,
  BatteryMedium,
  CheckCircle2,
  CircleAlert,
  Loader2,
  Maximize2,
  Minimize2,
  MonitorCheck,
  RefreshCw,
  Server,
  ShieldCheck,
  Volume2,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useDeviceReadiness } from '@/hooks/use-device-readiness'
import { apiGet } from '@/lib/api'
import { testAlarm } from '@/lib/alarm'
import {
  enterFullscreen,
  exitFullscreen,
  fullscreenErrorMessage,
  isFullscreen,
  isFullscreenSupported,
} from '@/lib/fullscreen'
import { cn } from '@/lib/utils'
import type { HealthInfo } from '@/types'

type CheckState = 'idle' | 'checking' | 'ok' | 'error'

function toneClass(tone: 'success' | 'warning' | 'danger' | 'muted') {
  return {
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-destructive',
    muted: 'text-muted-foreground',
  }[tone]
}

function CheckRow({
  icon: Icon,
  label,
  detail,
  tone,
  badge,
  action,
}: {
  icon: LucideIcon
  label: string
  detail: string
  tone: 'success' | 'warning' | 'danger' | 'muted'
  badge: string
  action?: ReactNode
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/80 bg-card p-3">
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted/50',
          toneClass(tone),
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold">{label}</p>
        <p className="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">
          {detail}
        </p>
      </div>
      {action ?? (
        <span
          className={cn(
            'shrink-0 text-[10px] font-bold tracking-wide uppercase',
            toneClass(tone),
          )}
        >
          {badge}
        </span>
      )}
    </div>
  )
}

export function DeviceCheckDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { online, fullscreen, batteryLevel, batteryCharging, batterySupported } =
    useDeviceReadiness()
  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [healthState, setHealthState] = useState<CheckState>('idle')
  const [healthError, setHealthError] = useState('')
  const [latency, setLatency] = useState<number | null>(null)
  const [audioState, setAudioState] = useState<CheckState>('idle')
  const [fullscreenError, setFullscreenError] = useState('')
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setHealthState('checking')
    setHealthError('')
    const startedAt = performance.now()

    apiGet<HealthInfo>('/api/health')
      .then((data) => {
        if (cancelled) return
        setHealth(data)
        setLatency(Math.max(1, Math.round(performance.now() - startedAt)))
        setHealthState('ok')
      })
      .catch(() => {
        if (cancelled) return
        setHealth(null)
        setLatency(null)
        setHealthState('error')
        setHealthError('Server ujian tidak merespons. Hubungi pengawas.')
      })

    return () => {
      cancelled = true
    }
  }, [open, nonce])

  const batteryPercent =
    batteryLevel === null
      ? null
      : Math.max(0, Math.min(100, Math.round(batteryLevel * 100)))
  const lowBattery =
    batteryPercent !== null && batteryPercent <= 20 && !batteryCharging
  const fullscreenSupported = isFullscreenSupported()

  const testAudio = async () => {
    setAudioState('checking')
    const ok = await testAlarm(1000)
    setAudioState(ok ? 'ok' : 'error')
  }

  const toggleFullscreen = async () => {
    setFullscreenError('')
    try {
      if (isFullscreen()) await exitFullscreen()
      else await enterFullscreen()
    } catch (error) {
      setFullscreenError(fullscreenErrorMessage(error))
    }
  }

  const ready =
    online &&
    healthState === 'ok' &&
    fullscreenSupported &&
    !lowBattery

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <MonitorCheck className="size-4" />
            </span>
            Pemeriksaan perangkat
          </DialogTitle>
          <DialogDescription>
            Jalankan pemeriksaan singkat sebelum ujian. Kamu tetap bisa memulai
            meski ada peringatan, tetapi segera hubungi pengawas bila ada masalah.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <CheckRow
            icon={online ? Wifi : WifiOff}
            label="Koneksi internet"
            detail={
              online
                ? 'Perangkat terhubung ke jaringan.'
                : 'Sambungkan perangkat ke internet sebelum memulai.'
            }
            tone={online ? 'success' : 'danger'}
            badge={online ? 'Terhubung' : 'Terputus'}
          />

          <CheckRow
            icon={Server}
            label="Server ujian"
            detail={
              healthState === 'checking'
                ? 'Menghubungi server…'
                : healthState === 'ok'
                  ? `Server v${health?.version ?? '—'} merespons dalam ${latency ?? '—'} ms.`
                  : healthError || 'Belum diperiksa.'
            }
            tone={
              healthState === 'ok'
                ? 'success'
                : healthState === 'checking'
                  ? 'muted'
                  : healthState === 'error'
                    ? 'danger'
                    : 'muted'
            }
            badge={
              healthState === 'ok'
                ? 'Normal'
                : healthState === 'checking'
                  ? 'Memeriksa'
                  : 'Gagal'
            }
            action={
              healthState === 'error' ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setNonce((value) => value + 1)}
                >
                  <RefreshCw />
                  Coba lagi
                </Button>
              ) : undefined
            }
          />

          <CheckRow
            icon={fullscreen ? Minimize2 : Maximize2}
            label="Mode layar penuh"
            detail={
              !fullscreenSupported
                ? 'Browser ini tidak mendukung layar penuh. Gunakan Chrome atau Edge terbaru.'
                : fullscreen
                  ? 'Layar penuh aktif. Klik untuk keluar dari mode uji.'
                  : fullscreenError ||
                    'Layar penuh wajib aktif saat ujian dimulai.'
            }
            tone={
              !fullscreenSupported
                ? 'danger'
                : fullscreen
                  ? 'success'
                  : 'warning'
            }
            badge={fullscreen ? 'Aktif' : 'Siap'}
            action={
              fullscreenSupported ? (
                <Button size="sm" variant="outline" onClick={() => void toggleFullscreen()}>
                  {fullscreen ? 'Keluar' : 'Tes'}
                </Button>
              ) : undefined
            }
          />

          <CheckRow
            icon={batteryCharging ? BatteryCharging : BatteryMedium}
            label="Baterai"
            detail={
              !batterySupported
                ? 'Browser tidak menyediakan informasi baterai. Pastikan perangkat terisi daya.'
                : batteryPercent === null
                  ? 'Membaca status baterai…'
                  : `${batteryPercent}%${batteryCharging ? ' dan sedang mengisi daya' : ''}.`
            }
            tone={
              !batterySupported || batteryPercent === null
                ? 'muted'
                : lowBattery
                  ? 'warning'
                  : 'success'
            }
            badge={
              !batterySupported
                ? 'Tidak tersedia'
                : lowBattery
                  ? 'Lemah'
                  : 'Cukup'
            }
          />

          <CheckRow
            icon={Volume2}
            label="Suara alarm"
            detail={
              audioState === 'ok'
                ? 'Bunyi alarm berhasil diputar. Volume perangkat tetap perlu dicek.'
                : audioState === 'error'
                  ? 'Browser memblokir audio. Aktifkan suara perangkat lalu coba lagi.'
                  : 'Putar contoh singkat untuk memastikan speaker aktif.'
            }
            tone={
              audioState === 'ok'
                ? 'success'
                : audioState === 'error'
                  ? 'danger'
                  : 'muted'
            }
            badge={
              audioState === 'ok'
                ? 'Siap'
                : audioState === 'checking'
                  ? 'Memutar'
                  : 'Belum dites'
            }
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => void testAudio()}
                disabled={audioState === 'checking'}
              >
                {audioState === 'checking' ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Volume2 />
                )}
                Tes
              </Button>
            }
          />
        </div>

        {fullscreenError && (
          <p className="flex items-start gap-2 rounded-xl border border-warning/20 bg-warning/[0.06] p-2.5 text-[11px] leading-relaxed text-warning">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
            {fullscreenError}
          </p>
        )}

        <div
          className={cn(
            'flex items-start gap-2.5 rounded-xl border p-3 text-[11px] leading-relaxed',
            ready
              ? 'border-success/20 bg-success/[0.05] text-success'
              : 'border-warning/20 bg-warning/[0.05] text-warning',
          )}
          role="status"
          aria-live="polite"
        >
          {ready ? (
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
          )}
          <span>
            {ready
              ? 'Perangkat siap digunakan. Pastikan volume perangkat tidak dalam mode senyap.'
              : 'Ada pemeriksaan yang belum lolos. Perbaiki dulu bila memungkinkan, atau panggil pengawas.'}
          </span>
        </div>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>
            <CheckCircle2 />
            Selesai
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DeviceCheckButton({
  className,
}: {
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className={className}
        onClick={() => setOpen(true)}
      >
        <MonitorCheck />
        Periksa perangkat
      </Button>
      <DeviceCheckDialog open={open} onOpenChange={setOpen} />
    </>
  )
}
