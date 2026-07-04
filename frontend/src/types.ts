export interface User {
  email: string
}

export interface Task {
  id: number
  title: string
  /** Calendar date as a "yyyy-MM-dd" string, or null when undated. Never an instant. */
  dueDate: string | null
  isCompleted: boolean
  /** ISO 8601 instant. */
  createdAt: string
}

export type TaskStatus = 'all' | 'active' | 'completed'
export type TaskSort = 'dueDate' | 'createdAt'
