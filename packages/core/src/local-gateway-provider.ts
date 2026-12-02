import type { AiProviderAdapter, ProviderRequest, ProviderResponse } from './contracts'
import { ProviderError } from './provider-error'

type Completion = { model?: string; choices?: Array<{ message?: { content?: string | null }; finish_reason?: string }>; usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } }

export class LocalGatewayProvider implements AiProviderAdapter {
  readonly id = 'local-gateway'
  private readonly url: string
  constructor(endpoint: string, private readonly key: string | undefined, private readonly maxOutputTokens: number, private readonly request: typeof fetch = fetch) {
    const url = new URL(endpoint)
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password || url.search || url.hash || !/^\/v1\/?$/.test(url.pathname)) throw new Error('INVALID_LOCAL_GATEWAY_ENDPOINT')
    this.url = url.href.replace(/\/$/, '') + '/chat/completions'
  }
  isAvailable() { return true }
  async generate(input: ProviderRequest): Promise<ProviderResponse> {
    const response = await this.request(this.url, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: input.signal,
      headers: { 'Content-Type': 'application/json', ...(this.key ? { Authorization: 'Bearer ' + this.key } : {}) },
      body: JSON.stringify({ model: input.model, messages: input.messages, max_tokens: this.maxOutputTokens, stream: false }),
    })
    if (!response.ok) throw new ProviderError({ code: 'provider_error', retryable: response.status === 429 || response.status === 408 || response.status >= 500, httpStatus: response.status })
    const result = await response.json() as Completion
    const choice = result.choices?.[0]
    const content = choice?.message?.content
    if (typeof content !== 'string' || !content.trim()) throw new ProviderError({ code: 'provider_error', retryable: false, providerErrorType: 'empty_response' })
    // Aliases and provider-side fallback are not allowed in strict mode.
    if (result.model !== input.model) throw new ProviderError({ code: 'configuration_error', retryable: false, providerErrorType: 'unverified_model_identity' })
    return { content, finishReason: choice?.finish_reason === 'length' ? 'length' : 'completed', usage: result.usage ? { inputUnits: result.usage.prompt_tokens, outputUnits: result.usage.completion_tokens, totalUnits: result.usage.total_tokens, unit: 'tokens' } : undefined, providerMetadata: { httpStatus: response.status } }
  }
}
