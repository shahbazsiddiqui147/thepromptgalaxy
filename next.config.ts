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
  // sharp's libvips binary must be loaded from node_modules, not bundled.
  serverExternalPackages: ['sharp'],
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
        pathname: '/**',
      },
    ],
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
