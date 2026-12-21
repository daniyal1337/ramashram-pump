import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Hostinger's build sandbox blocks loopback TCP, so run PostCSS/webpack
    // loaders in worker threads instead of child processes.
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  turbopack: { root: path.resolve(__dirname) },
};

export default nextConfig;
