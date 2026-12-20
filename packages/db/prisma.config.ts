import path from "node:path";
import { defineConfig } from "prisma/config";

// Load the repo-root .env so every package shares one config file.
import { config } from "dotenv";
config({ path: path.resolve(import.meta.dirname, "../../.env") });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Not needed for `prisma generate`, so an empty value is allowed there.
    url: process.env.DATABASE_URL ?? "",
  },
});
