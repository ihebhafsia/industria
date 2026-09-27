import { LoadingState } from '@/components/common/loading-state'

export default function AppLoading() {
  return (
    <div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8">
      <LoadingState />
    </div>
  )
}
