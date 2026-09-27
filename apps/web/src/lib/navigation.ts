import {
  BellRing,
  Bot,
  Boxes,
  ClipboardCheck,
  Factory,
  Gauge,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  Siren,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

export interface NavigationItem {
  href: string
  icon: LucideIcon
  label: string
}

export const primaryNavigation: readonly NavigationItem[] = [
  { href: '/overview', icon: LayoutDashboard, label: 'Overview' },
  { href: '/twin', icon: Factory, label: 'Digital Twin' },
  { href: '/assets', icon: Boxes, label: 'Assets' },
  { href: '/maintenance', icon: Wrench, label: 'Maintenance' },
  { href: '/inspections', icon: ClipboardCheck, label: 'Inspections' },
  { href: '/alerts', icon: BellRing, label: 'Alerts' },
  { href: '/incidents', icon: Siren, label: 'Incidents' },
  { href: '/energy', icon: Gauge, label: 'Energy' },
  { href: '/ai', icon: Bot, label: 'AI Assistant' },
] as const

export const secondaryNavigation: readonly NavigationItem[] = [
  { href: '/settings', icon: Settings, label: 'Settings' },
] as const

export const navigationByPath = new Map(
  [...primaryNavigation, ...secondaryNavigation].map((item) => [item.href, item]),
)

export const moduleAccentIcons = {
  governance: ShieldAlert,
} as const
