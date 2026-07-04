import { useState } from 'react'
import type { FormEvent } from 'react'
import { apiErrorMessage, tasksApi } from '../api/client'

// A due date must be a bare calendar date (yyyy-MM-dd). The native date input yields
// this shape, but guard against a manually-typed/malformed value before submit.
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

interface TaskFormProps {
  /** Called after a successful create so the parent can refetch the list. */
  onCreated: () => void
}

export function TaskForm({ onCreated }: TaskFormProps) {
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit() {
    const trimmed = title.trim()
    if (trimmed.length === 0) {
      // Reject empty/whitespace titles up front, keeping whatever was typed.
      setError('Title is required.')
      return
    }

    if (dueDate !== '' && !ISO_DATE.test(dueDate)) {
      setError('Enter the date as YYYY-MM-DD.')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      await tasksApi.create({ title: trimmed, dueDate: dueDate === '' ? null : dueDate })
      // Success: clear the form for the next task.
      setTitle('')
      setDueDate('')
      onCreated()
    } catch (err) {
      // Server-side rejection: keep the input, show the message.
      setError(apiErrorMessage(err, 'Could not add the task. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void submit()
  }

  return (
    <form className="task-form" onSubmit={handleSubmit} noValidate>
      <div className="task-form-row">
        <div className="field field-grow">
          <label htmlFor="new-task-title">Task</label>
          <input
            id="new-task-title"
            type="text"
            placeholder="What needs doing?"
            maxLength={200}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="new-task-due">Due date</label>
          <input
            id="new-task-due"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </div>

        <button type="submit" className="button button-primary" disabled={submitting}>
          {submitting ? 'Adding…' : 'Add task'}
        </button>
      </div>

      {error !== null && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
