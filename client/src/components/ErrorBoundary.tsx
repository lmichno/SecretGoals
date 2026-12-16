import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { reportError } from '../faro'
import { Button, Card, IconTile } from './ui'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  override componentDidCatch(error: Error, _info: ErrorInfo) {
    reportError(error)
  }

  private handleReload = () => {
    window.location.reload()
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-bg px-5 py-6 text-text">
          <div className="w-full max-w-md">
            <Card className="items-center text-center">
              <IconTile size="xl" className="border border-danger-border bg-surface-2 text-danger">
                <AlertTriangle size={32} />
              </IconTile>
              <div className="flex flex-col gap-1.5">
                <h1 className="m-0 font-sans text-title font-bold">Coś poszło nie tak</h1>
                <p className="m-0 text-body text-muted">
                  Wystąpił nieoczekiwany błąd aplikacji. Odśwież stronę, aby spróbować ponownie.
                </p>
              </div>
              <Button
                variant="primary"
                size="lg"
                block
                icon={<RotateCcw size={18} />}
                onClick={this.handleReload}
              >
                Odśwież stronę
              </Button>
            </Card>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
