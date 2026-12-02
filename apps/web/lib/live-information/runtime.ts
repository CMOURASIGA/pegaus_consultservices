import 'server-only'

import { AiRouter, CapabilityRegistry, CapabilityRouter, FakeAiProvider, ModelCapabilitySelector, OpenAiProvider } from '@pegasus/core'
import type { AuditPort, CapabilitySelectorPort, RouterConfig, RouterObserver } from '@pegasus/core'
import { gatewayRuntime } from '../chat/model-runtime'
import { readServerConfig } from '@pegasus/config'
import { logger } from '@pegasus/logging'
import { isWeatherEvidence, isWeatherInput, OpenMeteoWeatherProvider, weatherCapability } from './weather'

export function createCapabilityRouting(options: { selectedModel?: string; selector?: CapabilitySelectorPort; weatherProvider?: OpenMeteoWeatherProvider; audit?: AuditPort } = {}) {
  const config = readServerConfig()
  const observer: RouterObserver = { record(trace) { logger.info('capability.ai_route', { correlationId: trace.correlationId, status: trace.status, provider: trace.provider, model: trace.model, durationMs: trace.durationMs, error: trace.error }) } }
  const model = config.PEGASUS_AI_PROVIDER === 'openai'
    ? { provider: 'openai', model: config.PEGASUS_AI_MODEL, enabled: true, capabilities: ['balanced'] as const, modalities: ['text'] as const, quality: 3, latency: 1, priority: 1, requiresCredential: true, pricing: { inputPerMillionUnits: 0.2, outputPerMillionUnits: 1.2 } }
    : { provider: 'pegasus-fake', model: 'local-safe-v1', enabled: true, capabilities: ['balanced'] as const, modalities: ['text'] as const, quality: 3, latency: 1, priority: 1, requiresCredential: false }
  const routerConfig: RouterConfig = { models: [model], timeoutMs: Math.min(config.AI_ROUTER_TIMEOUT_MS, 10_000), retriesPerModel: 0, fallback: { enabled: false, maxModels: 1, allowPaid: false } }
  const adapter = config.PEGASUS_AI_PROVIDER === 'openai' ? new OpenAiProvider(config.OPENAI_API_KEY, 240) : new FakeAiProvider('pegasus-fake', { type: 'success', content: '{"status":"none"}' })
  const gateway = config.PEGASUS_AI_PROVIDER === 'gateway' && !options.selector ? gatewayRuntime(options.selectedModel, 400) : undefined
  const selector = options.selector ?? new ModelCapabilitySelector(new AiRouter(gateway ? { ...gateway.router, timeoutMs: Math.min(gateway.router.timeoutMs, 10_000) } : routerConfig, gateway ? [gateway.adapter] : [adapter], observer), config.PEGASUS_AI_PROVIDER === 'openai')
  const contextSafeSelector: CapabilitySelectorPort = gateway && !config.PEGASUS_GATEWAY_ALLOW_CONTEXT ? { select(input) { return selector.select({ ...input, workingContext: undefined }) } } : selector
  const registry = new CapabilityRegistry().register({ descriptor: weatherCapability, provider: options.weatherProvider ?? new OpenMeteoWeatherProvider(), validateInput: isWeatherInput, validateOutput: isWeatherEvidence })
  const audit = options.audit ?? { async record(event) { logger.info(event.type, { correlationId: event.correlationId, ...event.metadata }) } }
  return new CapabilityRouter(registry, contextSafeSelector, audit)
}
