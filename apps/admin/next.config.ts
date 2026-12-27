import path from "node:path";
import type { NextConfig } from "next";
import { config } from "dotenv";

// All apps read the one .env file at the repo root.
config({ path: path.resolve(import.meta.dirname, "../../.env"), quiet: true });

const nextConfig: NextConfig = {
  // Shared workspace packages are TypeScript source; let Next compile them.
  transpilePackages: ["@followy/ui", "@followy/db", "@followy/auth", "@followy/core", "@followy/mail"],
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
  serverExternalPackages: ["pg", "@prisma/client", "@prisma/adapter-pg"],
  turbopack: {
    root: path.resolve(import.meta.dirname, "../.."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
