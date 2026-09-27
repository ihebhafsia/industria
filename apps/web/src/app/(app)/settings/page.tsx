import { Settings } from 'lucide-react'

import type { Metadata } from 'next'

import { ModulePlaceholder } from '@/features/foundation/module-placeholder'

export const metadata: Metadata = { title: 'Settings' }

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8">
      <ModulePlaceholder
        description="Organization governance, site configuration, users, roles, sessions, and integrations will be introduced through permission-scoped settings surfaces."
        icon={Settings}
        phase="Shell foundation"
        title="Settings"
      />
    </div>
  )
}
