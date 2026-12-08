import { cn } from '@/lib/utils'

interface LogoMarkProps {
  size?: number
  className?: string
}

export function LogoMark({
  size = 40,
  className,
}: LogoMarkProps) {
  return (
    <img
      src="/images/logo-bppi.png"
      alt="Logo SMK BPPI Baleendah"
      width={size}
      height={size}
      loading="eager"
      decoding="async"
      className={cn(
        'shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]',
        className,
      )}
    />
  )
}

interface LogoProps {
  markSize?: number
  variant?: 'default' | 'light'
  className?: string
  wordmarkClassName?: string
}

export function Logo({
  markSize = 38,
  variant = 'default',
  className,
  wordmarkClassName,
}: LogoProps) {
  const isLight = variant === 'light'

  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={markSize} />
      <span className={cn('flex flex-col justify-center', wordmarkClassName)}>
        <span
          className={cn(
            'text-[15px] leading-none font-extrabold tracking-tight',
            isLight ? 'text-white' : 'text-foreground',
          )}
        >
          SMK BPPI
        </span>
        <span
          className={cn(
            'mt-1 text-[9px] leading-none font-semibold tracking-[0.22em] uppercase',
            isLight ? 'text-white/60' : 'text-muted-foreground',
          )}
        >
          Baleendah
        </span>
      </span>
    </span>
  )
}
