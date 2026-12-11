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
        headlinePre="What is wealth worth if it never"
        headlineLit1="changes a life?"
        headlineMid=""
        headlineLit2="Turn your stocks into real-world impact."
        lead="Settle a real bill in Tokenized Stocks or Stablecoins."
        primaryCta={{
          label: 'Swipe requests',
          onClick: () => {
            onSwitchRole('donor')
            onNavigate('swipe')
          },
        }}
        secondaryCta={{
          label: 'Write a request',
          onClick: () => onNavigate('upload'),
        }}
        data={GOODBURN_REQUESTER_DATA}
        className="w-full"
      />
    </div>
  )
}
