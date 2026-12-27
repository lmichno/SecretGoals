import { AlertTriangle, RotateCcw } from 'lucide-react'
import { motion } from 'motion/react'
import { Navigate, Route, Routes } from 'react-router'
import { enter } from './lib/motion'
import { Button, Card, IconTile } from './components/ui'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AppLayout } from './components/layout/AppLayout'
import { AuthProvider } from './context/AuthProvider'
import { useAuth } from './hooks/useAuth'
import { AuthPage } from './pages/AuthPage'
import { CommunityPage } from './pages/CommunityPage'
import { GoalsPage } from './pages/GoalsPage'
import { ProfilePage } from './pages/ProfilePage'

function AppContent() {
  const { user, loading: authLoading, sessionError, retrySessionCheck } = useAuth()

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-text">
        <p className="text-body text-muted">Sprawdzanie sesji użytkownika...</p>
      </div>
    )
  }

  if (sessionError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg px-5 py-6 text-text">
        <div className="w-full max-w-md">
          <Card className="items-center text-center">
            <IconTile size="xl" className="border border-danger-border bg-surface-2 text-danger">
              <AlertTriangle size={32} />
            </IconTile>
            <div className="flex flex-col gap-1.5">
              <h1 className="m-0 font-sans text-title font-bold">Problem z połączeniem</h1>
              <p className="m-0 text-body text-muted">{sessionError}</p>
            </div>
            <Button
              variant="primary"
              size="lg"
              block
              icon={<RotateCcw size={18} />}
              onClick={retrySessionCheck}
            >
              Spróbuj ponownie
            </Button>
          </Card>
        </div>
      </div>
    )
  }

  // Niezalogowany użytkownik widzi logowanie pod każdym adresem; po zalogowaniu zostaje na tym samym URL.
  if (!user) {
    return <AuthPage />
  }

  return (
    <motion.div
      key="authenticated-app"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: enter('slow') }}
    >
      <Routes>
        <Route element={<AppLayout />}>
          {/* GoalsPage sam pokazuje kreator pod /cele/nowy, dzięki czemu lista celów zostaje wczytana. */}
          <Route path="/cele" element={<GoalsPage />}>
            <Route path="nowy" element={null} />
          </Route>
          <Route path="/spolecznosc" element={<CommunityPage />} />
          <Route path="/profil" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/cele" replace />} />
      </Routes>
    </motion.div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ErrorBoundary>
  )
}
