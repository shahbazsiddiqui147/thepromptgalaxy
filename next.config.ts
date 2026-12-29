import path from 'path'
import { fileURLToPath } from 'url'
import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'

// Self-hosted (Docker/Coolify) builds set NEXT_OUTPUT=standalone to get a self-contained
// server in .next/standalone. Left unset (Vercel, local dev) the build output is unchanged.
const standalone = process.env.NEXT_OUTPUT === 'standalone'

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
  // sharp's libvips binary must be loaded from node_modules, not bundled.
  serverExternalPackages: ['sharp'],
  images: {
    // Browsers load images straight from the media domain (R2). Next's optimizer
    // would fetch and re-serve every one through this server, and Payload
    // already makes 400px and 800px WebP copies.
    unoptimized: true,
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
