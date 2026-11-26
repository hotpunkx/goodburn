import { useState } from 'react'
import { Monitor, Smartphone } from 'lucide-react'

export type ViewMode = 'mobile' | 'desktop'

interface WelcomeCoverProps {
  onComplete: (opts: { isRich: boolean; viewMode: ViewMode }) => void
}

/** Editorial ink-and-paper cartoon of a bored billionaire */
function FunnyBillionaireCartoon() {
  return (
    <svg
      width="176"
      height="156"
      viewBox="0 0 180 160"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block', margin: '0 auto' }}
    >
      {/* Floating Dollar Bills */}
      <g transform="rotate(-14 28 38)">
        <rect x="14" y="26" width="32" height="18" rx="3" fill="#ffffff" stroke="#181715" strokeWidth="2.4" />
        <text x="30" y="39" textAnchor="middle" fontSize="11" fontWeight="900" fill="#181715">$</text>
      </g>
      <g transform="rotate(16 148 36)">
        <rect x="132" y="24" width="32" height="18" rx="3" fill="#ffffff" stroke="#181715" strokeWidth="2.4" />
        <text x="148" y="37" textAnchor="middle" fontSize="11" fontWeight="900" fill="#181715">$</text>
      </g>

      {/* Top Hat */}
      <path d="M62 46 L68 14 L112 14 L118 46 Z" fill="#181715" />
      <rect x="65" y="37" width="50" height="6" fill="#ea6a32" />
      <rect x="50" y="44" width="80" height="8" rx="3" fill="#181715" />

      {/* Head */}
      <circle cx="90" cy="82" r="34" fill="#ffe0bd" stroke="#181715" strokeWidth="3" />

      {/* Raised Eyebrow + Smug Eyes */}
      <path d="M71 71 Q77 66 83 71" stroke="#181715" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M97 68 Q104 61 111 67" stroke="#181715" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="77" cy="79" r="3.4" fill="#181715" />
      <circle cx="104" cy="79" r="3.4" fill="#181715" />

      {/* Monocle + Chain */}
      <circle cx="104" cy="79" r="10.5" fill="rgba(255,255,255,0.45)" stroke="#181715" strokeWidth="2.5" />
      <path d="M114 82 Q122 98 116 118" stroke="#181715" strokeWidth="2" strokeDasharray="3 2" strokeLinecap="round" />

      {/* Curly Mustache */}
      <path
        d="M90 92 Q80 86 71 94 Q65 98 63 93 Q67 102 78 99 Q86 97 90 94 Q94 97 102 99 Q113 102 117 93 Q115 98 109 94 Q100 86 90 92 Z"
        fill="#181715"
      />

      {/* Cheeky Grin */}
      <path d="M79 102 Q90 112 101 102" stroke="#181715" strokeWidth="2.8" strokeLinecap="round" />

      {/* Tuxedo & Terracotta Bowtie */}
      <path d="M44 152 C44 126 62 116 90 116 C118 116 136 126 136 152 Z" fill="#181715" />
      <path d="M78 117 L90 134 L102 117 Z" fill="#ffffff" />
      <path d="M80 118 L90 123 L100 118 L100 128 L90 123 L80 128 Z" fill="#ea6a32" stroke="#181715" strokeWidth="1.5" />

      {/* Hands */}
      <circle cx="42" cy="130" r="10" fill="#ffe0bd" stroke="#181715" strokeWidth="2.8" />
      <circle cx="138" cy="130" r="10" fill="#ffe0bd" stroke="#181715" strokeWidth="2.8" />
    </svg>
  )
}

