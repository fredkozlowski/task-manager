import { useState } from 'react'
import type { Task } from '../types'
import { tasksApi } from '../api/client'
import { formatDueDate, isOverdue } from '../dates'
import { TaskEditForm } from './TaskEditForm'

interface TaskRowProps {
  task: Task
  /** Fires after a successful in-row mutation (toggle / edit) so the parent refetches. */
  onChanged: () => void
  /** Parent owns delete + the undo toast. */
  onDelete: (task: Task) => void
  /** Parent owns the error toast. */
  onError: (message: string) => void
}

export function TaskRow({ task, onChanged, onDelete, onError }: TaskRowProps) {
  const [editing, setEditing] = useState(false)
  const [toggling, setToggling] = useState(false)

  async function toggleCompleted() {
    setToggling(true)
    try {
      await tasksApi.update(task.id, {
        title: task.title,
        dueDate: task.dueDate,
        isCompleted: !task.isCompleted,
      })
      onChanged()
    } catch {
      onError('Could not update the task.')
    } finally {
      setToggling(false)
    }
  }

  if (editing) {
    // Fresh mount: TaskEditForm pre-populates from `task` via its useState initializers.
    return (
      <li className="task-row task-row-editing">
        <TaskEditForm
          task={task}
          onSaved={() => {
            setEditing(false)
            onChanged()
          }}
          onCancel={() => setEditing(false)}
          onMissing={() => {
            // The task was deleted elsewhere: leave edit mode, tell the user, refetch.
            setEditing(false)
            onError('This task no longer exists.')
            onChanged()
          }}
        />
      </li>
    )
  }

  const overdue = isOverdue(task.dueDate, task.isCompleted)

  return (
    <li className={`task-row${task.isCompleted ? ' task-row-completed' : ''}`}>
      <label className="task-check">
        <input
          type="checkbox"
          checked={task.isCompleted}
          disabled={toggling}
          onChange={() => void toggleCompleted()}
        />
        <span className="visually-hidden">
          Mark &quot;{task.title}&quot; as {task.isCompleted ? 'active' : 'complete'}
        </span>
      </label>

      <div className="task-main">
        <span className="task-title">{task.title}</span>
        {task.dueDate !== null && (
          <span className={`task-due${overdue ? ' task-due-overdue' : ''}`}>
            {overdue ? 'Overdue · ' : 'Due '}
            {formatDueDate(task.dueDate)}
          </span>
        )}
      </div>

      <div className="task-actions">
        <button type="button" className="button button-ghost" onClick={() => setEditing(true)}>
          Edit
        </button>
        <button type="button" className="button button-danger" onClick={() => onDelete(task)}>
          Delete
        </button>
      </div>
    </li>
  )
}
