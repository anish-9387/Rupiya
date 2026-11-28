import {
  confirmRequest,
  idParam,
  proposalRequest,
} from "../../../shared/contracts";
import type { Interpreter } from "../../parsing/interpreter";
import { confirm, propose } from "../../services/proposals";
import type { MerchantRoute } from "../session";

export function proposalRoutes(route: MerchantRoute, interpreter: Interpreter) {
  route("post", "/proposals", ({ sql, merchant, req }) =>
    propose(sql, merchant, proposalRequest.parse(req.body), interpreter),
  );

  // Saving needs the literal word "save" in the body. A bare POST, an empty
  // body or any other affirmative is rejected by the schema.
  route("post", "/proposals/:id/confirm", ({ sql, merchant, req }) => {
    confirmRequest.parse(req.body);
    return confirm(sql, merchant, idParam.parse(req.params.id));
  });
}
