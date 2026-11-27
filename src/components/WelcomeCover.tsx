import { useState } from 'react'
import { Flame, Monitor, Smartphone } from 'lucide-react'

export type ViewMode = 'mobile' | 'desktop'
export type UserRole = 'donor' | 'requester'

interface WelcomeCoverProps {
  onComplete: (opts: { role: UserRole; viewMode: ViewMode }) => void
}

export function WelcomeCover({ onComplete }: WelcomeCoverProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('desktop')

  const ticketButtons = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
      <button
        type="button"
        onClick={() => onComplete({ role: 'donor', viewMode })}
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
            filter: 'drop-shadow(3px 4px 0 #181715)',
          }}
        />
      </button>

      <button
        type="button"
        onClick={() => onComplete({ role: 'requester', viewMode })}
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
            filter: 'drop-shadow(3px 4px 0 #181715)',
          }}
        />
      </button>
    </div>
  )

  const viewToggle = (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 4,
        padding: 3,
        borderRadius: 99,
        background: 'rgba(248, 242, 229, 0.92)',
        backdropFilter: 'blur(8px)',
        border: '1.5px solid #181715',
        boxShadow: '2px 2px 0 #181715',
      }}
    >
      {[
        { id: 'desktop' as ViewMode, label: 'Desktop', icon: Monitor },
        { id: 'mobile' as ViewMode, label: 'Mobile Frame', icon: Smartphone },
      ].map(({ id, label, icon: Icon }) => {
        const active = viewMode === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => setViewMode(id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 12px',
              borderRadius: 99,
              border: 0,
              background: active ? '#181715' : 'transparent',
              color: active ? '#ffffff' : '#5c5850',
              fontSize: 11.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Icon size={12} />
            <span>{label}</span>
          </button>
        )
      })}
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

      {/* Mobile (< sm): Crisp Editorial Header + Cropped Yacht Video + Bottom Controls */}
      <div
        className="flex sm:hidden flex-col justify-between min-h-dvh px-4 pt-5"
        style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))', gap: 16 }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 26,
                height: 26,
                borderRadius: 6,
                background: '#ea6a32',
                border: '1.5px solid #181715',
                boxShadow: '2px 2px 0 #181715',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Flame size={14} color="#181715" />
            </span>
            <span style={{ font: '700 20px/1 var(--serif)', letterSpacing: '-0.03em', color: '#181715' }}>
              GOODBURN
            </span>
          </div>

          <h1 style={{ font: '700 32px/1.02 var(--serif)', letterSpacing: '-0.03em', color: '#181715', margin: 0 }}>
            Feeling relaxed.
            <br />
            <span style={{ fontStyle: 'italic', color: '#ea6a32', fontWeight: 500 }}>
              Let me pay your bills.
            </span>
          </h1>
        </div>

        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '38dvh',
            minHeight: 230,
            maxHeight: 340,
            borderRadius: 14,
            border: '1.5px solid #181715',
            boxShadow: '4px 4px 0 #181715',
            overflow: 'hidden',
            background: '#f8f2e5',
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
            aria-label="GoodBurn animated yacht scene"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: '76% center',
              display: 'block',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {ticketButtons}
          {viewToggle}
        </div>
      </div>

      {/* Desktop Bottom Role & View Controls */}
      <div
        className="hidden sm:flex"
        style={{
          position: 'relative',
          zIndex: 2,
          height: '100%',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '16px clamp(16px, 4vw, 48px) calc(22px + env(safe-area-inset-bottom, 0px))',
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
            gap: 10,
            pointerEvents: 'auto',
          }}
        >
          {ticketButtons}
          {viewToggle}
        </div>
      </div>
    </div>
  )
}
