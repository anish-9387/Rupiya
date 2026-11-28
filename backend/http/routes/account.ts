import type { Router } from "express";
import { z } from "zod";
import { deleteRequest } from "../../../shared/contracts";
import type { Store } from "../../db/store";
import {
  deleteData,
  exportData,
  merchantForToken,
  startDemo,
} from "../../services/account";
import { sessionLimit } from "../security";
import { sessionToken, setSessionCookie, type MerchantRoute } from "../session";

const noBody = z.object({}).strict();

export function accountRoutes(
  router: Router,
  route: MerchantRoute,
  store: Store,
) {
  // Resumes the browser's demo shop, or creates and seeds a new one.
  router.post("/session", sessionLimit(), async (req, res) => {
    noBody.parse(req.body ?? {});
    const token = await store.transaction(async (sql) =>
      (await merchantForToken(sql, sessionToken(req))) ? null : startDemo(sql),
    );
    if (token) setSessionCookie(req, res, token);
    res.json({ demo: true });
  });

  route("get", "/export", ({ sql, merchant }) => exportData(sql, merchant));

  route("delete", "/data", async ({ sql, merchant, req }) => {
    deleteRequest.parse(req.body);
    await deleteData(sql, merchant);
    return { deleted: true };
  });
}
