import type { NextConfig } from "next";

// STATIC_EXPORT=1 builds a static site (out/) for S3 + CloudFront (Phase 7); default is a standalone server for Docker.
const nextConfig: NextConfig = {
  ...(process.env.STATIC_EXPORT === "1" ? { output: "export", trailingSlash: true } : { output: "standalone" }),
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
