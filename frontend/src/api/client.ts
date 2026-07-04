import type { Task, TaskSort, TaskStatus, User } from '../types'

/**
 * A parsed RFC 7807 ProblemDetails / ValidationProblemDetails error. Every failed
 * request rejects with one of these so callers have a single shape to inspect.
 */
export class ApiError extends Error {
  readonly status: number
  readonly title: string
  /** Server-side validation errors keyed by field name (from ValidationProblemDetails). */
  readonly fieldErrors: Record<string, string[]>

  constructor(status: number, title: string, fieldErrors: Record<string, string[]>) {
    super(title)
    this.name = 'ApiError'
    this.status = status
    this.title = title
    this.fieldErrors = fieldErrors
  }
}

// The on-401 hook. When any request comes back 401 (e.g. the 7-day cookie expired
// mid-session) we flip the session to logged-out rather than breaking silently.
// useSession registers the real handler on mount.
type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler = () => {
  /* no-op until useSession registers one */
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler): void {
  onUnauthorized = handler
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function toApiError(res: Response): Promise<ApiError> {
  let title = res.statusText || 'Request failed'
  const fieldErrors: Record<string, string[]> = {}

  try {
    const body = (await res.json()) as unknown
    if (isRecord(body)) {
      if (typeof body.title === 'string' && body.title.length > 0) {
        title = body.title
      }
      const errors = body.errors
      if (isRecord(errors)) {
        for (const [field, messages] of Object.entries(errors)) {
          if (Array.isArray(messages)) {
            const strings = messages.filter((m): m is string => typeof m === 'string')
            if (strings.length > 0) fieldErrors[field] = strings
          }
        }
      }
    }
  } catch {
    // Non-JSON body — fall back to the status text captured above.
  }

  return new ApiError(res.status, title, fieldErrors)
}

/**
 * The single fetch wrapper. Sends/receives JSON, relies on the same-origin session
 * cookie (Vite proxies /api), parses ProblemDetails on failure, and fires the on-401
 * hook. Resolves to `T` on success (or `undefined` for empty 204 responses).
 */
export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  if (res.status === 401) {
    onUnauthorized()
  }

  if (!res.ok) {
    throw await toApiError(res)
  }

  if (res.status === 204) {
    return undefined as T
  }

  const text = await res.text()
  return (text.length > 0 ? JSON.parse(text) : undefined) as T
}

export interface CredentialsInput {
  email: string
  password: string
}

export interface TaskInput {
  title: string
  dueDate: string | null
}

export const authApi = {
  /** Session restore. Rejects with a 401 ApiError when there is no valid session. */
  me: () => request<User>('/api/auth/me'),
  login: (credentials: CredentialsInput) =>
    request<User>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),
  register: (credentials: CredentialsInput) =>
    request<User>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
}

export const tasksApi = {
  list: (status: TaskStatus, sort: TaskSort) => {
    const query = new URLSearchParams({ status, sort })
    return request<Task[]>(`/api/tasks?${query.toString()}`)
  },
  create: (input: TaskInput) =>
    request<Task>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  update: (id: number, input: TaskInput & { isCompleted: boolean }) =>
    request<Task>(`/api/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  remove: (id: number) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),
  restore: (id: number) => request<Task>(`/api/tasks/${id}/restore`, { method: 'POST' }),
}
