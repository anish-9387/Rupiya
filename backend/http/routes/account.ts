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
import type { HttpConfig } from "../../config";
import { requestLimit } from "../security";
import { sessionToken, setSessionCookie, type MerchantRoute } from "../session";

const noBody = z.object({}).strict();

export function accountRoutes(
  router: Router,
  route: MerchantRoute,
  store: Store,
  settings: HttpConfig,
) {
  // Resumes the browser's demo shop, or creates and seeds a new one.
  router.post(
    "/session",
    requestLimit(settings.sessionRateLimit, settings.rateWindowMs),
    async (req, res) => {
      noBody.parse(req.body ?? {});
      const token = await store.transaction(async (sql) => {
        const merchant = await merchantForToken(
          sql,
          sessionToken(req),
          settings.sessionDays,
        );
        if (merchant) return null;
        return startDemo(sql);
      });
      if (token) setSessionCookie(req, res, token, settings);
      res.json({ demo: true });
    },
  );

  route("get", "/export", ({ sql, merchant }) => exportData(sql, merchant));

  route("delete", "/data", async ({ sql, merchant, req }) => {
    deleteRequest.parse(req.body);
    await deleteData(sql, merchant);
    return { deleted: true };
  });
}
