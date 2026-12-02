// Explicitly isolated development-only workspace. Never grants access to Supabase routes.
export function isLocalWorkspaceEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.NODE_ENV === 'development' && env.PEGASUS_STORAGE_MODE === 'local' && !env.VERCEL
}
export function isLoopbackHost(host: string | null) {
  return /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/i.test(host ?? '')
}
export function localRequestAllowed(headers: Pick<Headers,'get' | 'has'>, env: NodeJS.ProcessEnv = process.env) {
  return isLocalWorkspaceEnabled(env) && isLoopbackHost(headers.get('host')) && (!headers.has('x-forwarded-host') || headers.get('x-forwarded-host') === headers.get('host'))
}
export function localMutationAllowed(headers: Pick<Headers,'get' | 'has'>, env: NodeJS.ProcessEnv = process.env) {
  if (!localRequestAllowed(headers, env)) return false
  const origin = headers.get('origin')
  return origin === 'http://' + headers.get('host') && headers.get('sec-fetch-site') !== 'cross-site'
}
