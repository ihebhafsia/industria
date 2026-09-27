import { Factory, ShieldCheck } from 'lucide-react'

import type { Metadata } from 'next'

import { LoginForm } from '@/features/auth/login-form'

export const metadata: Metadata = { title: 'Sign in' }

export default function LoginPage() {
  return (
    <main
      className="bg-background grid min-h-svh lg:grid-cols-[minmax(0,1.1fr)_minmax(28rem,0.9fr)]"
      id="main-content"
    >
      <section className="bg-sidebar text-sidebar-foreground relative hidden overflow-hidden px-12 py-14 lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 [background-image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] [background-size:48px_48px] opacity-25" />
        <div className="relative flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-md border border-white/15 bg-white/8">
            <Factory aria-hidden="true" className="size-5" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-[0.16em]">INDUSTRIA</p>
            <p className="text-sidebar-muted mt-0.5 text-xs">Factory intelligence workspace</p>
          </div>
        </div>

        <div className="relative max-w-2xl pb-10">
          <p className="font-mono text-xs font-semibold tracking-[0.14em] text-blue-300 uppercase">
            Sousse Smart Factory
          </p>
          <h1 className="mt-5 max-w-xl text-4xl leading-[1.08] font-medium tracking-[-0.045em] text-balance xl:text-5xl">
            Operational clarity, grounded in the factory.
          </h1>
          <p className="text-sidebar-muted mt-5 max-w-lg text-sm leading-7">
            Navigate assets, maintenance, compliance, and live conditions through one precise
            industrial workspace.
          </p>
        </div>

        <div className="text-sidebar-muted relative flex items-center gap-2 text-xs">
          <ShieldCheck aria-hidden="true" className="size-4 text-emerald-300" />
          Organization and site access verified on every request
        </div>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-9 flex items-center gap-3 lg:hidden">
            <div className="bg-sidebar text-sidebar-foreground grid size-9 place-items-center rounded-md">
              <Factory aria-hidden="true" className="size-5" />
            </div>
            <p className="text-sm font-semibold tracking-[0.14em]">INDUSTRIA</p>
          </div>
          <p className="text-primary font-mono text-[0.6875rem] font-semibold tracking-[0.14em] uppercase">
            Secure workspace
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em]">Welcome back</h2>
          <p className="text-muted-foreground mt-2 text-sm leading-6">
            Sign in with an authorized INDUSTRIA account to continue.
          </p>
          <div className="mt-8">
            <LoginForm />
          </div>
          <p className="text-muted-foreground mt-6 text-center text-xs leading-5">
            Development users share the password documented in the local setup guide. Never reuse it
            in a deployed environment.
          </p>
        </div>
      </section>
    </main>
  )
}
