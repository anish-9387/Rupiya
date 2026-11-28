/**
 * Session cookie handling and the wrapper every merchant route goes through.
 * A route registered with `merchantRoutes` cannot run without an
 * authenticated merchant, and runs wholly inside one database transaction.
 */
import type { Request, Response, Router } from "express";
import type { Sql, Store } from "../db/store";
import { authorize, SESSION_DAYS } from "../services/account";

const COOKIE = "rupiya";
const TOKEN = new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})(?:;|$)`);

export const sessionToken = (req: Request) =>
  req.headers.cookie?.match(TOKEN)?.[1] ?? "";

export function setSessionCookie(req: Request, res: Response, token: string) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: req.secure || process.env.COOKIE_SECURE === "true",
    maxAge: SESSION_DAYS * 86_400_000,
    path: "/",
  });
}

export type MerchantContext = { sql: Sql; merchant: string; req: Request };
export type MerchantRoute = (
  method: "get" | "post" | "delete",
  path: string,
  handler: (context: MerchantContext) => unknown,
) => void;

export function merchantRoutes(router: Router, store: Store): MerchantRoute {
  return (method, path, handler) =>
    router[method](path, async (req, res) => {
      const result = await store.transaction(async (sql) => {
        const merchant = await authorize(sql, sessionToken(req));
        return handler({ sql, merchant, req });
      });
      res.json(result);
    });
}
