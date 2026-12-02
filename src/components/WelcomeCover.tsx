export type ViewMode = 'mobile' | 'desktop'
export type UserRole = 'donor' | 'requester'

interface WelcomeCoverProps {
  onComplete: (opts: { role: UserRole; viewMode: ViewMode }) => void
}

export function WelcomeCover({ onComplete }: WelcomeCoverProps) {
  const ticketButtons = (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 w-full">
      <button
        type="button"
        onClick={() => onComplete({ role: 'donor', viewMode: 'desktop' })}
        aria-label="Donor - Browse requests"
        className="group transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ea6a32] focus-visible:outline-offset-4 rounded-lg"
        style={{
          background: 'transparent',
          border: 0,
          padding: 0,
          cursor: 'pointer',
          display: 'block',
          width: '100%',
        }}
      >
        <img
          src="/goodburn-donor-ticket.svg"
          alt="DONOR - Browse requests"
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            filter: 'drop-shadow(2px 3px 0 #181715)',
          }}
        />
      </button>

      <button
        type="button"
        onClick={() => onComplete({ role: 'requester', viewMode: 'desktop' })}
        aria-label="Requester - Submit a request"
        className="group transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ea6a32] focus-visible:outline-offset-4 rounded-lg"
        style={{
          background: 'transparent',
          border: 0,
          padding: 0,
          cursor: 'pointer',
          display: 'block',
          width: '100%',
        }}
      >
        <img
          src="/goodburn-requester-ticket.svg"
          alt="REQUESTER - Submit a request"
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            filter: 'drop-shadow(2px 3px 0 #181715)',
          }}
        />
      </button>
    </div>
  )

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: '#f5efe0',
        color: '#181715',
        overflowY: 'auto',
      }}
    >
      {/* Desktop (sm+): Full-bleed Notion B&W Richman Yacht Scene */}
      <div
        className="hidden sm:grid"
        style={{
          position: 'relative',
          minHeight: '100dvh',
          placeItems: 'center',
          overflow: 'hidden',
        }}
      >
        {/* Background illustration anchored on the right */}
        <img
          src="/richman-welcome.jpg"
          alt="Notion-style monochrome billionaire reclining on a yacht deck with his phone"
          loading="eager"
          decoding="async"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'right center',
            display: 'block',
            pointerEvents: 'none',
          }}
        />

        {/* Soft cream gradient fade on the left to guarantee crisp contrast */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(90deg, #f5efe0 0%, #f5efe0 38%, rgba(245,239,224,0.82) 52%, rgba(245,239,224,0) 68%)',
            pointerEvents: 'none',
          }}
        />

        {/* Editorial Left Copy + Wordmark + Ticket Controls */}
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            width: '100%',
            maxWidth: 1360,
            height: '100%',
            minHeight: '100dvh',
            padding: 'clamp(28px, 4.5vh, 52px) clamp(24px, 5vw, 64px)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <img
              src="/goodburn-wordmark-primary.svg"
              alt="GOODBURN"
              style={{
                height: 'clamp(36px, 4.6vh, 48px)',
                width: 'auto',
                display: 'block',
              }}
            />
          </div>

          <div style={{ maxWidth: 560, margin: 'auto 0' }}>
            <h1
              style={{
                fontFamily: 'var(--serif, "Fraunces", Georgia, serif)',
                fontSize: 'clamp(44px, 5.4vw, 76px)',
                fontWeight: 700,
                lineHeight: 1.02,
                letterSpacing: '-0.03em',
                color: '#181715',
                margin: 0,
              }}
            >
              Feeling relaxed.
              <span
                style={{
                  display: 'block',
                  color: '#ea6a32',
                  fontStyle: 'italic',
                  marginTop: 4,
                }}
              >
                Let me pay your bills.
              </span>
            </h1>

            <p
              style={{
                marginTop: 18,
                fontSize: 'clamp(14px, 1.3vw, 17px)',
                lineHeight: 1.55,
                color: '#5a554c',
                maxWidth: 440,
              }}
            >
              One bored patron. Real overdue invoices. Instant USDC settlement on Arc Blockchain with zero custody.
            </p>
          </div>

          <div style={{ maxWidth: 560, width: '100%' }}>
            {ticketButtons}
          </div>
        </div>
      </div>

      {/* Mobile (< sm): Unified Notion B&W Yacht Welcome */}
      <div
        className="flex sm:hidden flex-col justify-between min-h-dvh"
        style={{
          position: 'relative',
          padding: 'calc(18px + env(safe-area-inset-top, 0px)) 16px calc(20px + env(safe-area-inset-bottom, 0px))',
          gap: 18,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 14 }}>
          <img
            src="/goodburn-wordmark-primary.svg"
            alt="GOODBURN"
            style={{
              height: 'clamp(36px, 5dvh, 44px)',
              width: 'auto',
              display: 'block',
            }}
          />

          <h1
            style={{
              fontFamily: 'var(--serif, "Fraunces", Georgia, serif)',
              fontSize: 'clamp(32px, 8.5vw, 42px)',
              fontWeight: 700,
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
              color: '#181715',
              margin: 0,
            }}
          >
            Feeling relaxed.
            <span style={{ display: 'block', color: '#ea6a32', fontStyle: 'italic', marginTop: 2 }}>
              Let me pay your bills.
            </span>
          </h1>
        </div>

        <div style={{ width: '100%', maxWidth: 400, margin: '0 auto' }}>
          {ticketButtons}
        </div>

        <div
          style={{
            width: '100%',
            maxWidth: 400,
            margin: '0 auto',
            borderRadius: 16,
            border: '2px solid #181715',
            boxShadow: '4px 4px 0 #181715',
            overflow: 'hidden',
            background: '#f5efe0',
          }}
        >
          <img
            src="/richman-welcome.jpg"
            alt="Notion-style monochrome billionaire on yacht deck"
            loading="eager"
            decoding="async"
            style={{
              width: '100%',
              aspectRatio: '16 / 10',
              objectFit: 'cover',
              objectPosition: '88% center',
              display: 'block',
            }}
          />
        </div>
      </div>
    </div>
  )
}
