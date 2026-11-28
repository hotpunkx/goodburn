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
        background: '#f5edd9',
        color: '#181715',
        overflowY: 'auto',
      }}
    >
      {/* Desktop (sm+): Pixel-aligned 16:9 full-page stage */}
      <div
        className="hidden sm:grid"
        style={{
          position: 'absolute',
          inset: 0,
          placeItems: 'center',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: 'min(100vw, 177.78dvh)',
            height: 'min(56.25vw, 100dvh)',
            maxWidth: 1672,
            maxHeight: 941,
          }}
        >
          <video
            src="/1127.mp4"
            poster="/1128.png"
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            aria-label="GoodBurn animated yacht welcome scene"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
          {/* Razor-sharp 1672x941 PNG overlay for the static left brand & headline */}
          <img
            src="/1128.png"
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              clipPath: 'inset(0 55% 0 0)',
              display: 'block',
            }}
          />
        </div>
      </div>

      {/* Mobile (< sm): Full-Screen Static Image Background */}
      <div
        className="block sm:hidden"
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      >
        <img
          src="/Goodburn_Welcome_1080x2340.png"
          alt="GoodBurn - Feeling relaxed. Let me pay your bills."
          loading="eager"
          decoding="async"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
            display: 'block',
          }}
        />
      </div>

      {/* Mobile (< sm): Larger Centered Wordmark & Tickets Positioned Above the Ship */}
      <div
        className="block sm:hidden min-h-dvh"
        style={{
          position: 'relative',
          zIndex: 2,
        }}
      >
        {/* Top centered larger GOODBURN wordmark SVG in safe area */}
        <div
          style={{
            position: 'absolute',
            top: 'calc(14px + env(safe-area-inset-top, 0px))',
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            padding: '0 16px',
          }}
        >
          <img
            src="/goodburn-wordmark-primary.svg"
            alt="GOODBURN"
            style={{
              height: 'clamp(42px, 5.8dvh, 52px)',
              width: 'auto',
              display: 'block',
            }}
          />
        </div>

        {/* Ticket Actions positioned in the open cream sky directly above the seagull & ship */}
        <div
          style={{
            position: 'absolute',
            top: '27%',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'calc(100% - 28px)',
            maxWidth: 400,
          }}
        >
          {ticketButtons}
        </div>
      </div>

      {/* Desktop Bottom Role Controls */}
      <div
        className="hidden sm:flex"
        style={{
          position: 'relative',
          zIndex: 2,
          height: '100%',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '16px clamp(16px, 4vw, 48px) calc(28px + env(safe-area-inset-bottom, 0px))',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            maxWidth: 580,
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            pointerEvents: 'auto',
          }}
        >
          {ticketButtons}
        </div>
      </div>
    </div>
  )
}
