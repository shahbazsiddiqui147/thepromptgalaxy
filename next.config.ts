import path from 'path'
import { fileURLToPath } from 'url'
import type { NextConfig } from 'next'

// Self-hosted (Docker/Coolify) builds set NEXT_OUTPUT=standalone to get a self-contained
// server in .next/standalone. Left unset (Vercel, local dev) the build output is unchanged.
const standalone = process.env.NEXT_OUTPUT === 'standalone'

// Set on every response. The content security policy for pages is in src/proxy.ts,
// because it names the media domain, which is only known when the server runs.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
]
const apiPolicy = [{ key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'" }]

const nextConfig: NextConfig = {
  ...(standalone
    ? {
        output: 'standalone' as const,
        // Pin the tracing root to this folder so server.js sits at the top of .next/standalone
        // even when a parent directory has its own lockfile.
        outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
      }
    : {}),
  trailingSlash: true,
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/api/:path*', headers: apiPolicy },
      { source: '/admin/api/:path*', headers: apiPolicy },
    ]
  },
  // The admin moved; old bookmarks keep working.
  async redirects() {
    return [
      { source: '/dashboard', destination: '/admin/', permanent: false },
      { source: '/dashboard/:path+', destination: '/admin/:path+/', permanent: false },
    ]
  },
  // Every request waits for the title, description and robots tags, so they are always in <head>.
  // Streamed, they can arrive in <body> whenever a page renders faster than its metadata.
  htmlLimitedBots: /.*/,
  // Loaded from node_modules, not bundled: sharp for its native library, pg because
  // scripts/admin-password.mjs needs it there in the production image.
  serverExternalPackages: ['sharp', 'pg'],
  images: {
    // Browsers load images straight from the media domain (R2). Next's optimizer
    // would fetch and re-serve every one through this server, and uploads
    // already make 400px and 800px WebP copies.
    unoptimized: true,
  },
}

export default nextConfig
