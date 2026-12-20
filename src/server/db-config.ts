/**
 * Parses `DATABASE_URL` into a `mariadb` PoolConfig so `@prisma/adapter-mariadb`
 * negotiates TLSv1.2 properly with TiDB Cloud / Aiven (the raw MariaDB driver
 * ignores Prisma's `?sslaccept=strict` query parameter).
 *
 * Intentionally has NO `server-only` import so `prisma/seed.ts` can reuse it.
 */
export function buildMariaDbPoolConfig(databaseUrl: string) {
  const parsed = new URL(databaseUrl);

  const sslParam =
    parsed.searchParams.get("sslaccept") ??
    parsed.searchParams.get("ssl-mode") ??
    parsed.searchParams.get("sslmode") ??
    parsed.searchParams.get("ssl");

  const host = parsed.hostname;
  const requiresTls =
    sslParam !== null &&
    sslParam.toLowerCase() !== "false" &&
    sslParam.toLowerCase() !== "disabled" &&
    sslParam.toLowerCase() !== "disable";

  const isKnownTlsCloud =
    host.endsWith(".tidbcloud.com") || host.endsWith(".aivencloud.com");

  const useTls = requiresTls || isKnownTlsCloud;

  const database = parsed.pathname.replace(/^\//, "");
  const port = parsed.port ? Number(parsed.port) : 3306;

  return {
    host,
    port,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    ...(database ? { database } : {}),
    connectionLimit: 10,
    connectTimeout: 15000,
    acquireTimeout: 15000,
    ...(useTls ? { ssl: { minVersion: "TLSv1.2" as const, rejectUnauthorized: true } } : {}),
  };
}

