import { create } from 'zustand'
import { apiGet, apiPost } from '@/lib/api'
import { useExamStore } from '@/store/exam-store'
import type { AuthUser } from '@/types'

type AuthStatus = 'loading' | 'authenticated' | 'guest'

interface AuthState {
  user: AuthUser | null
  status: AuthStatus
  hydrationError: string | null
  hydrate: () => Promise<void>
  login: (username: string, password: string) => Promise<AuthUser>
  logout: () => Promise<void>
}

let hydrationPromise: Promise<void> | null = null

if (typeof window !== 'undefined') {
  // Data autentikasi fase 1 disimpan di perangkat; sekarang cookie server
  // menjadi sumber kebenaran, jadi cache lama tidak dipakai lagi.
  window.localStorage.removeItem('bppi-auth')
}

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  status: 'loading',
  hydrationError: null,
  hydrate: () => {
    if (!hydrationPromise) {
      hydrationPromise = (async () => {
        try {
          const data = await apiGet<{ user: AuthUser }>('/api/auth/me')
          set({ user: data.user, status: 'authenticated', hydrationError: null })
          void useExamStore.getState().flush()
        } catch {
          set({
            user: null,
            status: 'guest',
            hydrationError: null,
          })
        }
      })()
    }
    return hydrationPromise
  },
  login: async (username, password) => {
    const data = await apiPost<{ user: AuthUser }>('/api/auth/login', {
      username,
      password,
    })
    hydrationPromise = Promise.resolve()
    set({ user: data.user, status: 'authenticated', hydrationError: null })
    void useExamStore.getState().flush()
    return data.user
  },
  logout: async () => {
    try {
      await apiPost('/api/auth/logout')
    } catch {
      // Cookie tetap dihapus di server saat sesi berikutnya; UI tetap keluar.
    }
    set({ user: null, status: 'guest', hydrationError: null })
    useExamStore.getState().clearCache()
  },
}))

export function roleHome(role: AuthUser['role']) {
  if (role === 'guru') return '/guru'
  if (role === 'admin') return '/admin'
  return '/ujian'
}
