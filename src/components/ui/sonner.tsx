import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { useSettingsStore } from '@/store/settings-store'

function Toaster(props: ToasterProps) {
  const theme = useSettingsStore((state) => state.theme)

  return (
    <Sonner
      theme={theme}
      position="top-center"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            'font-sans !rounded-xl !border-border !bg-card !text-card-foreground !shadow-lg',
          description: '!text-muted-foreground',
          actionButton: '!bg-primary !text-primary-foreground',
          cancelButton: '!bg-muted !text-muted-foreground',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
