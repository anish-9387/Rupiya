/** Security headers, request-origin checks and rate limits. */
import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { Problem } from "../problem";

/**
 * The static export contains small inline bootstrap scripts. Rather than
 * allowing every inline script, allow exactly the ones that were built.
 */
function builtScriptHashes(directory: string) {
  const sources = new Set(["'self'"]);
  for (const page of ["index.html", "404.html"]) {
    const file = directory + "/" + page;
    if (!existsSync(file)) continue;
    const scripts = readFileSync(file, "utf8").matchAll(
      /<script\b[^>]*>([\s\S]*?)<\/script>/gi,
    );
    for (const [, body] of scripts)
      if (body)
        sources.add(
          `'sha256-${createHash("sha256").update(body).digest("base64")}'`,
        );
  }
  return [...sources];
}

export const securityHeaders = (staticDirectory: string) =>
  helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": builtScriptHashes(staticDirectory),
        // The demo is served over plain HTTP on localhost.
        "upgrade-insecure-requests": null,
      },
    },
  });

/**
 * CSRF defence for the cookie session. A cross-site form cannot set a custom
 * header, and a cross-origin script would need a CORS preflight that this
 * server never grants, so every state-changing request must carry the header
 * and, when the browser sends one, an Origin matching this host.
 */
export const sameOriginMutations: RequestHandler = (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const origin = req.headers.origin;
  const foreign = origin !== undefined && hostOf(origin) !== req.get("host");
  if (req.method !== "GET" && (req.get("X-Rupiya-Request") !== "1" || foreign))
    throw new Problem(403, "Reload Rupiya and retry.");
  next();
};

function hostOf(origin: string) {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

const perMinute = (limit: number) =>
  rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  });

export const apiLimit = () => perMinute(180);
/** Creating demo shops is the one expensive, unauthenticated action. */
export const sessionLimit = () => perMinute(20);
