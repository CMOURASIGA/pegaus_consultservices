import { z } from 'zod'

const optionalValue = <T extends z.ZodType>(schema: T) => z.preprocess((value) => value === '' ? undefined : value, schema.optional())

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: optionalValue(z.url().startsWith('https://')),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optionalValue(z.string().min(20)),
})

const serverSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_VERSION: z.string().default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  OPENAI_API_KEY: optionalValue(z.string().min(20)),
  PEGASUS_AI_PROVIDER: z.enum(['fake', 'openai', 'gateway']).default('fake'),
  PEGASUS_GATEWAY_URL: z.string().default('http://127.0.0.1:20128/v1'),
  PEGASUS_GATEWAY_KEY: optionalValue(z.string().min(1)),
  PEGASUS_GATEWAY_FREE_MODELS: z.string().default(''),
  PEGASUS_GATEWAY_ALLOW_CONTEXT: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  PEGASUS_GATEWAY_CONFIRMED_FREE: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  PEGASUS_AI_MODEL: z.string().min(1).default('gpt-5.6-luna'),
  PEGASUS_AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(64).max(8_000).default(800),
  AI_ROUTER_TIMEOUT_MS: z.coerce.number().int().min(100).max(120_000).default(30_000),
  AI_ROUTER_RETRIES_PER_MODEL: z.coerce.number().int().min(0).max(3).default(0),
  AI_ROUTER_FALLBACK_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  AI_ROUTER_FALLBACK_MAX_MODELS: z.coerce.number().int().min(1).max(5).default(1),
  AI_ROUTER_FALLBACK_ALLOW_PAID: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
})

export type PublicConfig = z.infer<typeof publicSchema>
export type ServerConfig = z.infer<typeof serverSchema>

export function readPublicConfig(env: NodeJS.ProcessEnv = process.env): PublicConfig {
  const parsed = publicSchema.safeParse(env)
  if (!parsed.success) throw new Error('Invalid public application configuration')
  return parsed.data
}

export function readServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  if (Object.keys(env).some((key) => key.startsWith('NEXT_PUBLIC_') && (key.includes('SERVICE_ROLE') || key.includes('OPENAI') || key.includes('GATEWAY_KEY')))) {
    throw new Error('A privileged credential must never be public')
  }
  const parsed = serverSchema.safeParse(env)
  if (!parsed.success) throw new Error('Invalid server application configuration')
  const config = parsed.data
  if (config.NODE_ENV === 'production') {
    const publicConfig = readPublicConfig(env)
    if (!publicConfig.NEXT_PUBLIC_SUPABASE_URL || !publicConfig.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
      throw new Error('Supabase public configuration is required in production')
    }
  }
  return config
}
