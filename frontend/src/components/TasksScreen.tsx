import { useCallback, useEffect, useRef, useState } from 'react'
import type { Task, TaskSort, TaskStatus, User } from '../types'
import { tasksApi } from '../api/client'
import { TaskForm } from './TaskForm'
import { TaskRow } from './TaskRow'
import { Toast } from './Toast'

interface TasksScreenProps {
  user: User
  onLogout: () => Promise<void>
}

type ToastPayload =
  | { variant: 'undo'; message: string; taskId: number }
  | { variant: 'error'; message: string }

type ToastState = ToastPayload & { id: number }

const STATUS_TABS: { value: TaskStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
]

const SORT_OPTIONS: { value: TaskSort; label: string }[] = [
  { value: 'dueDate', label: 'Due date' },
  { value: 'createdAt', label: 'Created' },
]

// At most this many toasts are visible at once; older ones drop off the top.
const MAX_TOASTS = 3

export function TasksScreen({ user, onLogout }: TasksScreenProps) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [status, setStatus] = useState<TaskStatus>('all')
  const [sort, setSort] = useState<TaskSort>('dueDate')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toasts, setToasts] = useState<ToastState[]>([])

  const toastId = useRef(0)
  const showToast = useCallback((payload: ToastPayload) => {
    toastId.current += 1
    const id = toastId.current
    // Append, then cap: multiple undo toasts coexist (deleting B during A's undo
    // window keeps both), but only the newest MAX_TOASTS stay visible.
    setToasts((current) => [...current, { ...payload, id }].slice(-MAX_TOASTS))
  }, [])
  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  // A monotonic sequence number guards against out-of-order responses: a slow list
  // fetch (e.g. an older filter/sort) must never overwrite a newer one's result.
  const loadSeq = useRef(0)

  // Server is the source of truth: every mutation is followed by a refetch, so the
  // active filter and sort can never drift out of sync with what is displayed.
  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    setLoading(true)
    setError(null)
    try {
      const data = await tasksApi.list(status, sort)
      if (seq !== loadSeq.current) return // a newer load started; ignore this result
      setTasks(data)
    } catch {
      if (seq !== loadSeq.current) return
      setError('We could not load your tasks. Please try again.')
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, [status, sort])

  useEffect(() => {
    void load()
  }, [load])

  const handleDelete = useCallback(
    async (task: Task) => {
      try {
        await tasksApi.remove(task.id)
        await load()
        showToast({ variant: 'undo', message: `Deleted "${task.title}"`, taskId: task.id })
      } catch {
        showToast({ variant: 'error', message: 'Could not delete the task.' })
      }
    },
    [load, showToast],
  )

  const handleUndo = useCallback(
    async (taskId: number, id: number) => {
      dismissToast(id)
      try {
        await tasksApi.restore(taskId)
        await load()
      } catch {
        showToast({ variant: 'error', message: 'Could not restore the task.' })
      }
    },
    [load, showToast, dismissToast],
  )

  const handleLogout = useCallback(() => {
    void onLogout()
  }, [onLogout])

  let content
  if (loading && tasks.length === 0) {
    content = (
      <div className="state state-loading">
        <div className="spinner" role="status" aria-label="Loading tasks" />
      </div>
    )
  } else if (error !== null) {
    content = (
      <div className="state state-error" role="alert">
        <p>{error}</p>
        <button type="button" className="button button-ghost" onClick={() => void load()}>
          Retry
        </button>
      </div>
    )
  } else if (tasks.length === 0) {
    content = (
      <div className="state state-empty">
        <p className="state-title">No tasks here yet.</p>
        <p className="state-hint">
          {status === 'all'
            ? 'Add your first task using the form above.'
            : 'Nothing matches this filter.'}
        </p>
      </div>
    )
  } else {
    content = (
      <ul className="task-list">
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            onChanged={() => void load()}
            onDelete={(target) => void handleDelete(target)}
            onError={(message) => showToast({ variant: 'error', message })}
          />
        ))}
      </ul>
    )
  }

  return (
    <div className="tasks">
      <header className="tasks-header">
        <h1 className="tasks-title">Task Manager</h1>
        <div className="tasks-user">
          <span className="tasks-email">{user.email}</span>
          <button type="button" className="button button-ghost" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      <main className="tasks-main">
        <TaskForm onCreated={() => void load()} />

        <div className="tasks-controls">
          <div className="tabs" role="tablist" aria-label="Filter tasks">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={status === tab.value}
                className={`tab${status === tab.value ? ' tab-active' : ''}`}
                onClick={() => setStatus(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="field field-inline">
            <label htmlFor="sort-select">Sort by</label>
            <select
              id="sort-select"
              value={sort}
              onChange={(event) => setSort(event.target.value as TaskSort)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {content}
      </main>

      {toasts.length > 0 && (
        <div className="toast-stack">
          {toasts.map((toast) => (
            <Toast
              key={toast.id}
              id={toast.id}
              variant={toast.variant}
              message={toast.message}
              onDismiss={dismissToast}
              onUndo={
                toast.variant === 'undo'
                  ? () => void handleUndo(toast.taskId, toast.id)
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}
