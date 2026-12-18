import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { reportError } from '../faro'
import { Button, Card, IconTile } from './ui'

interface ErrorBoundaryProps {
  children: ReactNode
  /** 'page' (globalny, pełny reload) albo 'section' (lokalny per podstrona z miękkim resetem) */
  variant?: 'page' | 'section'
  /** Zmiana wartości (np. location.pathname) automatycznie resetuje stan błędu */
  resetKey?: string | number
}

interface ErrorBoundaryState {
  hasError: boolean
  lastResetKey: string | number | undefined
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    lastResetKey: this.props.resetKey,
  }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true }
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.lastResetKey) {
      return {
        hasError: false,
        lastResetKey: props.resetKey,
      }
    }
    return null
  }

  override componentDidCatch(error: Error, _info: ErrorInfo) {
    reportError(error)
  }

  private handleReset = () => {
    this.setState({ hasError: false })
  }

  private handleReload = () => {
    window.location.reload()
  }

  override render() {
    if (this.state.hasError) {
      const isSection = this.props.variant === 'section'

      return (
        <div
          className={
            isSection
              ? 'flex min-h-[60vh] items-center justify-center px-5 py-10 text-text'
              : 'flex min-h-screen items-center justify-center bg-bg px-5 py-6 text-text'
          }
        >
          <div className="w-full max-w-md">
            <Card className="items-center text-center" role="alert">
              <IconTile
                size="xl"
                className="border border-danger-border bg-danger-soft text-danger"
              >
                <AlertTriangle size={32} aria-hidden="true" />
              </IconTile>
              <div className="flex flex-col gap-1.5">
                {isSection ? (
                  <h2 className="m-0 font-sans text-title font-bold">Coś poszło nie tak</h2>
                ) : (
                  <h1 className="m-0 font-sans text-title font-bold">Coś poszło nie tak</h1>
                )}
                <p className="m-0 text-body text-muted">
                  {isSection
                    ? 'Wystąpił nieoczekiwany błąd w tym widoku. Spróbuj ponownie albo przejdź do innej zakładki.'
                    : 'Wystąpił nieoczekiwany błąd aplikacji. Odśwież stronę, aby spróbować ponownie.'}
                </p>
              </div>
              {isSection ? (
                <div className="flex w-full flex-col gap-2">
                  <Button
                    variant="primary"
                    size="lg"
                    block
                    icon={<RotateCcw size={18} aria-hidden="true" />}
                    onClick={this.handleReset}
                  >
                    Spróbuj ponownie
                  </Button>
                  <Button variant="ghost" size="md" block onClick={this.handleReload}>
                    Odśwież stronę
                  </Button>
                </div>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  block
                  icon={<RotateCcw size={18} aria-hidden="true" />}
                  onClick={this.handleReload}
                >
                  Odśwież stronę
                </Button>
              )}
            </Card>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
