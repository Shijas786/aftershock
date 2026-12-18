import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["date-base", "date-candidate", "date-repaired"]
};

export default nextConfig;
