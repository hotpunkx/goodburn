import React, { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  fallbackTitle?: string
}

interface State {
  hasError: boolean
  error: Error | null
  errorInfo: ErrorInfo | null
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    }
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
      errorInfo: null,
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary caught error]:', error, errorInfo)
    this.setState({ errorInfo })
  }

  handleReload = () => {
    window.location.reload()
  }

  handleResetAndReload = () => {
    try {
      // Clear local storage bookmarks/profile if corrupted
      localStorage.removeItem('goodburn_bookmarks')
    } catch {}
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100dvh',
          background: 'var(--background)',
          color: 'var(--text-primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          fontFamily: 'var(--font-body)',
        }}>
          <div style={{
            maxWidth: 500,
            width: '100%',
            background: 'var(--surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 20,
            padding: 32,
            boxShadow: 'var(--shadow-modal)',
            textAlign: 'center',
          }}>
            {/* Crest Icon */}
            <div style={{
              width: 54,
              height: 54,
              borderRadius: 14,
              background: 'var(--primary)',
              display: 'grid',
              placeItems: 'center',
              color: 'var(--on-primary)',
              fontSize: 24,
              fontWeight: 700,
              margin: '0 auto 20px',
              boxShadow: 'var(--shadow-sm)',
            }}>
              ◆
            </div>

            <h2 style={{
              fontSize: 22,
              fontWeight: 700,
              fontFamily: 'var(--font-display)',
              color: 'var(--text-primary)',
              marginBottom: 8,
              letterSpacing: '-0.3px',
            }}>
              {this.props.fallbackTitle ?? 'Session Recovered'}
            </h2>

            <p style={{
              fontSize: 13,
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
              marginBottom: 24,
            }}>
              An unexpected runtime state was encountered. The interface was safely paused to prevent corruption. Your wallet and funds remain completely secure.
            </p>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                onClick={this.handleReload}
                style={{
                  background: 'var(--primary)',
                  color: 'var(--on-primary)',
                  border: 0,
                  borderRadius: 12,
                  padding: '12px 24px',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-sm)',
                  transition: 'transform 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-1px)' }}
                onMouseLeave={e => { e.currentTarget.style.transform = '' }}
              >
                Reload Interface
              </button>

              <button
                onClick={this.handleResetAndReload}
                style={{
                  background: 'var(--surface-muted)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 12,
                  padding: '12px 20px',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Reset Cache & Reload
              </button>
            </div>

            {/* Collapsible Error Debug Details */}
            {this.state.error && (
              <details style={{
                marginTop: 24,
                textAlign: 'left',
                background: 'var(--surface-muted)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: '10px 14px',
                fontSize: 11,
                color: 'var(--error)',
                fontFamily: 'var(--mono)',
                overflowX: 'auto',
              }}>
                <summary style={{ cursor: 'pointer', color: 'var(--text-secondary)', userSelect: 'none' }}>
                  Technical diagnostic details
                </summary>
                <div style={{ marginTop: 8, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                  {this.state.error.toString()}
                  {this.state.errorInfo?.componentStack}
                </div>
              </details>
            )}
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
