'use client'
import {useEffect,useState,useRef} from 'react'
import {useRouter} from 'next/navigation'
import {WorkspaceHome,AgentAvatar,type View} from '../app/workspace-home'
import {AGENTS,isAgent,type AgentId} from '../app/workspace-assets'
import {usePegasusTheme} from '../pegasus-header'
import {billingLabel,type Catalog} from '../app/workspace-catalog'
import {emptyLocal,parseLocal,writeLocal,STORAGE_KEY,type LocalData,type LocalMessage} from '../../lib/local/store'

type Params={view?:string;agent?:string;model?:string;conversation?:string;message?:string}
type GatewayResult={status:'reachable'|'unavailable'|'invalid';mode:string;models:{id:string;authorized:boolean}[];missing:string[];note:string}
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
  const [checkingGateway,setCheckingGateway]=useState(false)
  const [gateway,setGateway]=useState<GatewayResult|null>(null)
  const [gatewayError,setGatewayError]=useState('')
  const [historyHidden,setHistoryHidden]=useState(false)
  const [drawer,setDrawer]=useState(false)
  const [recordSearch,setRecordSearch]=useState('')
  const [taskFilter,setTaskFilter]=useState('all')
  const messageList=useRef<HTMLDivElement>(null)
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
      setDraft(params.message??'');setAgent(isAgent(params.agent)?params.agent:'core');setModel(params.model??'');setActiveId(params.conversation??'');setTitle('');setBody('');setEditing('');setDrawer(false);setRecordSearch('');setTaskFilter('all');setPriority('Normal')
    })
    return()=>cancelAnimationFrame(frame)
  },[params.view,params.message,params.agent,params.model,params.conversation])
  useEffect(()=>()=>request.current?.abort(),[])
  function commit(next:LocalData){
    try{writeLocal(localStorage,next);latest.current=next;setData(next);setNotice('');return true}
    catch{setNotice('Não foi possível gravar os dados locais. Verifique o limite de armazenamento e exporte seus registros.');return false}
  }
  async function checkGateway(){
    setCheckingGateway(true);setGatewayError('');setGateway(null)
    try{const response=await fetch('/api/local/gateway',{method:'POST',cache:'no-store'});const result=await response.json();if(!response.ok||!Array.isArray(result.models))throw Error(result.error||'Falha no diagnóstico.');setGateway(result as GatewayResult)}catch{setGatewayError('Não foi possível consultar o gateway local.')}finally{setCheckingGateway(false)}
  }
  function navigate(next:View){router.push('/local?view='+next)}
  const active=data.conversations.find(c=>c.id===activeId)
  useEffect(()=>{if(view==='chat'&&messageList.current)messageList.current.scrollTop=messageList.current.scrollHeight},[view,activeId,active?.messages.length,busy])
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
    if(commit(next)){setTitle('');setBody('');setEditing('');setPriority('Normal');setDrawer(false)}
  }
  const collection:Collection | undefined = view==='memory'?'memories':view==='tasks'?'tasks':view==='files'?'documents':view==='security'?'approvals':undefined
  const visibleRecords=collection?data[collection].filter(item=>(item.title+' '+item.content).toLocaleLowerCase('pt-BR').includes(recordSearch.trim().toLocaleLowerCase('pt-BR'))&&(!('done' in item)||taskFilter==='all'||(taskFilter==='open'&&!item.done)||(taskFilter==='done'&&item.done)||(taskFilter==='priority'&&!item.done&&item.priority!=='Normal'))):[]
  const records=collection?<section className="pw-panel pl-form">
    <div className="pw-heading"><h2>{labels[collection]}</h2><button className="pw-primary" onClick={()=>{setTitle('');setBody('');setEditing('');setPriority('Normal');setDrawer(true)}}>+ Novo registro</button></div><p>{collection==='approvals'?'Somente registros de teste. Aprovar não executa comandos.':'Os registros ficam apenas neste navegador.'}</p>
    {collection==='tasks'&&<div className="pl-kpis">{[{label:'Abertas',value:data.tasks.filter(t=>!t.done).length},{label:'Concluídas',value:data.tasks.filter(t=>t.done).length},{label:'Prioritárias abertas',value:data.tasks.filter(t=>!t.done&&t.priority!=='Normal').length}].map(k=><div className="pl-kpi" key={k.label}><small>{k.label}</small><strong>{k.value}</strong></div>)}</div>}
    <div className="pl-filter-bar"><input aria-label="Pesquisar registros" placeholder="Pesquisar registros..." value={recordSearch} onChange={e=>setRecordSearch(e.target.value)}/>{collection==='tasks'&&<select aria-label="Filtrar tarefas" value={taskFilter} onChange={e=>setTaskFilter(e.target.value)}><option value="all">Todas</option><option value="open">Abertas</option><option value="done">Concluídas</option><option value="priority">Prioritárias abertas</option></select>}</div>
    {drawer&&<dialog className="pl-drawer" aria-labelledby="pl-drawer-title" ref={node=>{if(node&&!node.open)node.showModal()}} onCancel={()=>setDrawer(false)}><div className="pw-heading"><h2 id="pl-drawer-title">{editing?'Editar registro':'Novo registro'}</h2><button onClick={()=>setDrawer(false)} aria-label="Fechar formulário">Fechar</button></div><form onSubmit={e=>{e.preventDefault();save(collection)}}>
      <label>Título<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={200}/></label>
      <label>{collection==='documents'?'Conteúdo textual / referência':'Descrição'}<textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={12000} rows={4}/></label>
      {collection==='tasks'&&<label>Prioridade<select value={priority} onChange={e=>setPriority(e.target.value as typeof priority)}><option>Normal</option><option>Alta</option><option>Crítica</option></select></label>}
      <div className="pl-actions"><button type="submit" className="pw-primary">{editing?'Salvar alterações':'Adicionar'}</button><button type="button" onClick={()=>setDrawer(false)}>Cancelar</button></div>
    </form></dialog>}
    <div className="pl-record-list">{visibleRecords.map(item=><article key={item.id} className="pl-record"><div className="pw-heading"><b>{item.title}</b><small>{fmt(item.updatedAt)}</small></div><p>{item.content}</p><div className="pl-actions">
      {'done' in item&&<><span className={'pw-tag '+(item.done?'':'pl-neutral')}>{item.done?'Concluída':'Aberta'}</span><span className={'pw-tag '+(item.priority==='Crítica'?'pl-priority-critical':item.priority==='Alta'?'pl-priority-high':'pl-neutral')}>Prioridade {item.priority}</span><button onClick={()=>commit({...latest.current,tasks:latest.current.tasks.map(t=>t.id===item.id?{...t,done:!t.done,updatedAt:stamp()}:t)})}>{item.done?'Reabrir':'Concluir'}</button></>}
      {'status' in item&&<><span className="pw-tag">{item.status}</span>{item.status==='Pendente'&&<>{(['Aprovada','Reprovada'] as const).map(status=><button key={status} onClick={()=>commit({...latest.current,approvals:latest.current.approvals.map(a=>a.id===item.id?{...a,status,updatedAt:stamp()}:a)})}>{status==='Aprovada'?'Aprovar':'Reprovar'}</button>)}</>}</>}
      <button onClick={()=>{setTitle(item.title);setBody(item.content);setEditing(item.id);if('priority' in item)setPriority(item.priority);setDrawer(true)}}>Editar</button><button onClick={()=>remove(collection,item.id)}>Excluir</button></div></article>)}
    {!visibleRecords.length&&<p>{data[collection].length?'Nenhum registro corresponde ao filtro.':'Nenhum registro local.'}</p>}</div>
  </section>:undefined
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
  else if(view==='chat')content=<section className="pw-panel pl-form pl-chat-panel"><div className="pw-heading"><h2>Conversas locais</h2><div className="pl-chat-tools"><button aria-controls="pl-history" aria-expanded={!historyHidden} onClick={()=>setHistoryHidden(v=>!v)}>{historyHidden?'Mostrar histórico':'Ocultar histórico'}</button><button disabled={busy} onClick={()=>{setActiveId('');setDraft('');router.push('/local?view=chat')}}>Nova conversa</button></div></div><div className={'pl-chat '+(historyHidden?'pl-history-hidden':'')}>{!historyHidden&&<aside id="pl-history" aria-label="Histórico de conversas">{data.conversations.map(c=><button disabled={busy} key={c.id} className={c.id===activeId?'pl-active':''} onClick={()=>{setActiveId(c.id);router.push('/local?view=chat&conversation='+encodeURIComponent(c.id))}}>{c.title}</button>)}{!data.conversations.length&&<small>Nenhuma conversa ainda.</small>}</aside>}<div className="pl-form pl-chat-main"><div className="pl-actions"><AgentAvatar agent={agent} className="pw-chat-avatar"/><label>Agente<select value={agent} disabled={busy} onChange={e=>{if(isAgent(e.target.value))setAgent(e.target.value)}}>{AGENTS.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Modelo<select value={model} disabled={busy} onChange={e=>setModel(e.target.value)}><option value="">Automático</option>{catalog.models.map(m=><option key={m.id} value={m.id}>{m.id} · {billingLabel(m.billing)}</option>)}</select></label></div><div className="pl-messages" ref={messageList} aria-live="polite">{active?.messages.map(m=><article className={'pl-message '+m.role} key={m.id}><div className="pl-message-title">{m.role==='assistant'&&<AgentAvatar agent={m.agent} className="pw-chat-avatar"/>}<b>{m.role==='user'?'Você':AGENTS.find(a=>a.id===m.agent)?.name??'Pegasus'}</b></div><small>{m.simulated?'Simulação · '+(m.model??''):m.model??''}{m.tokens!==undefined&&!m.simulated?' · '+m.tokens+' tokens':''}</small><p>{m.content}</p>{m.role==='assistant'&&<button onClick={()=>{if('speechSynthesis' in window){const u=new SpeechSynthesisUtterance(m.content);u.lang='pt-BR';window.speechSynthesis.speak(u)}}}>Ler resposta</button>}</article>)}{busy&&<p>Processando...</p>}{!active&&<p>Inicie uma conversa de teste.</p>}</div><form className="pl-composer" onSubmit={e=>{e.preventDefault();void send()}}><textarea aria-label="Mensagem" onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send()}}} value={draft} onChange={e=>setDraft(e.target.value)} maxLength={12000} rows={2} placeholder="Escreva sua mensagem..." disabled={busy}/><div className="pl-actions"><button className="pw-primary" disabled={busy||!draft.trim()||!catalog.models.length} >Enviar</button><small>Enter para enviar · Shift + Enter para nova linha</small>{busy&&<button type="button" onClick={()=>request.current?.abort()}>Cancelar</button>}</div></form>{active&&<button disabled={busy} onClick={()=>{if(window.confirm('Excluir esta conversa?')&&commit({...latest.current,conversations:latest.current.conversations.filter(c=>c.id!==active.id)}))setActiveId('')}}>Excluir conversa</button>}</div></div></section>
  else if(collection)content=records
  else if(view==='voice')content=<section className="pw-panel pl-form"><h2>Voz local</h2><div className="pl-voice-layout"><AgentAvatar/><div className="pl-form"><p>Teste a leitura de texto com a síntese de voz do navegador. A transcrição de microfone ainda não está integrada ao modo local.</p><textarea value={body} onChange={e=>setBody(e.target.value)} placeholder="Texto para leitura" maxLength={4000}/><div className="pl-actions"><button onClick={()=>{if('speechSynthesis' in window){const u=new SpeechSynthesisUtterance(body);u.lang='pt-BR';window.speechSynthesis.speak(u)}else setNotice('Síntese de voz indisponível.')}} disabled={!body.trim()}>Ler em voz alta</button><button onClick={()=>window.speechSynthesis?.cancel()}>Parar</button></div></div></div></section>
  else if(view==='integrations')content=<section className="pw-panel pl-form"><div className="pw-heading"><h2>Integrações de IA</h2><span className="pw-tag pl-neutral">{catalog.mode==='gateway'?'Gateway configurado':'Simulação'}</span></div><p>OmniRoute · servidor local compatível com a API OpenAI. O diagnóstico consulta somente o catálogo /models, sem enviar mensagens ou consumir tokens de inferência.</p><div className="pl-kpis"><div className="pl-kpi"><small>Modelos autorizados</small><strong>{catalog.mode==='gateway'?catalog.models.length:0}</strong></div><div className="pl-kpi"><small>Fallback pago no Pegasus</small><strong>Bloqueado</strong></div><div className="pl-kpi"><small>Conectividade</small><strong>{checkingGateway?'Consultando':gateway?.status==='reachable'?'Alcançável':gateway?'Não confirmado':'Não testada'}</strong></div></div><div className="pl-actions"><button className="pw-primary" disabled={checkingGateway} onClick={()=>void checkGateway()}>{checkingGateway?'Consultando...':'Testar conexão com OmniRoute'}</button><button onClick={()=>router.refresh()}>Atualizar catálogo autorizado</button></div>{gatewayError&&<p role="alert">{gatewayError}</p>}{gateway&&<><p>{gateway.note}</p>{gateway.status!=='reachable'&&<p role="status">Confira se o gateway está em execução e se a chave local foi configurada no servidor.</p>}{gateway.models.map(m=><div key={m.id} className="pw-row"><b>{m.id}</b><span className={'pw-tag '+(m.authorized?'':'pl-neutral')}>{m.authorized?'Autorizado':'Não autorizado'}</span></div>)}{gateway.missing.length>0&&<p>IDs autorizados não anunciados: {gateway.missing.join(', ')}</p>}</>}<p>Configure os IDs exatos e credenciais em apps/web/.env.local e reinicie o Pegasus. A gratuidade deve ser confirmada nos provedores e no OmniRoute. Não habilite fallback pago no gateway.</p><a href="https://github.com/cheaper-inference/OmniRoute/wiki/Quick-Start" target="_blank" rel="noreferrer">Guia oficial OmniRoute</a></section>
  else if(view==='settings')content=<section className="pw-panel pl-form"><h2>Configurações locais</h2><p>Sem autenticação e sem Supabase. Não use informações sensíveis. Os dados não são criptografados pelo Pegasus.</p><label>Nome de exibição<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label><button onClick={()=>commit({...latest.current,name:name.trim()||'Usuário local'})}>Salvar nome</button><div className="pl-actions"><button onClick={toggleTheme}>Alternar tema</button><button onClick={backup}>Exportar JSON</button><label>Importar backup<input type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files?.[0];if(f)void restore(f);e.target.value=''}}/></label><button disabled={busy} onClick={()=>{if(window.confirm('Apagar todos os registros locais do Pegasus? Exporte antes.')){const next=emptyLocal();if(commit(next)){setName(next.name);setActiveId('')}}}}>Limpar dados locais</button></div><p>Para voltar ao Supabase, remova PEGASUS_STORAGE_MODE=local, restaure a configuração de autenticação e reinicie o servidor. O backup é um formato de intercâmbio, não uma importação automática no banco.</p></section>
  else if(view==='development')content=<section className="pw-panel pl-form"><h2>Desenvolvimento local</h2><p>Use Builder, Planner e Reviewer para propostas de código e validação. Registre aprovações em Segurança. Não há acesso ao terminal ou ao sistema de arquivos.</p><div className="pw-dev-flow">{AGENTS.filter(a=>['planner','builder','reviewer','guard'].includes(a.id)).map(a=><button key={a.id} onClick={()=>router.push('/local?view=chat&agent='+a.id)}><AgentAvatar agent={a.id}/><b>{a.name}</b><p>{a.description}</p></button>)}</div><button onClick={()=>navigate('security')}>Aprovações simuladas</button></section>
  else if(view==='reports')content=<section className="pw-panel pl-form"><h2>Uso local de IA</h2><div className="pl-kpis">{[{label:'Conversas',value:data.conversations.length},{label:'Respostas reais',value:measured.length},{label:'Respostas simuladas',value:data.conversations.flatMap(c=>c.messages).filter(m=>m.simulated).length},{label:'Tokens medidos (total)',value:measured.some(m=>m.tokens!==undefined)?measured.reduce((sum,m)=>sum+(m.tokens??0),0):'Não medido'}].map(k=><div className="pl-kpi" key={k.label}><small>{k.label}</small><strong>{k.value}</strong></div>)}</div><h2>Respostas por agente</h2>{AGENTS.map(a=><div className="pw-row" key={a.id}><span>{a.name}</span><b>{data.conversations.flatMap(c=>c.messages).filter(m=>m.role==='assistant'&&m.agent===a.id).length}</b></div>)}<h2>Consumo por modelo</h2>{[...byModel].map(([name,tokens])=><div className="pw-row" key={name}><span>{name}</span><b>{tokens} tokens medidos</b></div>)}<p>Sem estimativa de cotas ou cobranças. Apenas respostas registradas neste navegador.</p></section>
  const context={importantNow:data.tasks.filter(t=>!t.done&&t.priority!=='Normal').map(t=>({id:t.id,title:t.title,detail:t.content,label:t.priority})),tasks:data.tasks.filter(t=>!t.done).map(t=>({id:t.id,title:t.title,detail:t.content,label:t.priority})),memories:data.memories.slice(0,4).map(m=>({id:m.id,content:m.content||m.title,provenance:'Registro local · '+fmt(m.updatedAt)})),taskError:false,memoryError:false}
  return <><WorkspaceHome displayName={data.name} context={context} conversations={data.conversations.map(c=>({id:c.id,title:c.title,updatedAt:c.updatedAt}))} theme={theme} onToggleTheme={toggleTheme} online={online} local={{view,catalog:localCatalog,content}}/>{notice&&<div className="pl-notice" role="alert">{notice}<button onClick={()=>setNotice('')}>Fechar</button></div>}</>
}
