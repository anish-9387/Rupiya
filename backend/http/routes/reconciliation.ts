import {
  idParam,
  importRequest,
  resolutionRequest,
} from "../../../shared/contracts";
import {
  importStatement,
  listMatches,
  resolveRow,
} from "../../services/reconciliation";
import type { MerchantRoute } from "../session";

export function reconciliationRoutes(route: MerchantRoute) {
  route("get", "/reconciliation", ({ sql, merchant }) =>
    listMatches(sql, merchant),
  );

  route("post", "/reconciliation/import", ({ sql, merchant, req }) =>
    importStatement(sql, merchant, importRequest.parse(req.body)),
  );

  route("post", "/reconciliation/:id", ({ sql, merchant, req }) =>
    resolveRow(
      sql,
      merchant,
      idParam.parse(req.params.id),
      resolutionRequest.parse(req.body),
    ),
  );
}
