import "server-only";

import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";
import { buildMariaDbPoolConfig } from "./db-config";

const globalForPrisma = globalThis as typeof globalThis & { prisma?: PrismaClient };

/** Shared Prisma client, created on first use so builds do not need a database. */
export function getDb(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");
    globalForPrisma.prisma = new PrismaClient({
      adapter: new PrismaMariaDb(buildMariaDbPoolConfig(url)),
    });
  }
  return globalForPrisma.prisma;
}
