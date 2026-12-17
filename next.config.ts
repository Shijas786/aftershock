import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["date-base", "date-candidate", "date-repaired"]
};

export default nextConfig;
