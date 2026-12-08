import type { Category } from '../types'

export interface RequestPreset {
  id: string
  group: 'charity' | 'subscription'
  label: string
  title: string
  category: Category
  suggestedAmount: string
  defaultImage: string
  defaultCoverText: string
}

export const REQUEST_PRESETS: RequestPreset[] = [
  // Charity Organizations
  {
    id: 'charity-givedirectly',
    group: 'charity',
    label: 'GiveDirectly',
    title: 'GiveDirectly Cash Relief',
    category: 'Emergency',
    suggestedAmount: '25',
    defaultImage: '/goodburn/presets/charity-relief.svg',
    defaultCoverText: 'Direct cash relief — 100% goes to verified families',
  },
  {
    id: 'charity-redcross',
    group: 'charity',
    label: 'Red Cross Relief',
    title: 'Red Cross Disaster Aid',
    category: 'Emergency',
    suggestedAmount: '30',
    defaultImage: '/goodburn/presets/charity-relief.svg',
    defaultCoverText: 'Emergency food, shelter & medical supplies',
  },
  {
    id: 'charity-savechildren',
    group: 'charity',
    label: 'Save the Children',
    title: 'Save the Children Fund',
    category: 'Education',
    suggestedAmount: '20',
    defaultImage: '/goodburn/presets/charity-relief.svg',
    defaultCoverText: 'School supplies & nutrition support for kids',
  },
  {
    id: 'charity-foodbank',
    group: 'charity',
    label: 'Local Food Bank',
    title: 'Community Food Bank Drive',
    category: 'Groceries',
    suggestedAmount: '15',
    defaultImage: '/goodburn/presets/charity-relief.svg',
    defaultCoverText: 'Weekly grocery boxes for local families',
  },
  {
    id: 'charity-medical',
    group: 'charity',
    label: 'Community Medical Aid',
    title: 'Community Medical Aid',
    category: 'Medical',
    suggestedAmount: '40',
    defaultImage: '/goodburn/presets/charity-relief.svg',
    defaultCoverText: 'Essential clinic & prescription coverage',
  },

  // Gen-Z & Everyday Subscriptions / Tools
  {
    id: 'sub-chatgpt',
    group: 'subscription',
    label: 'ChatGPT Plus',
    title: 'ChatGPT Plus — 1 Month',
    category: 'Education',
    suggestedAmount: '20',
    defaultImage: '/goodburn/presets/ai-tools.svg',
    defaultCoverText: 'AI study & coding assistant for this month',
  },
  {
    id: 'sub-claude',
    group: 'subscription',
    label: 'Claude Pro',
    title: 'Claude Pro — 1 Month',
    category: 'Startup',
    suggestedAmount: '20',
    defaultImage: '/goodburn/presets/ai-tools.svg',
    defaultCoverText: 'Shipping projects & assignments with Claude Pro',
  },
  {
    id: 'sub-copilot',
    group: 'subscription',
    label: 'GitHub Copilot',
    title: 'GitHub Copilot — 1 Month',
    category: 'Startup',
    suggestedAmount: '10',
    defaultImage: '/goodburn/presets/ai-tools.svg',
    defaultCoverText: 'Keeping my dev workflow alive this month',
  },
  {
    id: 'sub-spotify',
    group: 'subscription',
    label: 'Spotify Premium',
    title: 'Spotify Premium — 1 Month',
    category: 'Other',
    suggestedAmount: '12',
    defaultImage: '/goodburn/presets/media-stream.svg',
    defaultCoverText: 'Ad-free focus playlists for late-night study',
  },
  {
    id: 'sub-netflix',
    group: 'subscription',
    label: 'Netflix',
    title: 'Netflix Plan — 1 Month',
    category: 'Other',
    suggestedAmount: '16',
    defaultImage: '/goodburn/presets/media-stream.svg',
    defaultCoverText: 'Weekend recharge & movie night',
  },
  {
    id: 'sub-youtube',
    group: 'subscription',
    label: 'YouTube Premium',
    title: 'YouTube Premium — 1 Month',
    category: 'Education',
    suggestedAmount: '14',
    defaultImage: '/goodburn/presets/media-stream.svg',
    defaultCoverText: 'Ad-free lectures, tutorials & background play',
  },
  {
    id: 'sub-notion',
    group: 'subscription',
    label: 'Notion Plus',
    title: 'Notion Plus — 1 Month',
    category: 'Startup',
    suggestedAmount: '10',
    defaultImage: '/goodburn/presets/cloud-workspace.svg',
    defaultCoverText: 'Organizing class notes & project docs',
  },
  {
    id: 'sub-figma',
    group: 'subscription',
    label: 'Figma Pro',
    title: 'Figma Pro — 1 Month',
    category: 'Startup',
    suggestedAmount: '15',
    defaultImage: '/goodburn/presets/cloud-workspace.svg',
    defaultCoverText: 'UI/UX design seat for client & portfolio work',
  },
  {
    id: 'sub-adobe',
    group: 'subscription',
    label: 'Adobe Creative Cloud',
    title: 'Adobe Creative Cloud',
    category: 'Startup',
    suggestedAmount: '55',
    defaultImage: '/goodburn/presets/cloud-workspace.svg',
    defaultCoverText: 'Video, photo & design tools for freelance work',
  },
  {
    id: 'sub-icloud',
    group: 'subscription',
    label: 'iCloud+ Storage',
    title: 'iCloud+ 200GB — 1 Month',
    category: 'Utilities',
    suggestedAmount: '3',
    defaultImage: '/goodburn/presets/cloud-workspace.svg',
    defaultCoverText: 'Backing up photos & school files safely',
  },
]
