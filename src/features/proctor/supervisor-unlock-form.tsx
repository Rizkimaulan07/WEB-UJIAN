import { KeyRound, Loader2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface SupervisorUnlockFormProps {
  onUnlock: (pin: string) => Promise<string | null>
  busy?: boolean
  tone?: 'dark' | 'light'
}

export function SupervisorUnlockForm({
  onUnlock,
  busy = false,
  tone = 'dark',
}: SupervisorUnlockFormProps) {
  const id = useId()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const isDark = tone === 'dark'
  const isBusy = busy || submitting

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isBusy) return
    setSubmitting(true)
    setError('')
    try {
      const message = await onUnlock(pin)
      if (message) setError(message)
    } catch {
      setError('Tidak dapat menghubungi server. Coba lagi.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-2.5 text-left">
      <div className="space-y-1.5">
        <Label
          htmlFor={id}
          className={cn(
            'text-[10px] font-bold tracking-[0.14em] uppercase',
            isDark ? 'text-white/60' : 'text-muted-foreground',
          )}
        >
          PIN pengawas
        </Label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <KeyRound
              className={cn(
                'pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2',
                isDark ? 'text-white/35' : 'text-muted-foreground',
              )}
            />
            <Input
              id={id}
              value={pin}
              onChange={(event) => {
                setPin(event.target.value.replace(/\D/g, '').slice(0, 8))
                setError('')
              }}
              placeholder="Masukkan PIN"
              inputMode="numeric"
              autoComplete="off"
              type="password"
              aria-invalid={Boolean(error)}
              className={cn(
                'h-10 pl-9 text-sm',
                isDark &&
                  'border-white/15 bg-white/[0.06] text-white placeholder:text-white/30 focus-visible:border-white/40 focus-visible:ring-white/10',
              )}
            />
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={isBusy || pin.length < 4}
            className={cn(
              'h-10 shrink-0',
              isDark && 'bg-white text-[#34100d] hover:bg-white/90',
            )}
          >
            {isBusy ? <Loader2 className="animate-spin" /> : 'Buka kunci'}
          </Button>
        </div>
      </div>
      {error && (
        <p
          className={cn(
            'text-[11px] font-medium',
            isDark ? 'text-red-200' : 'text-destructive',
          )}
        >
          {error}
        </p>
      )}
      <p
        className={cn(
          'text-[10px] leading-relaxed',
          isDark ? 'text-white/35' : 'text-muted-foreground',
        )}
      >
        PIN diverifikasi oleh server. Minta pengawas memasukkannya langsung, lalu
        lanjutkan ujian dengan fokus.
      </p>
    </form>
  )
}
