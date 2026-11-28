import {
  idParam,
  reverseRequest,
  transactionFilter,
} from "../../../shared/contracts";
import {
  findTransactions,
  readBook,
  readKhata,
  reverseTransaction,
} from "../../services/ledger";
import type { MerchantRoute } from "../session";

export function ledgerRoutes(route: MerchantRoute) {
  route("get", "/book", ({ sql, merchant }) => readBook(sql, merchant));

  route(
    "get",
    "/customers",
    async ({ sql, merchant }) => (await readBook(sql, merchant)).customers,
  );

  route("get", "/customers/:id", ({ sql, merchant, req }) =>
    readKhata(sql, merchant, idParam.parse(req.params.id)),
  );

  route("get", "/transactions", ({ sql, merchant, req }) =>
    findTransactions(sql, merchant, transactionFilter.parse(req.query)),
  );

  route("post", "/transactions/:id/reverse", ({ sql, merchant, req }) => {
    const { reason } = reverseRequest.parse(req.body);
    return reverseTransaction(
      sql,
      merchant,
      idParam.parse(req.params.id),
      reason,
    );
  });
}
