import { useEffect } from 'react'

interface ToastProps {
  /** Identifies this toast in the parent's stack; passed back on dismiss. */
  id: number
  variant: 'error' | 'undo'
  message: string
  /** Stable across renders (the parent wraps it in useCallback) so the timer isn't reset. */
  onDismiss: (id: number) => void
  /** Present only for the undo variant. */
  onUndo?: () => void
}

const AUTO_DISMISS_MS = 5000

/**
 * A single toast: an error notice or an undo prompt after a delete. Each entry owns its
 * own 5s timer and dismisses itself by id. The timer is purely cosmetic — the delete is
 * already committed server-side (soft delete), so letting the toast expire simply hides
 * it; it does not "finalize" anything. The parent keys each toast by id, so every toast
 * gets an independent timer and one dismissing never disturbs the others.
 */
export function Toast({ id, variant, message, onDismiss, onUndo }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(id), AUTO_DISMISS_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [id, onDismiss])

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
          onClick={() => onDismiss(id)}
        >
          &times;
        </button>
      </div>
    </div>
  )
}
