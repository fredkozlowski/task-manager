import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'

interface AuthScreenProps {
  onLogin: (email: string, password: string) => Promise<void>
  onRegister: (email: string, password: string) => Promise<void>
}

type Mode = 'login' | 'register'

function errorMessage(err: unknown, mode: Mode): string {
  // Login: deliberately generic so the form is not an account-enumeration oracle
  // (decision log #9). Inputs are never cleared, so the user just corrects and retries.
  if (mode === 'login') {
    return err instanceof ApiError
      ? 'Invalid email or password.'
      : 'Something went wrong. Please try again.'
  }

  // Register: the duplicate-email message is unavoidable and accepted; surface the
  // server's validation/conflict message so the user knows what to fix.
  if (err instanceof ApiError) {
    const fieldMessages = Object.values(err.fieldErrors).flat()
    if (fieldMessages.length > 0) return fieldMessages.join(' ')
    if (err.status === 409) return 'That email is already registered.'
    if (err.title.length > 0) return err.title
  }
  return 'Something went wrong. Please try again.'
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
