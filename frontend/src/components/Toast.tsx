import { useEffect } from 'react'

interface ToastProps {
  variant: 'error' | 'undo'
  message: string
  /** Must be referentially stable (the parent wraps it in useCallback). */
  onDismiss: () => void
  /** Present only for the undo variant. */
  onUndo?: () => void
}

const AUTO_DISMISS_MS = 5000

/**
 * Two variants: an error notice and an undo prompt after a delete. The 5s timer is
 * purely cosmetic — the delete is already committed server-side (soft delete), so
 * letting the toast expire simply hides it; it does not "finalize" anything. The
 * parent keys this component per toast, so a new toast remounts and restarts the timer.
 */
export function Toast({ variant, message, onDismiss, onUndo }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, AUTO_DISMISS_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [onDismiss])

  return (
    <div className={`toast toast-${variant}`} role="status" aria-live="polite">
      <span className="toast-message">{message}</span>
      <div className="toast-actions">
        {variant === 'undo' && onUndo !== undefined && (
          <button type="button" className="toast-button" onClick={onUndo}>
            Undo
          </button>
        )}
        <button
          type="button"
          className="toast-close"
          aria-label="Dismiss"
          onClick={onDismiss}
        >
          &times;
        </button>
      </div>
    </div>
  )
}
