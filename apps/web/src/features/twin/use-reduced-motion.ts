'use client'

import { useEffect, useState } from 'react'

export function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const synchronize = () => setReducedMotion(query.matches)
    synchronize()
    query.addEventListener('change', synchronize)
    return () => query.removeEventListener('change', synchronize)
  }, [])

  return reducedMotion
}
