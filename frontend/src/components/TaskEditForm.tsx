import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Task } from '../types'
import { ApiError, tasksApi } from '../api/client'

interface TaskEditFormProps {
  task: Task
  /** Called after a successful save so the parent can leave edit mode and refetch. */
  onSaved: () => void
  onCancel: () => void
}

/**
 * Because TaskRow mounts this fresh whenever editing begins (and unmounts it when
 * editing ends), the useState initializers below pre-populate from `task` by
 * construction — no effect syncing needed. Field state never leaves this component;
 * only the onSaved signal flows up.
 */
export function TaskEditForm({ task, onSaved, onCancel }: TaskEditFormProps) {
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
      if (err instanceof ApiError) {
        const fieldMessages = Object.values(err.fieldErrors).flat()
        setError(fieldMessages.length > 0 ? fieldMessages.join(' ') : err.title)
      } else {
        setError('Could not save changes. Please try again.')
      }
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
