import { Loader2 } from 'lucide-react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LogoMark } from '@/components/brand/logo'
import { roleHome, useAuthStore } from '@/store/auth-store'

function SessionLoader({ label }: { label: string }) {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4"
      role="status"
      aria-live="polite"
    >
      <LogoMark size={48} />
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {label}
      </div>
    </div>
  )
}

export function RootRedirect() {
  const user = useAuthStore((state) => state.user)
  const status = useAuthStore((state) => state.status)

  if (status === 'loading') return <SessionLoader label="Memeriksa sesi…" />
  return <Navigate to={user ? roleHome(user.role) : '/login'} replace />
}

export function GuestOnly() {
  const user = useAuthStore((state) => state.user)
  const status = useAuthStore((state) => state.status)

  if (status === 'loading') return <SessionLoader label="Memeriksa sesi…" />
  if (user) return <Navigate to={roleHome(user.role)} replace />
  return <Outlet />
}

export function RequireStudent() {
  const user = useAuthStore((state) => state.user)
  const status = useAuthStore((state) => state.status)
  const location = useLocation()

  if (status === 'loading') return <SessionLoader label="Memuat ruang ujian…" />
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (user.role !== 'siswa') {
    return <Navigate to={roleHome(user.role)} replace />
  }
  return <Outlet />
}

export function RequireStaff() {
  const user = useAuthStore((state) => state.user)
  const status = useAuthStore((state) => state.status)
  const location = useLocation()

  if (status === 'loading') return <SessionLoader label="Memuat dasbor…" />
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (user.role !== 'guru' && user.role !== 'admin') {
    return <Navigate to={roleHome(user.role)} replace />
  }
  return <Outlet />
}

export function RequireAdmin() {
  const user = useAuthStore((state) => state.user)
  const status = useAuthStore((state) => state.status)
  const location = useLocation()

  if (status === 'loading') return <SessionLoader label="Memuat panel admin…" />
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (user.role !== 'admin') {
    return <Navigate to={roleHome(user.role)} replace />
  }
  return <Outlet />
}
