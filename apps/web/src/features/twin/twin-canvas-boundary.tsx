'use client'

import { Button } from '@industria/ui'
import { Component } from 'react'

import type { ReactNode } from 'react'

export class TwinCanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (this.state.failed) {
      return (
        <div className="grid size-full place-items-center bg-slate-900 p-8 text-center text-slate-200">
          <div className="max-w-md">
            <p className="text-base font-semibold">3D rendering is unavailable</p>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              The factory records are still available through the Asset browser. Retry after
              checking browser WebGL support and graphics-driver policy.
            </p>
            <Button
              className="mt-4 border-white/15 bg-white/[0.06] text-white hover:bg-white/10"
              onClick={() => this.setState({ failed: false })}
              variant="outline"
            >
              Retry 3D viewport
            </Button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
