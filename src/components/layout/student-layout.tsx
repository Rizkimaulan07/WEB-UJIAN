import { Link, Outlet } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { UserMenu } from '@/components/layout/user-menu'
import { Badge } from '@/components/ui/badge'

export function StudentLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#konten"
        className="sr-only z-[100] rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Lewati ke konten utama
      </a>

      <div className="h-1 bg-gradient-to-r from-primary via-brand to-brand-yellow" />

      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to="/ujian"
            className="flex items-center rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            aria-label="SMK BPPI Baleendah — halaman utama ujian"
          >
            <Logo />
          </Link>

          <div className="flex items-center gap-1">
            <Badge
              variant="secondary"
              className="mr-1 hidden gap-1.5 py-1 text-[10px] tracking-wide uppercase md:inline-flex"
            >
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-50" />
                <span className="relative inline-flex size-1.5 rounded-full bg-primary" />
              </span>
              Ruang ujian
            </Badge>
            <ThemeToggle />
            <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" />
            <UserMenu />
          </div>
        </div>
      </header>

      <main id="konten" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border/70 bg-background">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© 2026 SMK BPPI Baleendah. Sistem Ujian Berbasis Komputer.</p>
          <p className="flex items-center gap-2">
            <span>Fase 2 · Sesi terhubung server</span>
            <span className="hidden size-1 rounded-full bg-border sm:block" />
            <span className="hidden sm:block">v0.3.0</span>
          </p>
        </div>
      </footer>
    </div>
  )
}
