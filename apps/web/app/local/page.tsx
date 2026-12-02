import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { localRequestAllowed } from '../../lib/local/access'
import { modelCatalog } from '../../lib/chat/model-runtime'
import { LocalWorkspace } from './local-workspace'
import type { Catalog } from '../app/workspace-catalog'

export const dynamic = 'force-dynamic'
export default async function LocalPage({searchParams}:{searchParams:Promise<{view?:string;agent?:string;model?:string;conversation?:string;message?:string}>}) {
  if (!localRequestAllowed(await headers())) notFound()
  let catalog:Catalog = {mode:'fake',models:[],paidAllowed:false}
  try {
    const configured=modelCatalog()
    if (configured.mode!=='openai') catalog={...configured,paidAllowed:false} as Catalog
  } catch { /* Invalid gateway configuration remains blocked. */ }
  const params=await searchParams
  return <LocalWorkspace catalog={catalog} params={params}/>
}
