import { Html } from '@react-three/drei'

export function AssetLabel({
  code,
  height,
  hovered,
  name,
  selected,
}: {
  code: string
  height: number
  hovered: boolean
  name: string
  selected: boolean
}) {
  return (
    <Html
      center
      distanceFactor={13}
      position={[0, height + 0.55, 0]}
      style={{ pointerEvents: 'none' }}
      zIndexRange={[20, 0]}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none rounded-md border px-2 py-1 font-sans whitespace-nowrap shadow-lg transition-colors ${
          selected
            ? 'border-blue-300/70 bg-slate-950/95 text-white'
            : hovered
              ? 'border-white/35 bg-slate-900/92 text-white'
              : 'border-white/15 bg-slate-950/78 text-slate-200'
        }`}
      >
        <span className="font-mono text-[0.625rem] font-semibold tracking-[0.07em] text-blue-300">
          {code}
        </span>
        <span className="ml-2 text-[0.6875rem] font-medium">{name}</span>
      </div>
    </Html>
  )
}
