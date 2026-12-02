import type { ActivityItem, Bill, Tab } from '../types'
import type { UserRole } from './WelcomeCover'
import { ColdEmailCrowdHero, GOODBURN_REQUESTER_DATA } from './ui/cold-email-crowd-hero'
import { DonorLoungeHero } from './ui/donor-lounge-hero'

interface HomePageProps {
  role: UserRole
  onSwitchRole: (next: UserRole) => void
  onNavigate: (tab: Tab) => void
  totalPaid: string
  billsCleared: number
  billsOpen: number
  bills?: Bill[]
  activity?: ActivityItem[]
  isMobileFrame?: boolean
}

export function HomePage({
  role,
  onSwitchRole,
  onNavigate,
  totalPaid,
  billsCleared,
  billsOpen,
  bills = [],
  isMobileFrame = false,
}: HomePageProps) {
  if (role === 'requester') {
    return (
      <div className="w-full min-h-screen flex flex-col p-0 m-0 overflow-x-hidden">
        <ColdEmailCrowdHero
          brand="GoodBurn"
          headlinePre="Rent due."
          headlineLit1="Vet bill waiting."
          headlineMid=""
          headlineLit2="Put it in his phone."
          lead="Publish your invoice in 30 seconds with a 280-character pitch. Bored patrons browse the swipe deck and settle directly in USDC on Arc Blockchain with zero custody."
          primaryCta={{
            label: "Write a request",
            onClick: () => onNavigate('upload'),
          }}
          secondaryCta={{
            label: "My Bills",
            onClick: () => onNavigate('mybills'),
          }}
          switchRoleCta={{
            label: "Actually, I'm a Donor",
            onClick: () => onSwitchRole('donor'),
          }}
          data={GOODBURN_REQUESTER_DATA}
          className="w-full"
        />
      </div>
    )
  }

  return (
    <div className="w-full flex flex-col p-0 m-0 overflow-x-hidden">
      <DonorLoungeHero
        onNavigate={(target) => onNavigate(target)}
        onSwitchRole={() => onSwitchRole('requester')}
        totalPaid={totalPaid}
        billsCleared={billsCleared}
        billsOpen={billsOpen}
        bills={bills}
        isMobileFrame={isMobileFrame}
      />
    </div>
  )
}
