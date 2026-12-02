'use client'
import { useEffect, useState } from 'react'

export type Catalog = {
  mode: 'fake' | 'openai' | 'gateway'
  models: { id: string; provider: string; billing: string; quota: number | null }[]
  paidAllowed: boolean
  usage?: { tokens: number; responses: number; unknown: number; sampled: number; truncated: boolean; byModel: { model: string; tokens: number }[] } | null
}
export function useModelCatalog(localCatalog?: Catalog) {
  const [data, setData] = useState<Catalog | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (localCatalog) return
    const abort = new AbortController()
    fetch('/api/models', { signal: abort.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Catálogo indisponível.')
        return await response.json() as Catalog
      })
      .then(value => { if (!abort.signal.aborted) { setData(value); setError('') } })
      .catch(() => { if (!abort.signal.aborted) { setData(null); setError('Não foi possível consultar o catálogo.') } })
    return () => abort.abort()
  }, [revision, localCatalog])
  return { data: localCatalog ?? data, error: localCatalog ? '' : error, refresh: () => setRevision(value => value + 1) }
}
export function billingLabel(value: string) {
  return value === 'free-configured' ? 'Gratuidade declarada' : value === 'paid' ? 'API paga' : 'Simulação'
}
