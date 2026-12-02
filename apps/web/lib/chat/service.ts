import 'server-only'

import { AiRouter, AiRouterError, FakeAiProvider, OpenAiProvider, PegasusCore, isDeicticMemoryRequest, isExplicitMemoryInstruction } from '@pegasus/core'
import type { CapabilityRouter, ContextPort, InteractionRequest, MemoryCurator, RouterConfig, RouterObserver } from '@pegasus/core'
import { readServerConfig } from '@pegasus/config'
import { logger } from '@pegasus/logging'
import { AppError } from '@pegasus/shared'
import type { ChatStore, SendChatInput, SendChatResult } from './types'
import { buildConversationWorkingContext } from './working-context'
import { gatewayRuntime } from './model-runtime'

const fakeModel = {
  provider: 'pegasus-fake', model: 'local-safe-v1', enabled: true,
  capabilities: ['balanced', 'multimodal'] as const, modalities: ['text', 'image'] as const,
  quality: 3, latency: 1, priority: 1, requiresCredential: false,
}

const routerConfig: RouterConfig = {
  models: [fakeModel], timeoutMs: 15_000, retriesPerModel: 0,
  fallback: { enabled: false, maxModels: 1, allowPaid: false },
}

export function createChatCore(responseText = 'Recebi sua mensagem. O Pegasus está operando em modo local seguro, sem consumo de API paga.', suppliedContext?: ContextPort) {
  const observer: RouterObserver = { record(trace) { logger.info('chat.ai_route', { correlationId: trace.correlationId, durationMs: trace.durationMs, provider: trace.provider, model: trace.model, status: trace.status, usage: trace.usage, estimatedCostUsd: trace.estimatedCostUsd, fallback: trace.fallback, providerHttpStatus: trace.providerHttpStatus, providerRequestId: trace.providerRequestId, error: trace.error }) } }
  const context: ContextPort = suppliedContext ?? { async assemble(request) { return { id: `context-${request.id}`, items: [] } } }
  return new PegasusCore(new AiRouter(routerConfig, [new FakeAiProvider('pegasus-fake', { type: 'success', content: responseText, usage: { inputUnits: 0, outputUnits: 0, totalUnits: 0, unit: 'tokens' } })], observer), context)
}

export function createConfiguredChatCore(suppliedContext?: ContextPort, selectedModel?: string) {
  const config = readServerConfig()
  logger.info('chat.ai_configuration', {
    provider: config.PEGASUS_AI_PROVIDER,
    model: config.PEGASUS_AI_MODEL,
    maxOutputTokens: config.PEGASUS_AI_MAX_OUTPUT_TOKENS,
    credentialPresent: Boolean(config.OPENAI_API_KEY),
    fallback: false,
  })
  if (config.PEGASUS_AI_PROVIDER === 'gateway') {
    const { router, adapter } = gatewayRuntime(selectedModel)
    const observer: RouterObserver = { record(trace) { logger.info('chat.ai_route', { correlationId: trace.correlationId, provider: trace.provider, model: trace.model, status: trace.status, usage: trace.usage, fallback: trace.fallback, durationMs: trace.durationMs }) } }
    const context: ContextPort = suppliedContext ?? { async assemble(request) { return { id: 'context-' + request.id, items: [] } } }
    const gatewayContext: ContextPort = { async assemble(request) {
      const snapshot = await context.assemble(request)
      return config.PEGASUS_GATEWAY_ALLOW_CONTEXT ? snapshot : { ...snapshot, items: snapshot.items.filter(item => item.kind === 'trusted_session' || item.classification === 'public') }
    } }
    return { core: new PegasusCore(new AiRouter(router, [adapter], observer), gatewayContext), allowPaidModels: false }
  }
  if (config.PEGASUS_AI_PROVIDER !== 'openai') return { core: createChatCore(undefined, suppliedContext), allowPaidModels: false }
  const model = {
    provider: 'openai', model: config.PEGASUS_AI_MODEL, enabled: true,
    capabilities: ['balanced'] as const, modalities: ['text'] as const,
    quality: 3, latency: 3, priority: 1, requiresCredential: true,
    pricing: { inputPerMillionUnits: 0.2, outputPerMillionUnits: 1.2 },
  }
  const observer: RouterObserver = { record(trace) { logger.info('chat.ai_route', { correlationId: trace.correlationId, durationMs: trace.durationMs, provider: trace.provider, model: trace.model, status: trace.status, usage: trace.usage, estimatedCostUsd: trace.estimatedCostUsd, fallback: trace.fallback, providerHttpStatus: trace.providerHttpStatus, providerRequestId: trace.providerRequestId, error: trace.error }) } }
  const context: ContextPort = suppliedContext ?? { async assemble(request) { return { id: `context-${request.id}`, items: [] } } }
  const router: RouterConfig = { models: [model], timeoutMs: config.AI_ROUTER_TIMEOUT_MS, retriesPerModel: config.AI_ROUTER_RETRIES_PER_MODEL, fallback: { enabled: false, maxModels: 1, allowPaid: false } }
  return { core: new PegasusCore(new AiRouter(router, [new OpenAiProvider(config.OPENAI_API_KEY, config.PEGASUS_AI_MAX_OUTPUT_TOKENS)], observer), context), allowPaidModels: true }
}

