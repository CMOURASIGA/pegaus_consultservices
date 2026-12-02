import 'server-only'
import { LocalGatewayProvider } from '@pegasus/core'
import type { ModelDescriptor, RouterConfig } from '@pegasus/core'
import { readServerConfig } from '@pegasus/config'
import { AppError } from '@pegasus/shared'

export function gatewayModels(config = readServerConfig()): ModelDescriptor[] {
  if (config.PEGASUS_AI_PROVIDER !== 'gateway' || !config.PEGASUS_GATEWAY_CONFIRMED_FREE) return []
  const ids = [...new Set(config.PEGASUS_GATEWAY_FREE_MODELS.split(',').map(value => value.trim()).filter(Boolean))]
  if (ids.length > 30 || ids.some(id => !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,199}$/.test(id))) throw new AppError('INVALID_MODEL_CATALOG', 'Catálogo de modelos inválido.', 503)
  return ids.map((model, priority) => ({ provider: 'local-gateway', model, enabled: true, capabilities: ['fast', 'balanced', 'reasoning'], modalities: ['text'], quality: 3, latency: 1, priority, requiresCredential: Boolean(config.PEGASUS_GATEWAY_KEY), pricing: { inputPerMillionUnits: 0, outputPerMillionUnits: 0 } }))
}

export function gatewayRuntime(selectedModel?: string, maxOutputTokens?: number) {
  const config = readServerConfig()
  const all = gatewayModels(config)
  const models = selectedModel ? all.filter(item => item.model === selectedModel) : all
  if (!models.length) throw new AppError('NO_FREE_MODEL', 'Nenhum modelo gratuito autorizado para esta seleção.', 400)
  const router: RouterConfig = { models, timeoutMs: config.AI_ROUTER_TIMEOUT_MS, retriesPerModel: 0, fallback: { enabled: !selectedModel && config.AI_ROUTER_FALLBACK_ENABLED, maxModels: config.AI_ROUTER_FALLBACK_MAX_MODELS, allowPaid: false } }
  return { router, adapter: new LocalGatewayProvider(config.PEGASUS_GATEWAY_URL, config.PEGASUS_GATEWAY_KEY, maxOutputTokens ?? config.PEGASUS_AI_MAX_OUTPUT_TOKENS) }
}

export function modelCatalog() {
  const config = readServerConfig()
  if (config.PEGASUS_AI_PROVIDER === 'gateway') return { mode: 'gateway', models: gatewayModels(config).map(({model, provider}) => ({id:model, provider, billing:'free-configured', quota:null})), paidAllowed:false }
  if (config.PEGASUS_AI_PROVIDER === 'openai') return { mode:'openai', models: config.OPENAI_API_KEY ? [{id:config.PEGASUS_AI_MODEL, provider:'openai', billing:'paid', quota:null}] : [], paidAllowed:true }
  return { mode:'fake', models:[{id:'local-safe-v1', provider:'pegasus-fake', billing:'simulation', quota:null}], paidAllowed:false }
}

export function validateModelSelection(model?: string) {
  if (!model) return
  if (!modelCatalog().models.some(item => item.id === model)) throw new AppError('INVALID_MODEL_SELECTION', 'Modelo não autorizado.', 400)
}
