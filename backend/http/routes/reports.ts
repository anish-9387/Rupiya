import { reportRequest } from "../../../shared/contracts";
import { draftReport } from "../../services/reports";
import type { MerchantRoute } from "../session";

export function reportRoutes(route: MerchantRoute) {
  route("post", "/reports", ({ sql, merchant, req }) =>
    draftReport(sql, merchant, reportRequest.parse(req.body)),
  );
}
