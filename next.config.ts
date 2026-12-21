import type { NextConfig } from 'next';

// Security headers (CSP with per-request nonce, HSTS, noindex, frame denial) are set in src/middleware.ts.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
