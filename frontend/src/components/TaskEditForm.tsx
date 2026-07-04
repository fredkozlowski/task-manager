import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Task } from '../types'
import { ApiError, apiErrorMessage, tasksApi } from '../api/client'

// Same guard as the add form: a due date must be a bare yyyy-MM-dd calendar date.
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

interface TaskEditFormProps {
  task: Task
  /** Called after a successful save so the parent can leave edit mode and refetch. */
  onSaved: () => void
  onCancel: () => void
  /** Called when the task no longer exists (404): the parent exits edit + surfaces a notice. */
  onMissing: () => void
}

/**
 * Because TaskRow mounts this fresh whenever editing begins (and unmounts it when
 * editing ends), the useState initializers below pre-populate from `task` by
 * construction — no effect syncing needed. Field state never leaves this component;
 * only the onSaved signal flows up.
 */
export function TaskEditForm({ task, onSaved, onCancel, onMissing }: TaskEditFormProps) {
  const [title, setTitle] = useState(task.title)
  const [dueDate, setDueDate] = useState(task.dueDate ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    const trimmed = title.trim()
    if (trimmed.length === 0) {
      setError('Title is required.')
      return
    }

    if (dueDate !== '' && !ISO_DATE.test(dueDate)) {
      setError('Enter the date as YYYY-MM-DD.')
      return
    }

    setError(null)
    setSaving(true)
    try {
      await tasksApi.update(task.id, {
        title: trimmed,
        dueDate: dueDate === '' ? null : dueDate,
        isCompleted: task.isCompleted,
      })
      onSaved()
    } catch (err) {
      // The task was deleted out from under this edit: don't render "Not Found" in the
      // form — hand off to the parent to exit edit mode and surface a clear notice.
      if (err instanceof ApiError && err.status === 404) {
        onMissing()
        return
      }
      setError(apiErrorMessage(err, 'Could not save changes. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void save()
  }

  return (
    <form className="task-edit" onSubmit={handleSubmit} noValidate>
      <div className="task-edit-row">
        <div className="field field-grow">
          <label htmlFor={`edit-title-${task.id}`}>Task</label>
          <input
            id={`edit-title-${task.id}`}
            type="text"
            maxLength={200}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            autoFocus
          />
        </div>

        <div className="field">
          <label htmlFor={`edit-due-${task.id}`}>Due date</label>
          <input
            id={`edit-due-${task.id}`}
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </div>
      </div>

      {error !== null && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="task-edit-actions">
        <button type="submit" className="button button-primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="button button-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
