import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'

import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import './globals.css'

import { AppProviders } from '@/app/providers'

export const metadata: Metadata = {
  description: 'Industrial operations, maintenance, compliance, and Digital Twin workspace.',
  title: {
    default: 'INDUSTRIA',
    template: '%s · INDUSTRIA',
  },
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html className={`${GeistSans.variable} ${GeistMono.variable}`} lang="en">
      <body>
        <a
          className="bg-background sr-only z-[100] rounded-md px-4 py-2 text-sm font-semibold shadow-lg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          href="#main-content"
        >
          Skip to main content
        </a>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  )
}
