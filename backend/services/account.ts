/**
 * The demo merchant account. There are no passwords: each browser is given
 * its own fictional shop, identified by a random token whose hash is all the
 * server keeps.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { seed } from "../../database/seed/demo";
import {
  deleteMerchant,
  exportMerchantData,
  findActiveMerchant,
  insertMerchant,
  lockMerchant,
} from "../db/merchants";
import type { Sql } from "../db/store";
import { Problem } from "../problem";

export const SESSION_DAYS = 30;

const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** The merchant a session token belongs to, if it is still valid. */
export function merchantForToken(sql: Sql, token: string) {
  return findActiveMerchant(sql, hash(token), SESSION_DAYS);
}

/**
 * Identifies the caller and takes the merchant's row lock for the rest of
 * the transaction. Every ledger route starts here, so the merchant id used
 * in queries always comes from the session and never from the request.
 */
export async function authorize(sql: Sql, token: string) {
  const merchant = await merchantForToken(sql, token);
  if (!merchant) throw new Problem(401, "Start a demo session.");
  if (!(await lockMerchant(sql, merchant)))
    throw new Problem(401, "Demo session expired.");
  return merchant;
}

/** Creates a seeded demo shop and returns the token to hand to the browser. */
export async function startDemo(sql: Sql) {
  const token = randomBytes(32).toString("hex");
  const merchant = randomUUID();
  await insertMerchant(sql, merchant, hash(token));
  await seed(sql, merchant);
  return token;
}

export const exportData = exportMerchantData;
export const deleteData = deleteMerchant;
