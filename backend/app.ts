/**
 * Composition root for the HTTP server: middleware order, route groups and
 * the static interface. No business rules live here.
 *
 *   http/routes  validate the request, call one service, return its result
 *   services     use cases; each runs inside the caller's transaction
 *   domain       pure ledger and matching rules
 *   parsing      transcript and CSV reading
 *   db           SQL
 */
import { loadConfig } from "./config";
import express from "express";
import type { Capabilities } from "../shared/contracts";
import { schemaReady } from "./db/migrate";
import type { Store } from "./db/store";
import { errorHandler, notFound } from "./http/errors";
import { accountRoutes } from "./http/routes/account";
import { ledgerRoutes } from "./http/routes/ledger";
import { proposalRoutes } from "./http/routes/proposals";
import { reconciliationRoutes } from "./http/routes/reconciliation";
import { reportRoutes } from "./http/routes/reports";
import {
  requestLimit,
  sameOriginMutations,
  securityHeaders,
} from "./http/security";
import { merchantRoutes } from "./http/session";
import type { Interpreter } from "./parsing/interpreter";
import { localParser } from "./parsing/local-parser";

const INTERFACE = "frontend/out";

export function createApp(
  store: Store,
  interpreter: Interpreter = localParser,
  http = loadConfig(false).http,
  serveFrontend = true,
) {
  const api = express.Router();

  api.get("/capabilities", (_req, res) => {
    const capabilities: Capabilities = {
      ai: interpreter.usesAi ? interpreter.name : null,
    };
    res.json(capabilities);
  });

  // Probes stay outside the rate limit so health checks cannot be starved.
  api.get("/health", (_req, res) => {
    res.json({ ok: true });
  });
  api.get("/ready", async (_req, res) => {
    const ready = await schemaReady(store).catch(() => false);
    res.status(ready ? 200 : 503).json({ ready });
  });

  api.use(
    requestLimit(http.apiRateLimit, http.rateWindowMs),
    sameOriginMutations(http.appOrigin),
  );
  const route = merchantRoutes(api, store, http.sessionDays);
  accountRoutes(api, route, store, http);
  ledgerRoutes(route);
  proposalRoutes(route, interpreter);
  reconciliationRoutes(route);
  reportRoutes(route);
  api.use(notFound);

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", http.trustedProxyHops);
  app.use(
    securityHeaders(INTERFACE),
    express.json({ limit: http.bodyLimitBytes }),
  );
  app.use("/api", api);
  if (serveFrontend) app.use(express.static(INTERFACE));
  app.use(errorHandler);
  return app;
}
