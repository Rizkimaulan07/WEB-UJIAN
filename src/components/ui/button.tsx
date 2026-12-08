import { Slot } from '@radix-ui/react-slot'
import type { ComponentProps } from 'react'
import {
  buttonVariants,
  type ButtonVariantProps,
} from '@/components/ui/button-variants'
import { cn } from '@/lib/utils'

type ButtonProps = ComponentProps<'button'> &
  ButtonVariantProps & {
    asChild?: boolean
  }

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : 'button'
  return (
    <Component
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}