export function WelcomeCover({ onComplete }: WelcomeCoverProps) {
  const [step, setStep] = useState<1 | 2>(1)
  const [isRich, setIsRich] = useState<boolean>(true)

  function handleRichChoice(choice: boolean) {
    setIsRich(choice)
    setStep(2)
  }

  function handleViewChoice(viewMode: ViewMode) {
    onComplete({ isRich, viewMode })
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: '#f7f5ee',
        color: '#181715',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 20px',
        textAlign: 'center',
      }}
    >
      {/* Top Step Dots */}
      <div style={{ position: 'absolute', top: 24, display: 'flex', gap: 8 }}>
        <span
          style={{
            width: step === 1 ? 26 : 8,
            height: 8,
            borderRadius: 4,
            background: '#ea6a32',
            border: '1.5px solid #181715',
            transition: 'width .2s ease',
          }}
        />
        <span
          style={{
            width: step === 2 ? 26 : 8,
            height: 8,
            borderRadius: 4,
            background: step === 2 ? '#ea6a32' : '#ffffff',
            border: '1.5px solid #181715',
            transition: 'width .2s ease',
          }}
        />
      </div>

      {step === 1 ? (
        <div style={{ maxWidth: 420, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
          <FunnyBillionaireCartoon />

          <h1
            style={{
              font: '700 clamp(32px, 8vw, 48px)/1.04 var(--serif)',
              letterSpacing: '-0.03em',
              color: '#181715',
              margin: 0,
            }}
          >
            Are you <span style={{ fontStyle: 'italic', color: '#ea6a32' }}>rich</span> or not?
          </h1>

          <p style={{ fontSize: 15, color: '#5c5850', maxWidth: 320 }}>
            Either way, somebody&apos;s bill is getting funded today.
          </p>

          <div style={{ display: 'flex', gap: 12, width: '100%', maxWidth: 340, marginTop: 8 }}>
            <button
              type="button"
              onClick={() => handleRichChoice(true)}
              style={{
                flex: 1,
                background: '#ea6a32',
                color: '#181715',
                border: '1.5px solid #181715',
                borderRadius: 6,
                padding: '14px 18px',
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '3px 3px 0 #181715',
              }}
            >
              Yes
            </button>

            <button
              type="button"
              onClick={() => handleRichChoice(false)}
              style={{
                flex: 1,
                background: '#ffffff',
                color: '#181715',
                border: '1.5px solid #181715',
                borderRadius: 6,
                padding: '14px 18px',
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '3px 3px 0 #181715',
              }}
            >
              No
            </button>
          </div>
        </div>
      ) : (
        <div style={{ maxWidth: 440, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
          <div
            style={{
              background: '#edd89d',
              border: '1.5px solid #181715',
              borderRadius: 4,
              padding: '5px 12px',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {isRich ? 'Patron mode unlocked' : 'Requester mode unlocked'}
          </div>

          <h1
            style={{
              font: '700 clamp(30px, 7.5vw, 44px)/1.06 var(--serif)',
              letterSpacing: '-0.03em',
              color: '#181715',
              margin: 0,
            }}
          >
            Choose your <span style={{ fontStyle: 'italic', color: '#ea6a32' }}>view</span>
          </h1>

          <p style={{ fontSize: 15, color: '#5c5850', maxWidth: 320 }}>
            Pick Mobile View or Desktop to open GoodBurn.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14, width: '100%', maxWidth: 360, marginTop: 8 }}>
            <button
              type="button"
              onClick={() => handleViewChoice('mobile')}
              style={{
                background: '#ea6a32',
                color: '#181715',
                border: '1.5px solid #181715',
                borderRadius: 8,
                padding: '22px 14px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
                cursor: 'pointer',
                boxShadow: '3px 3px 0 #181715',
              }}
            >
              <Smartphone size={28} color="#181715" />
              <span style={{ fontSize: 15, fontWeight: 700 }}>Mobile View</span>
            </button>

            <button
              type="button"
              onClick={() => handleViewChoice('desktop')}
              style={{
                background: '#ffffff',
                color: '#181715',
                border: '1.5px solid #181715',
                borderRadius: 8,
                padding: '22px 14px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
                cursor: 'pointer',
                boxShadow: '3px 3px 0 #181715',
              }}
            >
              <Monitor size={28} color="#181715" />
              <span style={{ fontSize: 15, fontWeight: 700 }}>Desktop</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