function titleFrom(content: string) {
  const compact = content.replace(/\s+/g, ' ').trim()
  return compact.length > 56 ? `${compact.slice(0, 53)}...` : compact
}

export class ChatService {
  constructor(private readonly store: ChatStore, private readonly core: Pick<PegasusCore, 'handle'> = createChatCore(), private readonly curator?: Pick<MemoryCurator, 'capture'>, private readonly allowPaidModels = false, private readonly capabilityRouter?: Pick<CapabilityRouter, 'route'>) {}

  async send(input: SendChatInput): Promise<SendChatResult> {
    const content = input.content.trim()
    if (!content) throw new AppError('MESSAGE_EMPTY', 'Digite uma mensagem antes de enviar.', 400)
    if (content.length > 12_000) throw new AppError('MESSAGE_TOO_LARGE', 'A mensagem excede o limite permitido.', 413)
    const correlationId = crypto.randomUUID()
    const conversation = input.conversationId
      ? await this.store.getConversation(input.actorId, input.conversationId)
      : await this.store.createConversation(input.actorId, titleFrom(content))
    if (!conversation) throw new AppError('CONVERSATION_NOT_FOUND', 'Conversa não encontrada.', 404)
    const priorMessages = await this.store.listMessages(input.actorId, conversation.id)
    const storedWorkingContext = await this.store.getWorkingContext(input.actorId, conversation.id)
    const workingContext = buildConversationWorkingContext({ conversationId: conversation.id, messages: priorMessages, stored: storedWorkingContext })
    const referenceMessage = isDeicticMemoryRequest(content)
      ? priorMessages.filter((message) => message.role === 'user').at(-1)
      : undefined
    const userMessage = await this.store.createMessage({ ownerId: input.actorId, conversationId: conversation.id, role: 'user', content, correlationId, attachments: input.attachments })
    const hasImage = input.attachments?.some((item) => item.mediaType.startsWith('image/')) ?? false
    const request: InteractionRequest = { id: crypto.randomUUID(), correlationId, actorId: input.actorId, conversationId: conversation.id, agent: input.agent, input: { modality: 'text', content, attachments: input.attachments?.map((item) => ({ id: item.id, mediaType: item.mediaType })) }, requirements: { capability: input.attachments?.length ? 'multimodal' : 'balanced', quality: 'standard', latency: 'normal', requiredModalities: hasImage ? ['text', 'image'] : ['text'] }, execution: { allowPaidModels: this.allowPaidModels, signal: input.signal }, trustedSession: { nowIso: new Date().toISOString(), timeZone: input.timeZone ?? 'UTC' } }
    const live = await this.capabilityRouter?.route(request, workingContext) ?? { status: 'not_applicable' as const }
    if (live.status === 'needs_input') {
      await this.store.saveWorkingContext(input.actorId, conversation.id, { recentTurns: [], pending: live.pending, activeCapability: workingContext.activeCapability })
    } else if (live.status === 'available') {
      await this.store.saveWorkingContext(input.actorId, conversation.id, { recentTurns: [], activeCapability: { capabilityId: live.capability.id, intent: workingContext.pending?.intent ?? workingContext.activeCapability?.intent ?? 'consultar informação atual', knownParameters: live.resolvedInput, updatedAt: new Date().toISOString() } })
    } else if (live.status === 'not_applicable' && (workingContext.pending || workingContext.activeCapability)) {
      await this.store.saveWorkingContext(input.actorId, conversation.id, null)
    }
    if (live.status === 'needs_input' || live.status === 'unavailable') {
      const assistantMessage = await this.store.createMessage({ ownerId: input.actorId, conversationId: conversation.id, role: 'assistant', content: live.message, correlationId, provider: 'pegasus-live-information', model: 'deterministic-safe-failure' })
      return { conversation, userMessage, assistantMessage, correlationId, provider: 'pegasus-live-information', model: 'deterministic-safe-failure', memory: { action: 'discard', reason: 'live_information_ephemeral' } }
    }
    const curation = live.status === 'available' ? undefined : await this.curator?.capture({ ownerId: input.actorId, content, source: { kind: 'user_message', ref: `message:${userMessage.id}` }, referenceContent: referenceMessage?.content, referenceSource: referenceMessage ? { kind: 'user_message', ref: `message:${referenceMessage.id}` } : undefined }).catch((error) => {
      logger.warn('memory.curation_failed', { correlationId, errorCode: error instanceof Error ? error.name : 'unknown' })
      return { action: 'discard' as const, reason: 'curation_failed' as const }
    })
    if (live.status === 'not_applicable' && isExplicitMemoryInstruction(content)) {
      const memoryResult = curation?.action === 'persist'
        ? { content: 'Guardei essa informação na sua memória persistente. Você pode revisá-la ou corrigi-la na área Memória.', memory: { action: 'persist' as const, memoryId: curation.memory.id } }
        : curation?.reason === 'sensitive'
          ? { content: 'Não guardei essa informação porque ela pode conter um dado sensível ou uma credencial.', memory: { action: 'discard' as const, reason: 'sensitive' as const } }
          : { content: 'Não consegui confirmar a gravação dessa memória agora. A informação não foi apresentada como guardada.', memory: { action: 'discard' as const, reason: curation?.reason ?? 'curator_unavailable' as const } }
      const assistantMessage = await this.store.createMessage({ ownerId: input.actorId, conversationId: conversation.id, role: 'assistant', content: memoryResult.content, correlationId, provider: 'pegasus-memory', model: 'deterministic-memory-confirmation' })
      return { conversation, userMessage, assistantMessage, correlationId, provider: 'pegasus-memory', model: 'deterministic-memory-confirmation', memory: memoryResult.memory }
    }
    request.liveInformation = live.status === 'available' ? live.evidence : undefined
    try {
      const result = await this.core.handle(request)
      const assistantMessage = await this.store.createMessage({ ownerId: input.actorId, conversationId: conversation.id, role: 'assistant', content: result.content, correlationId, provider: result.route.provider, model: result.route.model, agent: input.agent ?? 'core', usage: result.route.usage, liveInformation: live.status === 'available' ? live.evidence.map(({ capability, provider, sourceName, sourceUrl, observedAt, retrievedAt, validUntil }) => ({ capability, provider, sourceName, sourceUrl, observedAt, retrievedAt, validUntil })) : undefined })
      return { conversation, userMessage, assistantMessage, correlationId, provider: result.route.provider, model: result.route.model, usage: result.route.usage, fallbackUsed: result.route.fallbackUsed, memory: live.status === 'available' ? { action: 'discard', reason: 'live_information_ephemeral' } : curation?.action === 'persist' ? { action: 'persist', memoryId: curation.memory.id } : { action: 'discard', reason: curation?.reason ?? 'curator_unavailable' } }
    } catch (error) {
      if (error instanceof AiRouterError && error.detail.code === 'cancelled') throw new AppError('GENERATION_CANCELLED', 'Geração cancelada.', 499)
      if (error instanceof AiRouterError && error.detail.code === 'timeout') throw new AppError('GENERATION_TIMEOUT', 'O tempo de resposta foi excedido. Tente novamente.', 504)
      if (error instanceof DOMException && error.name === 'AbortError') throw new AppError('GENERATION_CANCELLED', 'Geração cancelada.', 499)
      logger.warn('chat.generation_failed', { correlationId, errorCode: error instanceof Error ? error.name : 'unknown' })
      throw new AppError('GENERATION_FAILED', 'O Pegasus não conseguiu responder agora. Tente novamente.', 503)
    }
  }
}
