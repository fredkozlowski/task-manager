import { useSession } from './hooks/useSession'
import { AuthScreen } from './components/AuthScreen'
import { TasksScreen } from './components/TasksScreen'

export default function App() {
  const session = useSession()

  if (session.loading) {
    return (
      <div className="app-loading">
        <div className="spinner" role="status" aria-label="Loading" />
      </div>
    )
  }

  if (session.user === null) {
    return <AuthScreen onLogin={session.login} onRegister={session.register} />
  }

  return <TasksScreen user={session.user} onLogout={session.logout} />
}
