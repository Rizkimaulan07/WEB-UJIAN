import {
  AlertTriangle,
  LockKeyhole,
  Maximize2,
  ShieldAlert,
  Volume2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SupervisorUnlockForm } from '@/features/proctor/supervisor-unlock-form'
import type { ViolationType } from '@/types'
import { cn } from '@/lib/utils'

export interface ViolationOverlayState {
  label: string
  count: number
  locked: boolean
  type: ViolationType
}

interface ViolationOverlayProps {
  state: ViolationOverlayState
  maxViolations: number
  busy: boolean
  error: string
  onDismiss: () => void
  onUnlock: (pin: string) => Promise<string | null>
}

export function ViolationOverlay({
  state,
  maxViolations,
  busy,
  error,
  onDismiss,
  onUnlock,
}: ViolationOverlayProps) {
  const isLocked = state.locked

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="violation-title"
      className="fixed inset-0 z-[100] flex min-h-dvh items-center justify-center overflow-y-auto bg-[#1c0707] p-4 text-white sm:p-6"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-80"
        style={{
          background:
            'radial-gradient(90% 70% at 50% 0%, rgba(220, 38, 38, 0.25) 0%, transparent 60%), radial-gradient(60% 60% at 100% 100%, rgba(127, 29, 29, 0.3) 0%, transparent 70%)',
        }}
      />
      <div className="dotted-grid pointer-events-none absolute inset-0 opacity-[0.06]" />

      <div className="relative w-full max-w-md animate-fade-up py-8">
        <div className="flex flex-col items-center text-center">
          <span
            className={cn(
              'relative flex size-20 items-center justify-center rounded-3xl border border-red-400/20 bg-red-400/10 text-red-300',
              isLocked ? 'text-red-300' : 'animate-alarm',
            )}
          >
            {!isLocked && (
              <span className="absolute inset-0 animate-soft-ping rounded-3xl bg-red-400/10" />
            )}
            {isLocked ? (
              <LockKeyhole className="size-9" strokeWidth={1.7} />
            ) : (
              <ShieldAlert className="size-9" strokeWidth={1.7} />
            )}
          </span>

          <div className="mt-5 flex items-center justify-center gap-2">
            <span className="rounded-full border border-red-400/20 bg-red-400/10 px-2.5 py-1 text-[10px] font-bold tracking-[0.14em] text-red-200 uppercase">
              {isLocked ? 'Ujian terkunci' : 'Pelanggaran terdeteksi'}
            </span>
          </div>

          <h1
            id="violation-title"
            className="mt-4 text-balance text-[1.65rem] leading-tight font-bold tracking-[-0.03em]"
          >
            {isLocked
              ? 'Ujian dihentikan sementara'
              : 'Tetap fokus. Pelanggaranmu tercatat.'}
          </h1>

          <p className="mt-2.5 max-w-sm text-[13px] leading-relaxed text-white/55">
            {isLocked
              ? 'Batas pelanggaran telah tercapai. Panggil pengawas untuk membuka kunci ujian. Hitungan pelanggaran tetap tercatat.'
              : state.label}
          </p>
        </div>

        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-3 text-[11px]">
            <span className="font-semibold tracking-wide text-white/70 uppercase">
              Pelanggaran
            </span>
            <span
              className={cn(
                'font-mono font-bold',
                isLocked ? 'text-red-300' : 'text-amber-300',
              )}
            >
              {state.count} / {maxViolations}
            </span>
          </div>
          <div className="mt-2.5 flex gap-1.5">
            {Array.from({ length: maxViolations }).map((_, index) => (
              <span
                key={index}
                className={cn(
                  'h-1.5 flex-1 rounded-full',
                  index < state.count ? 'bg-red-400' : 'bg-white/10',
                )}
              />
            ))}
          </div>

          <div className="mt-4 flex items-start gap-2.5 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-white/40">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-300/70" />
            <span>
              Waktu ujian tetap berjalan. Alarm berbunyi selama peringatan ini
              terbuka.
            </span>
          </div>

          <div className="mt-3 flex items-start gap-2.5 text-[11px] leading-relaxed text-white/40">
            <Volume2 className="mt-0.5 size-3.5 shrink-0 text-red-300/70" />
            <span>
              Sirine memakai volume tetap aplikasi dan tidak bisa dibisukan dari
              halaman ini.
            </span>
          </div>
        </div>

        {isLocked ? (
          <div className="mt-5">
            <SupervisorUnlockForm onUnlock={onUnlock} busy={busy} />
          </div>
        ) : (
          <>
            {error && (
              <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-[11px] font-medium text-red-200">
                {error}
              </div>
            )}
            <Button
              size="lg"
              onClick={onDismiss}
              disabled={busy}
              className="mt-5 w-full bg-white text-[#34100d] hover:bg-white/90"
            >
              {state.type === 'fullscreen' ? (
                <>
                  <Maximize2 />
                  Aktifkan layar penuh & kembali
                </>
              ) : (
                <>
                  <ShieldAlert />
                  Kembali ke ujian
                </>
              )}
            </Button>
            <p className="mt-3 text-center text-[10px] text-white/30">
              Pastikan kamu sudah kembali ke halaman ini sebelum melanjutkan.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
