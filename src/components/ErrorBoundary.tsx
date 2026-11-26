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
      localStorage.removeItem('billswipe_bookmarks')
    } catch {}
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100dvh',
          background: '#0a0b0e',
          color: '#f0ede6',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        }}>
          <div style={{
            maxWidth: 500,
            width: '100%',
            background: 'linear-gradient(160deg, #13151a 0%, #0d0e12 100%)',
            border: '1px solid rgba(212,175,55,0.3)',
            borderRadius: 20,
            padding: 32,
            boxShadow: '0 24px 64px rgba(0,0,0,0.8), 0 0 20px rgba(212,175,55,0.1)',
            textAlign: 'center',
          }}>
            {/* Crest Icon */}
            <div style={{
              width: 54,
              height: 54,
              borderRadius: 14,
              background: 'linear-gradient(140deg, #d4af37, #99741e)',
              display: 'grid',
              placeItems: 'center',
              color: '#0c0d10',
              fontSize: 24,
              fontWeight: 700,
              margin: '0 auto 20px',
              boxShadow: '0 4px 18px rgba(212,175,55,0.3)',
            }}>
              ◆
            </div>

            <h2 style={{
              fontSize: 22,
              fontWeight: 700,
              fontFamily: '"Playfair Display", Georgia, serif',
              color: '#f0ede6',
              marginBottom: 8,
              letterSpacing: '-0.3px',
            }}>
              {this.props.fallbackTitle ?? 'Session Recovered'}
            </h2>

            <p style={{
              fontSize: 13,
              color: '#8e929e',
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
                  background: 'linear-gradient(140deg, #d4af37, #b88f32)',
                  color: '#0c0d10',
                  border: 0,
                  borderRadius: 12,
                  padding: '12px 24px',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(212,175,55,0.25)',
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
                  background: 'rgba(255,255,255,0.06)',
                  color: '#f0ede6',
                  border: '1px solid rgba(255,255,255,0.15)',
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
                background: '#090a0d',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 10,
                padding: '10px 14px',
                fontSize: 11,
                color: '#ff6b8b',
                fontFamily: 'monospace',
                overflowX: 'auto',
              }}>
                <summary style={{ cursor: 'pointer', color: '#8e929e', userSelect: 'none' }}>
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
