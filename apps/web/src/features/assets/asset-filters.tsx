import { Button } from '@industria/ui'
import { RotateCcw } from 'lucide-react'

import type {
  AssetCriticality,
  AssetTypeSummary,
  OperationalStatus,
  SiteSummary,
  ZoneSummary,
} from '@/lib/api/contracts'

import { FilterBar } from '@/components/common/filter-bar'
import { Search } from '@/components/common/search'

const selectClassName =
  'h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'

export function AssetFilters({
  assetTypeId,
  criticality,
  hasActiveFilters,
  onClear,
  onCriticalityChange,
  onQueryChange,
  onSiteChange,
  onStatusChange,
  onTypeChange,
  onZoneChange,
  query,
  resultLabel,
  siteId,
  sites,
  status,
  types,
  zoneId,
  zones,
}: {
  assetTypeId: string
  criticality: AssetCriticality | 'ALL'
  hasActiveFilters: boolean
  onClear(): void
  onCriticalityChange(value: AssetCriticality | 'ALL'): void
  onQueryChange(value: string): void
  onSiteChange(value: string): void
  onStatusChange(value: OperationalStatus | 'ALL'): void
  onTypeChange(value: string): void
  onZoneChange(value: string): void
  query: string
  resultLabel: string
  siteId: string
  sites: readonly SiteSummary[]
  status: OperationalStatus | 'ALL'
  types: readonly AssetTypeSummary[]
  zoneId: string
  zones: readonly ZoneSummary[]
}) {
  return (
    <FilterBar resultLabel={resultLabel}>
      <Search
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Search code, name, type, or serial…"
        value={query}
      />
      <label>
        <span className="sr-only">Site</span>
        <select
          className={selectClassName}
          onChange={(event) => onSiteChange(event.target.value)}
          value={siteId}
        >
          {sites.map((site) => (
            <option key={site.id} value={site.id}>
              {site.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr-only">Asset type</span>
        <select
          className={selectClassName}
          onChange={(event) => onTypeChange(event.target.value)}
          value={assetTypeId}
        >
          <option value="ALL">All types</option>
          {types.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr-only">Operational status</span>
        <select
          className={selectClassName}
          onChange={(event) => onStatusChange(event.target.value as OperationalStatus | 'ALL')}
          value={status}
        >
          <option value="ALL">All conditions</option>
          <option value="RUNNING">Running</option>
          <option value="STOPPED">Stopped</option>
          <option value="WARNING">Warning</option>
          <option value="FAULT">Fault</option>
          <option value="MAINTENANCE">Maintenance</option>
          <option value="OFFLINE">Offline</option>
        </select>
      </label>
      <label>
        <span className="sr-only">Criticality</span>
        <select
          className={selectClassName}
          onChange={(event) => onCriticalityChange(event.target.value as AssetCriticality | 'ALL')}
          value={criticality}
        >
          <option value="ALL">All criticalities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
      </label>
      <label>
        <span className="sr-only">Zone</span>
        <select
          className={selectClassName}
          onChange={(event) => onZoneChange(event.target.value)}
          value={zoneId}
        >
          <option value="ALL">All zones</option>
          {zones.map((zone) => (
            <option key={zone.id} value={zone.id}>
              {zone.name}
            </option>
          ))}
        </select>
      </label>
      {hasActiveFilters ? (
        <Button onClick={onClear} size="sm" variant="ghost">
          <RotateCcw aria-hidden="true" className="size-3.5" />
          Reset
        </Button>
      ) : null}
    </FilterBar>
  )
}
