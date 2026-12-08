import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex min-h-36 w-full resize-y rounded-xl border border-input bg-card px-4 py-3 text-sm leading-relaxed text-foreground shadow-xs transition-[border-color,box-shadow] outline-none',
        'placeholder:text-muted-foreground/75',
        'focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/12',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
