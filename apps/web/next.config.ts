import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ['@vpsknow/database', '@vpsknow/shared'],
};

export default nextConfig;
