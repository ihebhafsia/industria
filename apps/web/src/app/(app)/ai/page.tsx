import type { Metadata } from 'next'

import { CopilotPanel } from '@/features/ai/copilot-panel'

export const metadata: Metadata = { title: 'AI Assistant' }

export default function AiPage() {
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8">
      <CopilotPanel variant="page" />
    </div>
  )
}
