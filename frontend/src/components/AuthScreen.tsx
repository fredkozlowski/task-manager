import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, apiErrorMessage } from '../api/client'

interface AuthScreenProps {
  onLogin: (email: string, password: string) => Promise<void>
  onRegister: (email: string, password: string) => Promise<void>
}

type Mode = 'login' | 'register'

function errorMessage(err: unknown, mode: Mode): string {
  const generic = 'Something went wrong. Please try again.'

  // Login: only a genuine 401 is "wrong credentials". Anything else (network, 5xx,
  // malformed response) is a real fault and must not masquerade as a bad password.
  // The message stays generic either way so the form is not an account-enumeration
  // oracle (decision log #9); inputs are never cleared.
  if (mode === 'login') {
    return err instanceof ApiError && err.status === 401
      ? 'Invalid email or password.'
      : generic
  }

  // Register: the duplicate-email conflict is unavoidable and accepted; surface it
  // explicitly, otherwise fall back to the shared field-error/title flattening.
  if (err instanceof ApiError && err.status === 409) {
    return 'That email is already registered.'
  }
  return apiErrorMessage(err, generic)
}

export function AuthScreen({ onLogin, onRegister }: AuthScreenProps) {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit() {
    setError(null)
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await onLogin(email, password)
      } else {
        await onRegister(email, password)
      }
      // On success the app unmounts this screen; inputs go with it.
    } catch (err) {
      // Failure: keep email + password exactly as typed, show one inline message.
      setError(errorMessage(err, mode))
    } finally {
      setSubmitting(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void submit()
  }

  function switchMode() {
    setMode((current) => (current === 'login' ? 'register' : 'login'))
    setError(null)
  }

  const isLogin = mode === 'login'

  return (
    <main className="auth">
      <div className="auth-card">
        <h1 className="auth-title">Task Manager</h1>
        <p className="auth-subtitle">
          {isLogin ? 'Sign in to your tasks.' : 'Create an account to get started.'}
        </p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          {error !== null && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="button button-primary" disabled={submitting}>
            {submitting ? 'Please wait…' : isLogin ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch">
          {isLogin ? "Don't have an account?" : 'Already have an account?'}{' '}
          <button type="button" className="link-button" onClick={switchMode}>
            {isLogin ? 'Register' : 'Sign in'}
          </button>
        </p>
      </div>
    </main>
  )
}
