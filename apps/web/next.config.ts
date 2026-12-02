import type { NextConfig } from 'next'
import path from 'node:path'
import { existsSync } from 'node:fs'

const workspaceRoot = path.resolve(__dirname, '../..')

const hdArt = ['hero','core','research','planner','builder','reviewer','guard'].every(name =>
  existsSync(path.join(workspaceRoot, 'apps', 'web', 'public', 'pegasus-art', name + '.webp')),
)

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_PEGASUS_HD_ART: hdArt ? 'true' : 'false' },
  output: process.env.VERCEL ? undefined : 'standalone',
  transpilePackages: ['@pegasus/config', '@pegasus/core', '@pegasus/logging', '@pegasus/shared'],
  poweredByHeader: false,
  outputFileTracingRoot: workspaceRoot,
  turbopack: { root: workspaceRoot },
  // Dependency upgrades are reviewed in GitHub; do not interrupt local dev with agent handoff.
  experimental: { agentUpgrade: false },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
      ],
    }]
  },
}

export default nextConfig
