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

  // login/register both return the authenticated UserResponse, so set the user
  // straight from the POST body — no second /me round-trip (and a failed login/register
  // rejects here, so its error is never mislabeled as a failed session restore).
  const login = useCallback(async (email: string, password: string) => {
    setUser(await authApi.login({ email, password }))
  }, [])

  const register = useCallback(async (email: string, password: string) => {
    setUser(await authApi.register({ email, password }))
  }, [])

  const logout = useCallback(async () => {
    // Always drop the local session, even if the server call fails: the user must
    // never be trapped signed-in. The cookie simply expires server-side.
    try {
      await authApi.logout()
    } finally {
      setUser(null)
    }
  }, [])

  return { user, loading, login, register, logout }
}
