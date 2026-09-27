'use client'

import { Button } from '@industria/ui'
import { Pause, Play, RotateCcw } from 'lucide-react'

import type { IncidentReplayPayload } from '@/lib/api/contracts'

export function IncidentReplayControls({
  cursor,
  followIncident,
  markers,
  onCursorChange,
  onFollowChange,
  onMarker,
  onPlayingChange,
  onRestart,
  onSpeedChange,
  playing,
  speed,
  window,
}: {
  cursor: number
  followIncident: boolean
  markers: IncidentReplayPayload['markers']
  onCursorChange(cursor: number): void
  onFollowChange(follow: boolean): void
  onMarker(marker: IncidentReplayPayload['markers'][number]): void
  onPlayingChange(playing: boolean): void
  onRestart(): void
  onSpeedChange(speed: number): void
  playing: boolean
  speed: number
  window: IncidentReplayPayload['window']
}) {
  const from = new Date(window.from).getTime()
  const to = new Date(window.to).getTime()
  return (
    <div className="pointer-events-auto absolute right-3 bottom-3 left-3 z-30 rounded-lg border border-amber-300/30 bg-slate-950/92 p-3 shadow-2xl backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          aria-label={playing ? 'Pause replay' : 'Play replay'}
          className="border-white/15 bg-white/5 text-white hover:bg-white/10"
          onClick={() => onPlayingChange(!playing)}
          size="icon"
          variant="outline"
        >
          {playing ? (
            <Pause aria-hidden="true" className="size-4" />
          ) : (
            <Play aria-hidden="true" className="size-4" />
          )}
        </Button>
        <Button
          className="border-white/15 bg-white/5 text-white hover:bg-white/10"
          onClick={onRestart}
          size="sm"
          variant="outline"
        >
          <RotateCcw aria-hidden="true" className="size-4" /> Restart
        </Button>
        <span className="font-mono text-xs text-amber-200">
          {new Date(cursor).toLocaleString()}
        </span>
        <label className="ml-auto flex items-center gap-2 text-xs text-slate-300">
          <input
            checked={followIncident}
            onChange={(event) => onFollowChange(event.target.checked)}
            type="checkbox"
          />{' '}
          Follow Incident
        </label>
        <select
          aria-label="Jump to replay marker"
          className="h-8 max-w-64 rounded border border-white/15 bg-slate-900 px-2 text-xs text-slate-200"
          defaultValue=""
          onChange={(event) => {
            const marker = markers.find((candidate) => candidate.id === event.target.value)
            if (marker) onMarker(marker)
            event.target.value = ''
          }}
        >
          <option value="">Jump to marker…</option>
          {markers.map((marker) => (
            <option key={marker.id} value={marker.id}>
              {new Date(marker.at).toLocaleTimeString()} · {marker.label}
            </option>
          ))}
        </select>
      </div>
      <input
        aria-label="Replay timeline"
        className="mt-3 w-full accent-amber-400"
        max={to}
        min={from}
        onChange={(event) => onCursorChange(Number(event.target.value))}
        step="1000"
        type="range"
        value={cursor}
      />
      <div className="mt-2 flex items-center gap-1 text-xs text-slate-400">
        <span>{new Date(from).toLocaleTimeString()}</span>
        <div className="mx-auto flex gap-1">
          {[0.5, 1, 2, 4].map((candidate) => (
            <button
              aria-pressed={speed === candidate}
              className={`rounded px-2 py-1 font-mono ${speed === candidate ? 'bg-amber-400/20 text-amber-200' : 'hover:bg-white/10'}`}
              key={candidate}
              onClick={() => onSpeedChange(candidate)}
              type="button"
            >
              {candidate}×
            </button>
          ))}
        </div>
        <span>{new Date(to).toLocaleTimeString()}</span>
      </div>
    </div>
  )
}
