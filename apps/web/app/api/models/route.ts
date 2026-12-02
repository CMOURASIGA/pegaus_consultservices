import { NextResponse } from 'next/server'
import { getVerifiedIdentity } from '../../../lib/auth/server'
import { modelCatalog } from '../../../lib/chat/model-runtime'
import { AppError } from '@pegasus/shared'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export async function GET() {
  try {
    const identity = await getVerifiedIdentity()
    const now = new Date()
    const start = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString()
    const {data,error} = await identity.supabase.from('messages').select('model_provider, model_name, metadata').eq('owner_id',identity.claims.sub!).eq('role','assistant').gte('created_at',start).order('created_at',{ascending:false}).limit(1001)
    const rows = Array.isArray(data) ? data.slice(0,1000) : []
    let tokens = 0, responses = 0, unknown = 0
    const totals = new Map<string,number>()
    for (const row of rows) {
      if (!row.model_provider || !row.model_name || row.model_provider === 'pegasus-fake' || row.model_provider === 'pegasus-live-information' || row.model_provider === 'pegasus-memory') continue
      const measured = row.metadata?.usage?.unit === 'tokens' ? row.metadata.usage.totalUnits : undefined
      if (typeof measured !== 'number' || !Number.isSafeInteger(measured) || measured < 0) { unknown++; continue }
      tokens += measured; responses++
      const model = String(row.model_name)
      totals.set(model,(totals.get(model) ?? 0)+measured)
    }
    const usage = error ? null : { tokens, responses, unknown, sampled:rows.length, truncated:(data?.length ?? 0)>1000, byModel:[...totals].map(([model,tokens])=>({model,tokens})).sort((a,b)=>b.tokens-a.tokens) }
    return NextResponse.json({...modelCatalog(),usage}, {headers:{'Cache-Control':'no-store'}})
  } catch (error) {
    return NextResponse.json({error:{code:error instanceof AppError ? error.code : 'CATALOG_UNAVAILABLE',message:'Catálogo indisponível.'}}, {status:error instanceof AppError ? error.status : 503})
  }
}
