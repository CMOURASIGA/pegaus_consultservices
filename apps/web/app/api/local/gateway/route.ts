import {readServerConfig} from '@pegasus/config'
import {localMutationAllowed} from '../../../../lib/local/access'
import {probeGateway} from '../../../../lib/local/gateway-probe'
import {gatewayModels} from '../../../../lib/chat/model-runtime'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function POST(request:Request){
  const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
  if(!localMutationAllowed(request.headers))return reply({error:'Modo local indisponível.'},404)
  try{
    const config=readServerConfig()
    if(config.PEGASUS_AI_PROVIDER==='openai')return reply({error:'Modo pago bloqueado.'},403)
    const probe=await probeGateway(config.PEGASUS_GATEWAY_URL,config.PEGASUS_GATEWAY_KEY)
    const allowed=gatewayModels(config).map(m=>m.model)
    return reply({status:probe.status,mode:config.PEGASUS_AI_PROVIDER,models:probe.ids.map(id=>({id,authorized:allowed.includes(id)})),missing:allowed.filter(id=>!probe.ids.includes(id)),note:'Catálogo anunciado pelo gateway; não confirma gratuidade, disponibilidade de inferência ou cotas.'})
  }catch{return reply({error:'Configuração local inválida.'},503)}
}
