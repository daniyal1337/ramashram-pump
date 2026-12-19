import { loadEnvConfig } from "@next/env";
import { defineConfig } from "prisma/config";

// Read the same .env* files as Next.js.
loadEnvConfig(process.cwd());

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
