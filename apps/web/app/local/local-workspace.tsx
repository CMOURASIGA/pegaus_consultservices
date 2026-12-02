'use client'
import {useEffect,useState,useRef} from 'react'
import {useRouter} from 'next/navigation'
import {WorkspaceHome,AgentAvatar,type View} from '../app/workspace-home'
import {AGENTS,isAgent,type AgentId} from '../app/workspace-assets'
import {usePegasusTheme} from '../pegasus-header'
import {billingLabel,type Catalog} from '../app/workspace-catalog'
import {emptyLocal,parseLocal,writeLocal,STORAGE_KEY,type LocalData,type LocalMessage} from '../../lib/local/store'

type Params={view?:string;agent?:string;model?:string;conversation?:string;message?:string}
type Collection='memories'|'tasks'|'documents'|'approvals'
const views:View[]=['home','chat','agents','models','development','memory','tasks','files','voice','security','integrations','reports','settings']
const stamp=()=>new Date().toISOString()
const id=()=>crypto.randomUUID()
const fmt=(s:string)=>new Date(s).toLocaleString('pt-BR')
const labels={memories:'Memória',tasks:'Tarefas',documents:'Arquivos e anotações',approvals:'Aprovações simuladas'}
export function LocalWorkspace({catalog,params}:{catalog:Catalog;params:Params}){
  const router=useRouter()
  const {theme,toggleTheme}=usePegasusTheme()
  const [data,setData]=useState<LocalData>(emptyLocal)
  const latest=useRef(data)
  const [ready,setReady]=useState(false)
  const [online,setOnline]=useState(true)
  useEffect(()=>{const update=()=>setOnline(navigator.onLine);const frame=requestAnimationFrame(update);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{cancelAnimationFrame(frame);window.removeEventListener('online',update);window.removeEventListener('offline',update)}},[])
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [draft,setDraft]=useState(params.message??'')
  const [agent,setAgent]=useState<AgentId>(isAgent(params.agent)?params.agent:'core')
  const [model,setModel]=useState(params.model??'')
  const [activeId,setActiveId]=useState(params.conversation??'')
  const [title,setTitle]=useState('')
  const [body,setBody]=useState('')
  const [priority,setPriority]=useState<'Normal'|'Alta'|'Crítica'>('Normal')
  const [editing,setEditing]=useState('')
  const [name,setName]=useState('')
  const request=useRef<AbortController|null>(null)
  const view=views.includes(params.view as View)?params.view as View:'home'
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
      try{
        const raw=localStorage.getItem(STORAGE_KEY)
        const value=raw?parseLocal(raw):emptyLocal()
        latest.current=value;setData(value);setName(value.name);setReady(true)
      }catch{setNotice('Não foi possível ler os dados locais. Nenhum dado foi sobrescrito. Exporte o armazenamento pelo navegador antes de limpar.')}
    })
    return()=>cancelAnimationFrame(frame)
  },[])
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
      setDraft(params.message??'');setAgent(isAgent(params.agent)?params.agent:'core');setModel(params.model??'');setActiveId(params.conversation??'');setTitle('');setBody('');setEditing('')
    })
    return()=>cancelAnimationFrame(frame)
  },[params.view,params.message,params.agent,params.model,params.conversation])
  useEffect(()=>()=>request.current?.abort(),[])
  function commit(next:LocalData){
    try{writeLocal(localStorage,next);latest.current=next;setData(next);setNotice('');return true}
    catch{setNotice('Não foi possível gravar os dados locais. Verifique o limite de armazenamento e exporte seus registros.');return false}
  }
  function navigate(next:View){router.push('/local?view='+next)}
  const active=data.conversations.find(c=>c.id===activeId)
  async function send(){
    const content=draft.trim()
    if(!ready||!content||busy)return
    if(model&&!catalog.models.some(m=>m.id===model)){setNotice('Escolha um modelo autorizado.');return}
    const current=latest.current
    const existing=current.conversations.find(c=>c.id===activeId)
    if(!existing&&current.conversations.length>=100){setNotice('Limite de conversas atingido.');return}
    const conversation=existing??{id:id(),title:content.slice(0,56),updatedAt:stamp(),messages:[]}
    if(conversation.messages.length>198){setNotice('Limite de mensagens atingido. Abra uma nova conversa.');return}
    const history=conversation.messages.slice(-12).map(m=>({role:m.role,content:m.content.slice(0,4000)}))
    const user:LocalMessage={id:id(),role:'user',content,agent,createdAt:stamp()}
    const pending={...conversation,updatedAt:stamp(),messages:[...conversation.messages,user]}
    if(!commit({...current,conversations:[pending,...current.conversations.filter(c=>c.id!==pending.id)]}))return
    setActiveId(pending.id);setDraft('');setBusy(true)
    const abort=new AbortController();request.current=abort
    try{
      const response=await fetch('/api/local/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content,agent,model:model||undefined,history,memories:current.memories.slice(0,10).map(m=>(m.title+': '+m.content).slice(0,1000))}),signal:abort.signal})
      const result=await response.json()
      if(!response.ok||typeof result.content!=='string')throw Error(result.error||'Resposta indisponível.')
      const answer:LocalMessage={id:id(),role:'assistant',content:result.content.slice(0,12000),agent,model:result.model,provider:result.provider,tokens:Number.isSafeInteger(result.usage?.totalUnits)&&result.usage.totalUnits>=0?result.usage.totalUnits:undefined,simulated:result.simulated===true,createdAt:stamp()}
      const fresh=latest.current
      const target=fresh.conversations.find(c=>c.id===pending.id)
      if(target)commit({...fresh,conversations:fresh.conversations.map(c=>c.id===pending.id?{...c,updatedAt:stamp(),messages:[...c.messages,answer]}:c)})
    }catch(error){setNotice(abort.signal.aborted?'Resposta cancelada. Sua mensagem foi preservada.':error instanceof Error?error.message:'Falha na resposta.')}
    finally{setBusy(false);request.current=null}
  }
  function remove(collection:Collection,itemId:string){
    const current=latest.current
    if(!window.confirm('Excluir este registro local?'))return
    if(collection==='memories')commit({...current,memories:current.memories.filter(x=>x.id!==itemId)})
    if(collection==='documents')commit({...current,documents:current.documents.filter(x=>x.id!==itemId)})
    if(collection==='tasks')commit({...current,tasks:current.tasks.filter(x=>x.id!==itemId)})
    if(collection==='approvals')commit({...current,approvals:current.approvals.filter(x=>x.id!==itemId)})
  }
  function save(collection:Collection){
    if(!title.trim()||!ready)return
    const current=latest.current
    const entry={id:editing||id(),title:title.trim(),content:body.trim(),updatedAt:stamp()}
    const replace=<T extends {id:string}>(items:T[],item:T)=>[item,...items.filter(x=>x.id!==item.id)]
    let next:LocalData
    if(collection==='tasks')next={...current,tasks:replace(current.tasks,{...entry,priority,done:current.tasks.find(x=>x.id===editing)?.done??false})}
    else if(collection==='approvals')next={...current,approvals:replace(current.approvals,{...entry,status:'Pendente'})}
    else if(collection==='memories')next={...current,memories:replace(current.memories,entry)}
    else next={...current,documents:replace(current.documents,entry)}
    if(commit(next)){setTitle('');setBody('');setEditing('')}
  }
  const records=(collection:Collection)=><section className="pw-panel pl-form">
    <h2>{labels[collection]}</h2><p>{collection==='approvals'?'Somente registros de teste. Aprovar não executa comandos.':'Os registros ficam apenas neste navegador.'}</p>
    <form onSubmit={e=>{e.preventDefault();save(collection)}}>
      <label>Título<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={200}/></label>
      <label>{collection==='documents'?'Conteúdo textual / referência':'Descrição'}<textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={12000} rows={4}/></label>
      {collection==='tasks'&&<label>Prioridade<select value={priority} onChange={e=>setPriority(e.target.value as typeof priority)}><option>Normal</option><option>Alta</option><option>Crítica</option></select></label>}
      <div className="pl-actions"><button type="submit" className="pw-primary">{editing?'Salvar alterações':'Adicionar'}</button>{editing&&<button type="button" onClick={()=>{setEditing('');setTitle('');setBody('')}}>Cancelar</button>}</div>
    </form>
    {data[collection].map(item=><article key={item.id} className="pl-record"><div className="pw-heading"><b>{item.title}</b><small>{fmt(item.updatedAt)}</small></div><p>{item.content}</p><div className="pl-actions">
      {'done' in item&&<button onClick={()=>commit({...latest.current,tasks:latest.current.tasks.map(t=>t.id===item.id?{...t,done:!t.done,updatedAt:stamp()}:t)})}>{item.done?'Reabrir':'Concluir'} · {item.priority}</button>}
      {'status' in item&&<><span className="pw-tag">{item.status}</span>{item.status==='Pendente'&&<>{(['Aprovada','Reprovada'] as const).map(status=><button key={status} onClick={()=>commit({...latest.current,approvals:latest.current.approvals.map(a=>a.id===item.id?{...a,status,updatedAt:stamp()}:a)})}>{status==='Aprovada'?'Aprovar':'Reprovar'}</button>)}</>}</>}
      <button onClick={()=>{setTitle(item.title);setBody(item.content);setEditing(item.id);if('priority' in item)setPriority(item.priority)}}>Editar</button><button onClick={()=>remove(collection,item.id)}>Excluir</button></div></article>)}
    {!data[collection].length&&<p>Nenhum registro local.</p>}
  </section>
  function backup(){
    const blob=new Blob([JSON.stringify(latest.current,null,2)],{type:'application/json'})
    const url=URL.createObjectURL(blob)
    const a=document.createElement('a');a.href=url;a.download='pegasus-local-backup.json';a.click();URL.revokeObjectURL(url)
  }
  async function restore(file:File){
    try{if(file.size>4_000_000)throw Error('Arquivo muito grande.');const next=parseLocal(await file.text());if(window.confirm('Substituir os registros locais pelo backup?')&&commit(next))setName(next.name)}
    catch{setNotice('Backup inválido ou maior que o limite. Nenhum dado foi alterado.')}
  }
  const measured=data.conversations.flatMap(c=>c.messages).filter(m=>m.role==='assistant'&&!m.simulated)
  const byModel=new Map<string,number>()
  measured.forEach(m=>{if(m.tokens!==undefined)byModel.set(m.model??'Desconhecido',(byModel.get(m.model??'Desconhecido')??0)+m.tokens)})
  const month=new Date().toISOString().slice(0,7)
  const monthly=measured.filter(m=>m.createdAt.startsWith(month))
  const monthlyModels=new Map<string,number>()
  monthly.forEach(m=>{if(m.tokens!==undefined)monthlyModels.set(m.model??'Desconhecido',(monthlyModels.get(m.model??'Desconhecido')??0)+m.tokens)})
  const localCatalog:Catalog={...catalog,usage:{tokens:monthly.reduce((s,m)=>s+(m.tokens??0),0),responses:monthly.filter(m=>m.tokens!==undefined).length,unknown:monthly.filter(m=>m.tokens===undefined).length,sampled:monthly.length,truncated:false,byModel:[...monthlyModels].map(([model,tokens])=>({model,tokens}))}}
  let content:React.ReactNode=undefined
  if(!ready)content=<section className="pw-panel"><h2>Carregando armazenamento local</h2><p>{notice||'Preparando seu workspace.'}</p></section>
  else if(view==='chat')content=<section className="pw-panel pl-form"><div className="pw-heading"><h2>Conversas locais</h2><button disabled={busy} onClick={()=>{setActiveId('');setDraft('');router.push('/local?view=chat')}}>Nova conversa</button></div><div className="pl-chat"><aside>{data.conversations.map(c=><button disabled={busy} key={c.id} className={c.id===activeId?'pl-active':''} onClick={()=>{setActiveId(c.id);router.push('/local?view=chat&conversation='+encodeURIComponent(c.id))}}>{c.title}</button>)}</aside><div className="pl-form"><div className="pl-actions"><AgentAvatar agent={agent} className="pw-chat-avatar"/><label>Agente<select value={agent} disabled={busy} onChange={e=>{if(isAgent(e.target.value))setAgent(e.target.value)}}>{AGENTS.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Modelo<select value={model} disabled={busy} onChange={e=>setModel(e.target.value)}><option value="">Automático</option>{catalog.models.map(m=><option key={m.id} value={m.id}>{m.id} · {billingLabel(m.billing)}</option>)}</select></label></div><div className="pl-messages" aria-live="polite">{active?.messages.map(m=><article className={'pl-message '+m.role} key={m.id}><b>{m.role==='user'?'Você':AGENTS.find(a=>a.id===m.agent)?.name??'Pegasus'}</b><small>{m.simulated?'Simulação':m.model??''}{m.tokens!==undefined&&!m.simulated?' · '+m.tokens+' tokens':''}</small><p>{m.content}</p>{m.role==='assistant'&&<button onClick={()=>{if('speechSynthesis' in window){const u=new SpeechSynthesisUtterance(m.content);u.lang='pt-BR';window.speechSynthesis.speak(u)}}}>Ler resposta</button>}</article>)}{busy&&<p>Processando...</p>}{!active&&<p>Inicie uma conversa de teste.</p>}</div><form onSubmit={e=>{e.preventDefault();void send()}}><textarea aria-label="Mensagem" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={12000} rows={4} placeholder="Escreva sua mensagem..." disabled={busy}/><div className="pl-actions"><button className="pw-primary" disabled={busy||!draft.trim()||!catalog.models.length}>Enviar</button>{busy&&<button type="button" onClick={()=>request.current?.abort()}>Cancelar</button>}</div></form>{active&&<button disabled={busy} onClick={()=>{if(window.confirm('Excluir esta conversa?')&&commit({...latest.current,conversations:latest.current.conversations.filter(c=>c.id!==active.id)}))setActiveId('')}}>Excluir conversa</button>}</div></div></section>
  else if(view==='memory')content=records('memories')
  else if(view==='tasks')content=records('tasks')
  else if(view==='files')content=records('documents')
  else if(view==='security')content=records('approvals')
  else if(view==='voice')content=<section className="pw-panel pl-form"><h2>Voz local</h2><p>Teste a leitura de texto com a síntese de voz do navegador. A transcrição de microfone ainda não está integrada ao modo local.</p><textarea value={body} onChange={e=>setBody(e.target.value)} placeholder="Texto para leitura" maxLength={4000}/><div className="pl-actions"><button onClick={()=>{if('speechSynthesis' in window){const u=new SpeechSynthesisUtterance(body);u.lang='pt-BR';window.speechSynthesis.speak(u)}else setNotice('Síntese de voz indisponível.')}} disabled={!body.trim()}>Ler em voz alta</button><button onClick={()=>window.speechSynthesis?.cancel()}>Parar</button></div></section>
  else if(view==='settings')content=<section className="pw-panel pl-form"><h2>Configurações locais</h2><p>Sem autenticação e sem Supabase. Não use informações sensíveis. Os dados não são criptografados pelo Pegasus.</p><label>Nome de exibição<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label><button onClick={()=>commit({...latest.current,name:name.trim()||'Usuário local'})}>Salvar nome</button><div className="pl-actions"><button onClick={toggleTheme}>Alternar tema</button><button onClick={backup}>Exportar JSON</button><label>Importar backup<input type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files?.[0];if(f)void restore(f);e.target.value=''}}/></label><button disabled={busy} onClick={()=>{if(window.confirm('Apagar todos os registros locais do Pegasus? Exporte antes.')){const next=emptyLocal();if(commit(next)){setName(next.name);setActiveId('')}}}}>Limpar dados locais</button></div><p>Para voltar ao Supabase, remova PEGASUS_STORAGE_MODE=local, restaure a configuração de autenticação e reinicie o servidor. O backup é um formato de intercâmbio, não uma importação automática no banco.</p></section>
  else if(view==='development')content=<section className="pw-panel pl-form"><h2>Desenvolvimento local</h2><p>Use Builder, Planner e Reviewer para propostas de código e validação. Registre aprovações em Segurança. Não há acesso ao terminal ou ao sistema de arquivos.</p><div className="pw-dev-flow">{AGENTS.filter(a=>['planner','builder','reviewer','guard'].includes(a.id)).map(a=><button key={a.id} onClick={()=>router.push('/local?view=chat&agent='+a.id)}><AgentAvatar agent={a.id}/><b>{a.name}</b><p>{a.description}</p></button>)}</div><button onClick={()=>navigate('security')}>Aprovações simuladas</button></section>
  else if(view==='reports')content=<section className="pw-panel"><h2>Uso local de IA</h2><p>{data.conversations.length} conversas · {measured.length} respostas reais · {data.conversations.flatMap(c=>c.messages).filter(m=>m.simulated).length} respostas simuladas</p>{[...byModel].map(([name,tokens])=><div className="pw-row" key={name}><span>{name}</span><b>{tokens} tokens medidos</b></div>)}<p>Sem estimativa de cotas ou cobranças. Apenas respostas registradas neste navegador.</p></section>
  const context={importantNow:data.tasks.filter(t=>!t.done&&t.priority!=='Normal').map(t=>({id:t.id,title:t.title,detail:t.content,label:t.priority})),tasks:data.tasks.filter(t=>!t.done).map(t=>({id:t.id,title:t.title,detail:t.content,label:t.priority})),memories:data.memories.slice(0,4).map(m=>({id:m.id,content:m.content||m.title,provenance:'Registro local · '+fmt(m.updatedAt)})),taskError:false,memoryError:false}
  return <><WorkspaceHome displayName={data.name} context={context} conversations={data.conversations.map(c=>({id:c.id,title:c.title,updatedAt:c.updatedAt}))} theme={theme} onToggleTheme={toggleTheme} online={online} local={{view,catalog:localCatalog,content}}/>{notice&&<div className="pl-notice" role="alert">{notice}<button onClick={()=>setNotice('')}>Fechar</button></div>}</>
}
