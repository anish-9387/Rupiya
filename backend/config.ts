import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { z } from "zod";

const port = z.coerce.number().int().min(1).max(65535);
const milliseconds = z.coerce.number().int().positive().max(2147483647);
const requiredText = z.string().trim().min(1);

const environment = z.object({
  PORT: port,
  RUPIYA_BIND: requiredText,
  APP_ORIGIN: z.url({ protocol: /^https$/ }).refine(
    value => new URL(value).origin === value,
    "Use an HTTPS origin without a path or trailing slash.",
  ).optional(),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }).optional(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10),
  RUPIYA_LOCAL_DB: z.string().optional(),
  LOCAL_DB_DIRECTORY: requiredText,
  SESSION_DAYS: z.coerce.number().int().positive().max(2147483647),
  RATE_WINDOW_MS: z.coerce.number().int().positive().max(2147483647),
  API_RATE_LIMIT: z.coerce.number().int().positive().max(2147483647),
  SESSION_RATE_LIMIT: z.coerce.number().int().positive().max(2147483647),
  JSON_BODY_LIMIT_BYTES: z.coerce.number().int().positive().max(2147483647),
  COOKIE_SECURE: z.enum(["true", "false"]),
  SHUTDOWN_TIMEOUT_MS: milliseconds,
  PGHOST: requiredText,
  PGPORT: port,
  PGUSER: requiredText,
  PGDATABASE: requiredText,
  POSTGRES_PASSWORD: z.string().min(1),
  PGPASSWORD: z.string().optional(),
  DB_CONNECT_TIMEOUT_MS: milliseconds,
  GROQ_API_KEY: z.string().trim().optional(),
  GROQ_MODEL: requiredText,
  GROQ_ENDPOINT: z.url({ protocol: /^https$/ }),
  GROQ_TIMEOUT_MS: milliseconds,
  GROQ_MAX_COMPLETION_TOKENS: z.coerce.number().int().positive(),
});

export function parseConfig(
  values: Record<string, string | undefined>,
  useLocalDatabase: boolean,
) {
  if (values.RENDER === "true") {
    const missing = ["APP_ORIGIN", "DATABASE_URL"].filter(name => !values[name]?.trim());
    if (missing.length) {
      throw new Error("Missing Render environment settings: " + missing.join(", "));
    }
    if (useLocalDatabase || values.RUPIYA_LOCAL_DB?.trim()) {
      throw new Error("Use the linked PostgreSQL database on Render. Remove RUPIYA_LOCAL_DB and --local.");
    }
  }
  const result = environment.safeParse(values);
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error("Check these environment settings: " + names.join(", "));
  }

  const env = result.data;
  return {
    server: {
      host: env.RUPIYA_BIND,
      port: env.PORT,
      shutdownTimeoutMs: env.SHUTDOWN_TIMEOUT_MS,
    },
    http: {
      appOrigin: env.APP_ORIGIN,
      trustedProxyHops: env.TRUST_PROXY_HOPS,
      secureCookies: env.COOKIE_SECURE === "true",
      sessionDays: env.SESSION_DAYS,
      rateWindowMs: env.RATE_WINDOW_MS,
      apiRateLimit: env.API_RATE_LIMIT,
      sessionRateLimit: env.SESSION_RATE_LIMIT,
      bodyLimitBytes: env.JSON_BODY_LIMIT_BYTES,
    },
    localDirectory:
      env.RUPIYA_LOCAL_DB ||
      (useLocalDatabase ? env.LOCAL_DB_DIRECTORY : undefined),
    database: {
      connectionString: env.DATABASE_URL,
      host: env.PGHOST,
      port: env.PGPORT,
      user: env.PGUSER,
      database: env.PGDATABASE,
      password: env.PGPASSWORD || env.POSTGRES_PASSWORD,
      connectionTimeoutMillis: env.DB_CONNECT_TIMEOUT_MS,
    },
    groq: env.GROQ_API_KEY
      ? {
          apiKey: env.GROQ_API_KEY,
          model: env.GROQ_MODEL,
          endpoint: env.GROQ_ENDPOINT,
          timeoutMs: env.GROQ_TIMEOUT_MS,
          maxCompletionTokens: env.GROQ_MAX_COMPLETION_TOKENS,
        }
      : null,
  };
}

export type HttpConfig = ReturnType<typeof parseConfig>["http"];
export type GroqConfig = NonNullable<ReturnType<typeof parseConfig>["groq"]>;

export function loadConfig(useLocalDatabase: boolean) {
  const defaults = parseEnv(readFileSync(".env.example", "utf8"));
  const local = existsSync(".env")
    ? parseEnv(readFileSync(".env", "utf8"))
    : {};
  return parseConfig(
    { ...defaults, ...local, ...process.env },
    useLocalDatabase,
  );
}
