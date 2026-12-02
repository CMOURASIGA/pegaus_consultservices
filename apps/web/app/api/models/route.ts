import { NextResponse } from 'next/server'
import { getVerifiedIdentity } from '../../../lib/auth/server'
import { modelCatalog } from '../../../lib/chat/model-runtime'
import { AppError } from '@pegasus/shared'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export async function GET() {
  try {
    await getVerifiedIdentity()
    return NextResponse.json(modelCatalog(), {headers:{'Cache-Control':'no-store'}})
  } catch (error) {
    return NextResponse.json({error:{code:error instanceof AppError ? error.code : 'CATALOG_UNAVAILABLE',message:'Catálogo indisponível.'}}, {status:error instanceof AppError ? error.status : 503})
  }
}
