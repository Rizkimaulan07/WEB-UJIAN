import {
  Activity,
  LayoutDashboard,
  Settings2,
  ShieldCheck,
  Table2,
} from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { UserMenu } from '@/components/layout/user-menu'
import { Badge } from '@/components/ui/badge'
import { useAuthStore } from '@/store/auth-store'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/guru', label: 'Monitoring', icon: Activity, end: true },
  { to: '/guru/hasil', label: 'Rekap hasil', icon: Table2, end: false },
]

export function StaffLayout() {
  const user = useAuthStore((state) => state.user)
  const isAdmin = user?.role === 'admin'

  return (
    <div className="flex min-h-dvh flex-col bg-muted/15">
      <a
        href="#konten"
        className="sr-only z-[100] rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Lewati ke konten utama
      </a>

      <div className="h-1 bg-gradient-to-r from-primary via-brand to-brand-yellow" />

      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/guru"
              className="flex items-center rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label="SMK BPPI Baleendah — dasbor pengawas"
            >
              <Logo />
            </Link>
            <Badge
              variant="secondary"
              className="hidden gap-1.5 py-1 text-[9px] tracking-wide uppercase sm:inline-flex"
            >
              <ShieldCheck className="size-3" />
              {isAdmin ? 'Panel admin' : 'Ruang pengawas'}
            </Badge>
          </div>

          <div className="flex items-center gap-1">
            <ThemeToggle />
            <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" />
            <UserMenu />
          </div>
        </div>

        <nav
          aria-label="Navigasi pengawas"
          className="mx-auto flex w-full max-w-7xl gap-1 overflow-x-auto px-3 pb-2 sm:px-5"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )
              }
            >
              <item.icon className="size-3.5" />
              {item.label}
            </NavLink>
          ))}
          {isAdmin && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                cn(
                  'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )
              }
            >
              <Settings2 className="size-3.5" />
              Admin sistem
            </NavLink>
          )}
          <span className="ml-auto hidden items-center gap-1.5 self-center pr-2 text-[10px] text-muted-foreground md:flex">
            <LayoutDashboard className="size-3" />
            Data langsung dari server
          </span>
        </nav>
      </header>

      <main id="konten" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border/70 bg-background">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-4 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© 2026 SMK BPPI Baleendah. Sistem Ujian Berbasis Komputer.</p>
          <p>Fase 2 · Monitoring server · v0.3.0</p>
        </div>
      </footer>
    </div>
  )
}
