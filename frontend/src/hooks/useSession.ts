import { useCallback, useEffect, useState } from 'react'
import type { User } from '../types'
import { authApi, setUnauthorizedHandler } from '../api/client'

export interface Session {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

/**
 * Owns the authenticated user. GET /me on mount resolves the initial state
 * (loading -> user | null). Also registers the on-401 hook so an expired cookie
 * mid-session drops the app back to the auth screen instead of breaking silently.
 */
export function useSession(): Session {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
    })

    let active = true
    authApi
      .me()
      .then((restored) => {
        if (active) setUser(restored)
      })
      .catch(() => {
        // 401 (no session) or any failure: treat as logged out.
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  // The auth endpoints set the session cookie; we then read /me for the canonical
  // user shape. This keeps the client independent of whether login/register echo a
  // body, and stays consistent with the app's "server is the source of truth" stance.
  const login = useCallback(async (email: string, password: string) => {
    await authApi.login({ email, password })
    setUser(await authApi.me())
  }, [])

  const register = useCallback(async (email: string, password: string) => {
    await authApi.register({ email, password })
    setUser(await authApi.me())
  }, [])

  const logout = useCallback(async () => {
    await authApi.logout()
    setUser(null)
  }, [])

  return { user, loading, login, register, logout }
}
