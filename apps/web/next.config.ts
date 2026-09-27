import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  transpilePackages: [
    '@industria/three',
    '@industria/types',
    '@industria/ui',
    '@industria/validation',
  ],
}

export default nextConfig
