import { useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { StaffLayout } from '@/components/layout/staff-layout'
import { StudentLayout } from '@/components/layout/student-layout'
import { AdminPage } from '@/features/admin/admin-page'
import { LoginPage } from '@/features/auth/login-page'
import { ExamFinishedPage } from '@/features/exam/exam-finished-page'
import { ExamListPage } from '@/features/exam/exam-list-page'
import { ExamPage } from '@/features/exam/exam-page'
import { ExamStartPage } from '@/features/exam/exam-start-page'
import { NotFoundPage } from '@/features/shared/not-found-page'
import { StaffDashboardPage } from '@/features/staff/staff-dashboard-page'
import { StaffResultsPage } from '@/features/staff/staff-results-page'
import {
  GuestOnly,
  RequireAdmin,
  RequireStaff,
  RequireStudent,
  RootRedirect,
} from '@/routes/guards'
import { useAuthStore } from '@/store/auth-store'
import { useExamStore } from '@/store/exam-store'
import { useSettingsStore } from '@/store/settings-store'

function AppBoot() {
  const hydrate = useAuthStore((state) => state.hydrate)
  const status = useAuthStore((state) => state.status)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  useEffect(() => {
    if (status === 'authenticated') {
      void useExamStore.getState().flush()
    }
  }, [status])

  useEffect(() => {
    const handleOnline = () => {
      void useExamStore.getState().flush()
    }

    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [])

  return null
}

function ThemeSync() {
  const theme = useSettingsStore((state) => state.theme)

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme
  }, [theme])

  return null
}

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [pathname])

  return null
}

export default function App() {
  return (
    <>
      <ThemeSync />
      <BrowserRouter>
        <AppBoot />
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<RootRedirect />} />

          <Route element={<GuestOnly />}>
            <Route path="login" element={<LoginPage />} />
          </Route>

          <Route element={<RequireStudent />}>
            <Route element={<StudentLayout />}>
              <Route path="ujian" element={<ExamListPage />} />
              <Route path="ujian/:examId/mulai" element={<ExamStartPage />} />
              <Route path="ujian/:examId/selesai" element={<ExamFinishedPage />} />
            </Route>
            <Route path="ujian/:examId/kerjakan" element={<ExamPage />} />
          </Route>

          <Route element={<RequireStaff />}>
            <Route element={<StaffLayout />}>
              <Route path="guru" element={<StaffDashboardPage />} />
              <Route path="guru/hasil" element={<StaffResultsPage />} />
            </Route>
          </Route>

          <Route element={<RequireAdmin />}>
            <Route element={<StaffLayout />}>
              <Route path="admin" element={<AdminPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
      <Toaster />
    </>
  )
}
