import { z } from 'zod'
import { readServerConfig } from '@pegasus/config'
import { createChatCore, createConfiguredChatCore } from '../../../../lib/chat/service'
import { modelCatalog } from '../../../../lib/chat/model-runtime'
import { localMutationAllowed } from '../../../../lib/local/access'
import type { ContextPort } from '@pegasus/core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const schema = z.object({
  content: z.string().trim().min(1).max(12000),
  agent: z.enum(['core','research','planner','builder','reviewer','guard']),
  model: z.string().max(200).optional(),
  history: z.array(z.object({role:z.enum(['user','assistant']),content:z.string().max(4000)})).max(12).optional(),
  memories: z.array(z.string().max(1000)).max(10).optional(),
})
function reply(value: unknown, status=200) {
  return Response.json(value,{status,headers:{'Cache-Control':'no-store'}})
}
export async function POST(request:Request) {
  if (!localMutationAllowed(request.headers)) return reply({error:'Modo local indisponível.'},404)
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({error:'Formato inválido.'},415)
  try {
    const raw = await request.text()
    if (raw.length>80000) return reply({error:'Mensagem muito extensa.'},413)
    const parsed = schema.safeParse(JSON.parse(raw))
    if (!parsed.success) return reply({error:'Dados inválidos.'},400)
    const input = parsed.data
    const config = readServerConfig()
    if (config.PEGASUS_AI_PROVIDER === 'openai') return reply({error:'API paga bloqueada no modo local.'},403)
    const catalog = modelCatalog()
    if (!catalog.models.length || (input.model && !catalog.models.some(m=>m.id===input.model))) return reply({error:'Modelo não autorizado ou não configurado.'},400)
    const context:ContextPort = {async assemble(req) {
      return {id:req.id,items:[
        ...(input.history ?? []).map((m,i)=>({source:'local-history:'+i,classification:'internal' as const,kind:'history' as const,value:m.role+': '+m.content})),
        ...(input.memories ?? []).map((m,i)=>({source:'local-memory:'+i,classification:'internal' as const,kind:'memory' as const,value:m})),
      ]}
    }}
    const core = config.PEGASUS_AI_PROVIDER === 'fake'
      ? createChatCore('Resposta simulada do Pegasus. O fluxo local está funcionando; nenhuma LLM externa foi chamada.',context)
      : createConfiguredChatCore(context,input.model || undefined).core
    const id=crypto.randomUUID()
    const result=await core.handle({id,correlationId:id,actorId:'local-demo',agent:input.agent,input:{modality:'text',content:input.content},requirements:{capability:'balanced',quality:'standard',latency:'normal'},execution:{allowPaidModels:false,signal:request.signal}})
    return reply({content:result.content,provider:result.route.provider,model:result.route.model,usage:result.route.usage,simulated:config.PEGASUS_AI_PROVIDER==='fake'})
  } catch {
    return reply({error:'Não foi possível concluir a resposta local. Confira a configuração do gateway.'},503)
  }
}
