'use client'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { AGENTS, HD_ART, heroArtwork, agentArtwork, type AgentId } from './workspace-assets'
import { useModelCatalog, billingLabel } from './workspace-catalog'
import type { ChatConversation } from '../../lib/chat/types'

type HomeContext = {
  importantNow: Array<{ id: string; title: string; detail: string; label: string }>
  tasks: Array<{ id: string; title: string; detail: string; label: string }>
  memories: Array<{ id: string; content: string; provenance: string }>
  taskError: boolean
  memoryError: boolean
}
export type View = 'chat' | 'memory' | 'files' | 'voice' | 'security' | 'home' | 'agents' | 'models' | 'development' | 'tasks' | 'integrations' | 'reports' | 'settings'
const navigation: { id: View; label: string; icon: string }[] = [
  {id:'home',label:'Início',icon:'home'}, {id:'agents',label:'Agentes',icon:'agents'},
  {id:'models',label:'Modelos de IA',icon:'layers'}, {id:'development',label:'Desenvolvimento',icon:'code'},
  {id:'tasks',label:'Tarefas',icon:'check'}, {id:'integrations',label:'Integrações',icon:'link'},
  {id:'reports',label:'Relatórios',icon:'chart'}, {id:'settings',label:'Configurações',icon:'settings'},
]
const paths: Record<string,string> = {
  collapse:'M3 4h18v16H3z M9 4v16 M17 8l-4 4 4 4', expand:'M3 4h18v16H3z M9 4v16 M13 8l4 4-4 4', close:'M6 6l12 12 M18 6L6 18',
  home:'M3 10l9-7 9 7v10H3z M9 20v-7h6v7',chat:'M4 4h16v13H9l-5 4z',agents:'M4 8h16v12H4z M12 4v4 M8 13h1 M15 13h1 M9 17h6',
  layers:'M3 8l9-5 9 5-9 5z M3 13l9 5 9-5 M3 17l9 5 9-5',code:'M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 4l-4 16',check:'M5 3h14v18H5z M8 12l3 3 5-6',memory:'M5 4h14v16H5z M9 8h6 M9 12h6 M9 16h4',folder:'M3 6h7l2 3h9v11H3z',link:'M10 8l2-2a4 4 0 016 6l-3 3 M14 16l-2 2a4 4 0 01-6-6l3-3 M9 15l6-6',shield:'M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M8 12l3 3 5-6',chart:'M4 20h16 M6 16V9 M12 16V4 M18 16v-5',settings:'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2 M16 12a4 4 0 11-8 0 4 4 0 018 0',mic:'M9 4a3 3 0 016 0v8a3 3 0 01-6 0z M5 11v1a7 7 0 0014 0v-1 M12 19v3 M8 22h8',menu:'M3 6h18 M3 12h18 M3 18h18',search:'M16 16l5 5 M18 10a8 8 0 11-16 0 8 8 0 0116 0',arrow:'M4 12h16 M14 6l6 6-6 6',sun:'M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2 M16 12a4 4 0 11-8 0 4 4 0 018 0',
}
export function WorkspaceIcon({name}: {name:string}) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] ?? paths.layers}/></svg>
}
export function AgentAvatar({agent='core', className=''}: {agent?:string;className?:string}) {
  return <span aria-hidden="true" className={'pw-avatar '+(HD_ART?'pw-avatar-hd ':'')+className} style={agentArtwork(agent)}/>
}
function chatHref(agent:AgentId='core', model?:string) {
  const params = new URLSearchParams({agent})
  if (model) params.set('model',model)
  return '/app/chat?'+params.toString()
}
export function WorkspaceHome({displayName, context, conversations, theme, onToggleTheme, online, conversationId, local}: {
  displayName:string; context:HomeContext; conversations:ChatConversation[]; theme:'light'|'dark'; onToggleTheme:()=>void; online:boolean; conversationId?:string; local?: {view:View; catalog:import('./workspace-catalog').Catalog; content?:ReactNode}
}) {
  const [internalView,setView]=useState<View>('home')
  const router=useRouter()
  const view=local?.view ?? internalView
  const linkTo=(path:string)=>{
    if(!local) return path
    const [pathname,query]=path.split('?')
    const params=new URLSearchParams(query)
    const routes:Record<string,View>={'/app/chat':'chat','/app/voice':'voice','/memory':'memory','/knowledge':'files','/security/mfa':'security','/sessions':'security'}
    params.set('view',routes[pathname] ?? 'home')
    return '/local?'+params.toString()
  }
  const [mobile,setMobile]=useState(false)
  const [collapsed,setCollapsed]=useState(false)
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{try{setCollapsed(window.localStorage.getItem('pegasus-sidebar-collapsed')==='true')}catch{/* Storage may be unavailable. */}})
    return ()=>cancelAnimationFrame(frame)
  },[])
  function toggleSidebar(){
    const next=!collapsed
    setCollapsed(next)
    try{window.localStorage.setItem('pegasus-sidebar-collapsed',String(next))}catch{/* Keep the in-memory preference. */}
  }
  useEffect(()=>{
    if(!mobile)return
    const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setMobile(false)}
    window.addEventListener('keydown',close)
    return ()=>window.removeEventListener('keydown',close)
  },[mobile])
  const [search,setSearch]=useState('')
  const {data,error,refresh}=useModelCatalog(local?.catalog)
  const models=data?.models ?? []
  const mode=data?.mode === 'gateway' ? 'Gateway local' : data?.mode === 'openai' ? 'OpenAI · API paga' : data?.mode === 'fake' ? 'Simulação' : 'Não confirmado'
  const query=search.trim().toLocaleLowerCase('pt-BR')
  const visibleAgents=AGENTS.filter(a=>!query || (a.name+' '+a.role+' '+a.description).toLocaleLowerCase('pt-BR').includes(query))
  const visibleModels=models.filter(m=>!query || (m.id+' '+m.provider).toLocaleLowerCase('pt-BR').includes(query))
  const go=(id:View)=>{if(local) router.push('/local?view='+id); else setView(id);setMobile(false);setSearch('')}
  const voiceHref=conversationId ? '/app/voice?conversation='+encodeURIComponent(conversationId) : '/app/voice'
  const agentCards=<div className="pw-agents">{visibleAgents.map(a=><Link className="pw-agent" key={a.id} href={linkTo(chatHref(a.id))}><AgentAvatar agent={a.id}/><div><strong>{a.name}</strong><small>{a.role}</small><p>{a.description}</p></div></Link>)}{!visibleAgents.length && <p>Nenhum agente encontrado.</p>}</div>
  const modelCards=<div className="pw-models">{visibleModels.map(m=><Link className="pw-model" key={m.id} href={linkTo(chatHref('core',m.id))}><WorkspaceIcon name="layers"/><strong>{m.id}</strong><small>{m.provider}</small><span className={'pw-tag '+(m.billing==='paid'?'warning':'')}>{billingLabel(m.billing)}</span></Link>)}{!visibleModels.length && <p>{error || (!data?'Consultando configuração...':query?'Nenhum modelo encontrado.':'Nenhum modelo autorizado. Configure o gateway no servidor.')}</p>}</div>
  const usage=<><div className="pw-number">{data?.usage && data.usage.responses>0 ? data.usage.tokens.toLocaleString('pt-BR') : '—'} <small>tokens medidos</small></div><p>{data?.usage ? data.usage.responses+' respostas com medição no mês UTC. '+data.usage.unknown+' sem medição.' : 'Consumo ainda não consultado.'}</p><p className="pw-muted">Cotas externas e chamadas auxiliares não incluídas. {data?.usage?.truncated?'Amostra limitada a 1.000 respostas.':''}</p>{data?.usage?.byModel.map(item=><div className="pw-row" key={item.model}><span>{item.model}</span><b>{item.tokens.toLocaleString('pt-BR')}</b></div>)}</>
  const homeTasks=view==='home'?context.tasks.filter(t=>!context.importantNow.some(item=>item.id===t.id)):context.tasks
  const taskRows=context.taskError?<p>Não foi possível carregar as tarefas.</p>:homeTasks.length?homeTasks.map(t=><div className="pw-row" key={t.id}><div><b>{t.title}</b><small>{t.detail}</small></div><span className="pw-tag">{t.label}</span></div>):view==='home'&&context.importantNow.length?null:<p>Nenhuma tarefa aberta registrada.</p>
  return <div data-sidebar={collapsed?'compact':'expanded'} data-view={view} className={'pw-shell '+(theme==='dark'?'pw-dark ':'')+(collapsed?'pw-collapsed':'')}>
    {mobile && <button className="pw-scrim" aria-label="Fechar menu" onClick={()=>setMobile(false)}/>}
    <aside id="pegasus-sidebar" className={'pw-sidebar '+(mobile?'open':'')}>
      <div className="pw-brand"><span className="pw-brand-compact" aria-hidden="true">CS</span><span className="pw-wordmark">Consult <b>Services</b></span><small>Consult Services Tecnologia</small></div>
      <div className="pw-product"><strong>Pegasus</strong><small>Seu workspace de IA</small></div><button type="button" className="pw-drawer-close" aria-label="Fechar menu" onClick={()=>setMobile(false)}><WorkspaceIcon name="close"/></button>
      <nav aria-label="Workspace">
        <button className={view==='home'?'selected':''} aria-label="Início" title="Início" aria-current={view==='home'?'page':undefined} onClick={()=>go('home')}><WorkspaceIcon name="home"/><span className="pw-nav-label">Início</span></button>
        <Link className={view==='chat'?'selected':''} href={linkTo("/app/chat")} aria-label="Conversas" title="Conversas" aria-current={view==='chat'?'page':undefined} onClick={()=>{setMobile(false);setSearch('')}}><WorkspaceIcon name="chat"/><span className="pw-nav-label">Conversas</span></Link>
        {navigation.slice(1,4).map(n=><button key={n.id} className={view===n.id?'selected':''} aria-label={n.label} title={n.label} aria-current={view===n.id?'page':undefined} onClick={()=>go(n.id)}><WorkspaceIcon name={n.icon}/><span className="pw-nav-label">{n.label}</span></button>)}
        <Link className={view==='memory'?'selected':''} href={linkTo("/memory")} aria-label="Memória" title="Memória" aria-current={view==='memory'?'page':undefined} onClick={()=>{setMobile(false);setSearch('')}}><WorkspaceIcon name="memory"/><span className="pw-nav-label">Memória</span></Link>
        <button className={view==='tasks'?'selected':''} aria-label="Tarefas" title="Tarefas" aria-current={view==='tasks'?'page':undefined} onClick={()=>go('tasks')}><WorkspaceIcon name="check"/><span className="pw-nav-label">Tarefas</span></button>
        <Link className={view==='files'?'selected':''} href={linkTo("/knowledge")} aria-label="Arquivos" title="Arquivos" aria-current={view==='files'?'page':undefined} onClick={()=>{setMobile(false);setSearch('')}}><WorkspaceIcon name="folder"/><span className="pw-nav-label">Arquivos</span></Link>
        <button className={view==='integrations'?'selected':''} aria-label="Integrações" title="Integrações" aria-current={view==='integrations'?'page':undefined} onClick={()=>go('integrations')}><WorkspaceIcon name="link"/><span className="pw-nav-label">Integrações</span></button>
        <Link className={view==='security'?'selected':''} href={linkTo("/security/mfa")} aria-label="Segurança" title="Segurança" aria-current={view==='security'?'page':undefined} onClick={()=>{setMobile(false);setSearch('')}}><WorkspaceIcon name="shield"/><span className="pw-nav-label">Segurança</span></Link>
        {navigation.slice(-2).map(n=><button key={n.id} className={view===n.id?'selected':''} aria-label={n.label} title={n.label} aria-current={view===n.id?'page':undefined} onClick={()=>go(n.id)}><WorkspaceIcon name={n.icon}/><span className="pw-nav-label">{n.label}</span></button>)}
      </nav>
      <div className="pw-profile"><AgentAvatar/><div><b>{displayName}</b><small>{local?'LocalStorage · teste':'Workspace pessoal'}</small></div></div>
    </aside>
    <main className="pw-main">
      <header className="pw-top"><button type="button" className="pw-desktop-toggle" aria-controls="pegasus-sidebar" aria-expanded={!collapsed} aria-label={collapsed?'Expandir menu':'Recolher menu'} title={collapsed?'Expandir menu':'Recolher menu'} onClick={toggleSidebar}><WorkspaceIcon name={collapsed?'expand':'collapse'}/><span>{collapsed?'Expandir menu':'Recolher menu'}</span></button><button className="pw-mobile" aria-controls="pegasus-sidebar" aria-expanded={mobile} aria-label="Abrir menu" onClick={()=>setMobile(true)}><WorkspaceIcon name="menu"/></button><div className="pw-title"><b>Pegasus</b><small>by Consult Services</small></div>
        <label className="pw-search"><WorkspaceIcon name="search"/><input aria-label="Buscar agentes e modelos" placeholder="Buscar agentes e modelos..." value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <button aria-label="Alternar tema" onClick={onToggleTheme}><WorkspaceIcon name="sun"/></button>{local?<span className="pw-tag warning">Modo local · sem login</span>:<form action="/auth/logout" method="post"><button type="submit">Sair</button></form>}
      </header>
      <div className="pw-content">
        {local?.content && !query ? <div className="pw-page">{local.content}</div> : view==='home' && !query ? <div className="pw-dashboard">
          <div className="pw-stack">
            <section className="pw-hero"><div className={'pw-hero-image '+(HD_ART?'pw-hero-image-hd':'')} aria-hidden="true" style={{backgroundImage:'url('+heroArtwork+')'}}/><div className="pw-hero-copy"><h1>Olá, {displayName.split(' ')[0]}!</h1><p>Seu assistente pessoal para conversar, planejar, analisar e desenvolver com diferentes modelos de IA.</p><form className="pw-home-command" action={local?"/local":"/app/chat"} method="get">{local && <input type="hidden" name="view" value="chat"/>}{conversationId && <input type="hidden" name="conversation" value={conversationId}/>}<input name="message" aria-label="Pergunte ao Pegasus" maxLength={4000} placeholder="Pergunte ou peça algo ao Pegasus..." required disabled={!online}/><button type="submit" disabled={!online}>Enviar</button></form><div className="pw-hero-actions"><Link href={linkTo(chatHref())}><WorkspaceIcon name="chat"/>Conversar</Link><Link href={linkTo(chatHref('builder'))}><WorkspaceIcon name="code"/>Desenvolver</Link><Link href={linkTo(chatHref('research'))}><WorkspaceIcon name="search"/>Pesquisar</Link><Link href={linkTo(chatHref('planner'))}><WorkspaceIcon name="check"/>Planejar</Link></div></div></section>
            <section className="pw-panel"><div className="pw-heading"><h2><WorkspaceIcon name="agents"/>Agentes do Pegasus</h2><button className="pw-link" onClick={()=>go('agents')}>Ver agentes <WorkspaceIcon name="arrow"/></button></div>{agentCards}</section>
            <section className="pw-panel"><div className="pw-heading"><h2><WorkspaceIcon name="layers"/>Modelos de IA</h2><button className="pw-link" onClick={()=>go('models')}>Ver catálogo <WorkspaceIcon name="arrow"/></button></div>{modelCards}</section>
            <div className="pw-split"><section className="pw-panel"><div className="pw-heading"><h2>Conversas recentes</h2><Link className="pw-link" href={linkTo("/app/chat")}>Abrir histórico</Link></div>{conversations.slice(0,4).map(c=><Link className="pw-row" key={c.id} href={linkTo('/app/chat?conversation='+encodeURIComponent(c.id))}>{c.title || 'Conversa sem título'}<WorkspaceIcon name="arrow"/></Link>)}{!conversations.length && <p>Inicie sua primeira conversa.</p>}</section><section className="pw-panel"><div className="pw-heading"><h2>Ações rápidas</h2></div><div className="pw-quick"><Link href={linkTo(chatHref())}><WorkspaceIcon name="chat"/>Nova conversa</Link><Link href={linkTo(chatHref('builder'))}><WorkspaceIcon name="code"/>Analisar código</Link><Link href={linkTo("/knowledge")}><WorkspaceIcon name="folder"/>Documentos</Link><Link href={linkTo("/memory")}><WorkspaceIcon name="memory"/>Memória</Link><button onClick={()=>go('tasks')}><WorkspaceIcon name="check"/>Pendências</button><button onClick={()=>go('models')}><WorkspaceIcon name="layers"/>Escolher LLM</button></div></section></div>
            <section className="pw-panel"><div className="pw-heading"><h2>Contexto pessoal</h2><Link className="pw-link" href={linkTo("/memory")}>Ver memória</Link></div>{context.memoryError?<p>Memória indisponível.</p>:context.memories.length?context.memories.map(m=><div className="pw-row" key={m.id}><div><b>{m.content}</b><small>{m.provenance}</small></div></div>):<p>Nenhuma memória recente registrada.</p>}</section>
          </div>
          <aside className="pw-stack"><section className="pw-panel"><div className="pw-heading"><h2><WorkspaceIcon name="chart"/>Uso de modelos</h2></div>{usage}</section><section className="pw-panel"><div className="pw-heading"><h2><WorkspaceIcon name="shield"/>Status do sistema</h2></div><div className="pw-row"><span>Navegador</span><span className="pw-tag">{online?'Online':'Offline'}</span></div><div className="pw-row"><span>Modo de IA</span><b>{mode}</b></div><div className="pw-row"><span>Modelos cadastrados</span><b>{data?models.length:'—'}</b></div><div className="pw-row"><span>Fallback pago</span><span className="pw-tag">{data?data.paidAllowed?'Modo pago':'Bloqueado':'Não confirmado'}</span></div>{error && <p>{error}</p>}</section><section className="pw-panel"><div className="pw-heading"><h2><WorkspaceIcon name="mic"/>Assistente por voz</h2></div><div className="pw-wave" aria-hidden="true">{[8,14,24,36,21,40,30,14,26,35,19,11].map((h,i)=><i key={i} style={{height:h}}/>)}</div>{data?.mode==='gateway'&&!local?<p>Transcrição paga bloqueada neste modo.</p>:<Link className="pw-primary" href={linkTo(voiceHref)}>{local?'Testar leitura por voz':'Falar com Pegasus'}</Link>}</section><section className="pw-panel"><div className="pw-heading"><h2>Pendências</h2></div>{context.importantNow.map(item=><div className="pw-row" key={item.id}><div><b>{item.title}</b><small>{item.detail}</small></div><span className="pw-tag warning">{item.label}</span></div>)}{taskRows}</section></aside>
        </div> : <div className="pw-page">
          <div className="pw-heading"><h1>{query?'Resultados da busca':navigation.find(n=>n.id===view)?.label}</h1><button className="pw-link" onClick={()=>go('home')}>Voltar ao início</button></div>
          {(view==='agents'||query) && <section className="pw-panel"><h2>Especialidades</h2><p>Os perfis orientam a resposta do mesmo Pegasus e não ampliam permissões.</p>{agentCards}</section>}
          {(view==='models'||query) && <section className="pw-panel"><div className="pw-heading"><h2>Catálogo autorizado</h2><button onClick={local?()=>router.refresh():refresh}>Atualizar</button></div><p>{mode}. A disponibilidade e as cotas reais dependem do provedor. {data?.mode==='gateway'?'Somente IDs declarados gratuitos são roteados.':''}</p>{modelCards}</section>}
          {!query && view==='development' && <section className="pw-panel"><h2>Workspace de desenvolvimento</h2><div className="pw-dev-flow">{AGENTS.filter(a=>['planner','builder','reviewer','guard'].includes(a.id)).map(a=><Link className="pw-agent" key={a.id} href={linkTo(chatHref(a.id))}><AgentAvatar agent={a.id}/><b>{a.name}</b><p>{a.description}</p></Link>)}</div><p>Use conversas para elaborar código, planos e revisões. Acesso ao sistema de arquivos, Git e terminal depende da homologação do Device Agent e não está habilitado aqui.</p><Link className="pw-primary" href={linkTo(chatHref('builder'))}>Abrir Builder</Link></section>}
          {!query && view==='tasks' && <section className="pw-panel"><h2>Pendências existentes</h2>{taskRows}<Link className="pw-primary" href={linkTo(chatHref('planner'))}>Planejar com Pegasus</Link></section>}
          {!query && view==='reports' && <section className="pw-panel"><h2>Consumo registrado</h2>{usage}<button onClick={local?()=>router.refresh():refresh}>Atualizar dados</button></section>}
          {!query && (view==='settings'||view==='integrations') && <section className="pw-panel"><h2>Configuração operacional</h2><div className="pw-row"><b>Modo de IA</b><span>{mode}</span></div><div className="pw-row"><b>Credenciais e gateway</b><span>Configuração exclusiva no servidor</span></div><div className="pw-row"><b>Aparência</b><button onClick={onToggleTheme}>Alternar tema</button></div><div className="pw-row"><Link href={linkTo("/sessions")}>Gerenciar sessões</Link><Link href={linkTo("/security/mfa")}>Autenticação</Link></div><p>O catálogo é consultado sem expor chaves. Os modelos externos podem processar dados fora do computador.</p></section>}
        </div>}
      </div>
    </main>
  </div>
}
