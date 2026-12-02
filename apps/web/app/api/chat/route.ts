import { AiRouterError } from '@pegasus/core'
import { AppError } from '@pegasus/shared'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getVerifiedIdentity } from '../../../lib/auth/server'
import { ChatService, createConfiguredChatCore } from '../../../lib/chat/service'
import { SupabaseChatStore } from '../../../lib/chat/store'
import { uploadChatAttachments } from '../../../lib/chat/attachments'
import { ContextEngine, KnowledgeStore, MemoryCurator } from '@pegasus/core'
import { logger } from '@pegasus/logging'
import { SupabaseMemoryStore } from '../../../lib/memory/store'
import { SupabaseKnowledgeRepository } from '../../../lib/knowledge/store'
import { SupabaseConversationContextSource } from '../../../lib/chat/history'
import { applicationTimeContext, resolveTimeZone } from '../../../lib/chat/temporal-context'
import { validateModelSelection, modelCatalog } from '../../../lib/chat/model-runtime'
import { createCapabilityRouting } from '../../../lib/live-information/runtime'

export const runtime = 'nodejs'

const bodySchema = z.object({
  conversationId: z.uuid().optional(),
  content: z.string().trim().min(1).max(12_000),
  agent: z.enum(['core','research','planner','builder','reviewer','guard']).optional(),
  selectedModel: z.string().trim().min(1).max(200).optional(),
  timeZone: z.string().trim().min(1).max(100).optional(),
})

function errorResponse(error: unknown) {
  if (error instanceof AppError) return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: error.status })
  if (error instanceof AiRouterError) {
    const status = error.detail.code === 'cancelled' ? 499 : error.detail.code === 'timeout' ? 504 : 503
    return NextResponse.json({ error: { code: error.detail.code, message: status === 499 ? 'Geração cancelada.' : 'O Pegasus não conseguiu responder agora.' } }, { status })
  }
  return NextResponse.json({ error: { code: 'CHAT_FAILED', message: 'Não foi possível concluir a mensagem.' } }, { status: 500 })
}

export async function POST(request: Request) {
  try {
    const identity = await getVerifiedIdentity()
    const isMultipart = request.headers.get('content-type')?.includes('multipart/form-data') ?? false
    const form = isMultipart ? await request.formData().catch(() => null) : null
    const raw = form ? { conversationId: form.get('conversationId') || undefined, content: form.get('content'), timeZone: form.get('timeZone') || undefined, selectedModel: form.get('selectedModel') || undefined, agent: form.get('agent') || undefined } : await request.json().catch(() => null)
    const parsed = bodySchema.safeParse(raw)
    if (!parsed.success) return NextResponse.json({ error: { code: 'INVALID_MESSAGE', message: 'Revise a mensagem e tente novamente.' } }, { status: 400 })
    validateModelSelection(parsed.data.selectedModel)
    const files = form ? form.getAll('attachments').filter((value): value is File => value instanceof File) : []
    const catalog = modelCatalog()
    if (!catalog.models.length) throw new AppError('NO_CONFIGURED_MODEL','Nenhum modelo autorizado disponível na configuração.',503)
    if (catalog.mode === 'gateway' && files.length) throw new AppError('GATEWAY_TEXT_ONLY','O gateway atual aceita somente texto. Remova os anexos.',400)
    const attachments = await uploadChatAttachments(identity.supabase, identity.claims.sub!, files)
    const memoryStore = new SupabaseMemoryStore(identity.supabase, { id: identity.claims.sub!, displayName: identity.profile.display_name ?? undefined })
    const knowledgeRepository = new SupabaseKnowledgeRepository(identity.supabase)
    const knowledge = new KnowledgeStore([], knowledgeRepository)
    const context = new ContextEngine(memoryStore, undefined, { record(metrics) { logger.info('context.assembled', metrics) } }, knowledge, new SupabaseConversationContextSource(identity.supabase))
    const runtime = createConfiguredChatCore(applicationTimeContext(context, resolveTimeZone(parsed.data.timeZone)), parsed.data.selectedModel)
    const service = new ChatService(new SupabaseChatStore(identity.supabase), runtime.core, new MemoryCurator(memoryStore), runtime.allowPaidModels, createCapabilityRouting({selectedModel:parsed.data.selectedModel}))
    const result = await service.send({ actorId: identity.claims.sub!, content: parsed.data.content, conversationId: parsed.data.conversationId, attachments, agent: parsed.data.agent, timeZone: resolveTimeZone(parsed.data.timeZone), signal: request.signal })
    if (attachments.length) await identity.supabase.from('documents').update({ metadata: { source: 'chat', external_content_trust: 'untrusted', conversation_id: result.conversation.id, message_id: result.userMessage.id } }).eq('owner_id', identity.claims.sub!).in('id', attachments.map((item) => item.id))
    return NextResponse.json(result, { status: parsed.data.conversationId ? 200 : 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
