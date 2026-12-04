import type { Tab } from '../types'
import { ColdEmailCrowdHero, GOODBURN_REQUESTER_DATA } from './ui/cold-email-crowd-hero'

interface HomePageProps {
  onSwitchRole: (next: 'donor' | 'requester') => void
  onNavigate: (tab: Tab) => void
}

export function HomePage({ onSwitchRole, onNavigate }: HomePageProps) {
  return (
    <div className="w-full min-h-screen flex flex-col p-0 m-0 overflow-x-hidden">
      <ColdEmailCrowdHero
        brand="GoodBurn"
        headlinePre="Make your next"
        headlineLit1="burn count."
        headlineMid=""
        headlineLit2="Fund a bill that matters."
        lead="Approved requests can be discovered by donors. Direct-wallet bills settle in USDC on Arc."
        primaryCta={{
          label: 'Write a request',
          onClick: () => onNavigate('upload'),
        }}
        secondaryCta={{
          label: 'Browse requests',
          onClick: () => {
            onSwitchRole('donor')
            onNavigate('swipe')
          },
        }}
        data={GOODBURN_REQUESTER_DATA}
        className="w-full"
      />
    </div>
  )
}
